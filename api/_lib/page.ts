// 주소의 페이지를 서버에서 받아 정적 HTML 로 걸러 돌려준다. 브라우저는 다른 사이트를 직접 못 읽으므로(CORS, CSP connect-src) 이 길을 쓴다.
// Vercel 함수(api/page.ts)와 개발 서버(vite.config.ts)가 같은 코드를 쓴다. src 를 불러오지 않는다.
import dns from 'node:dns'
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import { looksClientRendered } from './spa.js'

export const MAX_BYTES = 2 * 1024 * 1024
export const TIMEOUT_MS = 8000
export const MAX_REDIRECTS = 3

export type PageErrorCode = 'bad-url' | 'bad-origin' | 'blocked' | 'timeout' | 'too-big' | 'not-html' | 'too-many-redirects' | 'http-error' | 'fetch-failed'
export class PageError extends Error {
  code: PageErrorCode
  constructor(code: PageErrorCode, message?: string) {
    super(message ?? code)
    this.name = 'PageError'
    this.code = code
  }
}

// ---------- 주소 검사 ----------

/** IPv6 글자를 16바이트로. 못 읽으면 null */
function v6Bytes(ip: string): number[] | null {
  let s = ip.toLowerCase()
  const zone = s.indexOf('%')
  if (zone >= 0) s = s.slice(0, zone)
  const dot = s.lastIndexOf('.')
  if (dot >= 0) {
    const cut = s.lastIndexOf(':')
    const q = s.slice(cut + 1).split('.').map(Number)
    if (q.length !== 4 || q.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null
    s = `${s.slice(0, cut + 1)}${((q[0] << 8) | q[1]).toString(16)}:${((q[2] << 8) | q[3]).toString(16)}`
  }
  const halves = s.split('::')
  if (halves.length > 2) return null
  const head = halves[0] ? halves[0].split(':') : []
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : []
  const fill = halves.length === 2 ? 8 - head.length - tail.length : 0
  if (fill < 0 || (halves.length === 1 && head.length !== 8)) return null
  const groups = [...head, ...Array(fill).fill('0'), ...tail]
  if (groups.length !== 8) return null
  const out: number[] = []
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return null
    const n = parseInt(g, 16)
    out.push(n >> 8, n & 255)
  }
  return out
}

function blockedV4([a, b, c]: number[]): boolean {
  return (
    a === 0 || // 이 네트워크
    a === 10 ||
    a === 127 || // 루프백
    (a === 100 && b >= 64 && b <= 127) || // 공유 주소 공간
    (a === 169 && b === 254) || // 링크 로컬(클라우드 메타데이터 포함)
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && c === 0) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 192 && b === 0 && c === 2) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113) ||
    a >= 224 // 멀티캐스트, 예약, 브로드캐스트
  )
}

/** 내부망, 루프백, 링크 로컬 같은 곳의 주소인가. 읽지 못하는 글자도 막는다 */
export function isBlockedIp(ip: string): boolean {
  const kind = net.isIP(ip)
  if (kind === 4) return blockedV4(ip.split('.').map(Number))
  if (kind !== 6) return true
  const b = v6Bytes(ip)
  if (!b) return true
  const allZeroTo = (n: number) => b.slice(0, n).every((x) => x === 0)
  if (allZeroTo(15) && (b[15] === 0 || b[15] === 1)) return true // :: 와 ::1
  if (allZeroTo(10) && b[10] === 255 && b[11] === 255) return blockedV4(b.slice(12)) // ::ffff:a.b.c.d
  if (allZeroTo(12)) return true // ::a.b.c.d (옛 호환 주소)
  if (b[0] === 0x00 && b[1] === 0x64 && b[2] === 0xff && b[3] === 0x9b && b.slice(4, 12).every((x) => x === 0)) return blockedV4(b.slice(12)) // 64:ff9b::/96
  if (b[0] === 0x20 && b[1] === 0x02) return blockedV4(b.slice(2, 6)) // 6to4 에 든 v4
  if ((b[0] & 0xfe) === 0xfc) return true // fc00::/7
  if (b[0] === 0xfe && (b[1] & 0xc0) === 0x80) return true // fe80::/10
  if (b[0] === 0xfe && (b[1] & 0xc0) === 0xc0) return true // fec0::/10
  if (b[0] === 0xff) return true // 멀티캐스트
  if (b[0] === 0x20 && b[1] === 0x01 && b[2] === 0x0d && b[3] === 0xb8) return true // 문서용
  return false
}

const NAME_BLOCK = /(^|\.)(localhost|local|internal|localdomain|home\.arpa)$/
const OPEN_PORTS = new Set(['', '80', '443', '8080', '8443'])

export interface PageOptions {
  /** 개발 서버 시험용. 루프백과 내부망, 어떤 포트든 허용 */
  allowLocal?: boolean
}

/** 받을 수 있는 주소인지 보고 URL 로 돌려준다. 이름이 아닌 IP 글자는 여기서 바로 가른다 */
export function checkUrl(raw: string, opts: PageOptions = {}): URL {
  let u: URL
  try {
    u = new URL(raw.trim())
  } catch {
    throw new PageError('bad-url')
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new PageError('bad-url')
  if (u.username || u.password) throw new PageError('bad-url')
  if (raw.length > 2048) throw new PageError('bad-url')
  if (opts.allowLocal) return u
  const host = u.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase()
  if (!host || NAME_BLOCK.test(host)) throw new PageError('blocked')
  if (net.isIP(host) && isBlockedIp(host)) throw new PageError('blocked')
  if (!OPEN_PORTS.has(u.port)) throw new PageError('blocked')
  return u
}

// ---------- 받기 ----------

/** 연결하는 순간의 주소를 검사하는 lookup. 이름을 한 번 확인하고 다시 풀 때 바뀌는 공격(DNS rebinding)을 막는다 */
export function safeLookup(allowLocal: boolean) {
  return (host: string, options: dns.LookupOptions, cb: (err: NodeJS.ErrnoException | null, address: string | dns.LookupAddress[], family?: number) => void) => {
    dns.lookup(host, { ...options, all: true }, (err, list) => {
      if (err) return cb(err, '')
      const addrs = list as dns.LookupAddress[]
      if (!addrs.length) return cb(new PageError('fetch-failed') as NodeJS.ErrnoException, '')
      if (!allowLocal && addrs.some((a) => isBlockedIp(a.address))) return cb(new PageError('blocked') as NodeJS.ErrnoException, '')
      if (options.all) return cb(null, addrs)
      cb(null, addrs[0].address, addrs[0].family)
    })
  }
}

interface Hop {
  status: number
  location?: string
  contentType: string
  body: Buffer
}

function getOnce(u: URL, opts: PageOptions, deadline: number): Promise<Hop> {
  return new Promise((resolve, reject) => {
    const left = deadline - Date.now()
    if (left <= 0) return reject(new PageError('timeout'))
    const mod = u.protocol === 'https:' ? https : http
    let done = false
    const fail = (e: unknown) => {
      if (done) return
      done = true
      clearTimeout(timer)
      req.destroy()
      reject(e instanceof PageError ? e : (e as { cause?: unknown })?.cause instanceof PageError ? (e as { cause: PageError }).cause : new PageError('fetch-failed'))
    }
    const req = mod.request(
      u,
      {
        method: 'GET',
        lookup: safeLookup(!!opts.allowLocal) as never,
        headers: { accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.1', 'accept-encoding': 'identity', 'user-agent': 'Mozilla/5.0 (compatible; KilnPageReader/1.0)' },
      },
      (res) => {
        const status = res.statusCode ?? 0
        const contentType = String(res.headers['content-type'] ?? '')
        const location = typeof res.headers.location === 'string' ? res.headers.location : undefined
        if (status >= 300 && status < 400 && location) {
          res.resume()
          done = true
          clearTimeout(timer)
          return resolve({ status, location, contentType, body: Buffer.alloc(0) })
        }
        if (status >= 400) return fail(new PageError('http-error', String(status)))
        if (!/^(text\/html|application\/xhtml\+xml)\b/i.test(contentType)) return fail(new PageError('not-html'))
        const len = Number(res.headers['content-length'])
        if (Number.isFinite(len) && len > MAX_BYTES) return fail(new PageError('too-big'))
        const chunks: Buffer[] = []
        let size = 0
        res.on('data', (c: Buffer) => {
          size += c.length
          if (size > MAX_BYTES) return fail(new PageError('too-big'))
          chunks.push(c)
        })
        res.on('end', () => {
          if (done) return
          done = true
          clearTimeout(timer)
          resolve({ status, contentType, body: Buffer.concat(chunks) })
        })
        res.on('error', fail)
      },
    )
    const timer = setTimeout(() => fail(new PageError('timeout')), left)
    req.on('error', fail)
    req.end()
  })
}

function decode(body: Buffer, contentType: string): string {
  const head = body.subarray(0, 2048).toString('latin1')
  const label = /charset\s*=\s*["']?([\w-]+)/i.exec(contentType)?.[1] ?? /<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(head)?.[1] ?? 'utf-8'
  try {
    return new TextDecoder(label).decode(body)
  } catch {
    return new TextDecoder('utf-8').decode(body)
  }
}

/** 주소를 받아 걸러진 HTML 을 돌려준다. 이동은 직접 최대 세 번 따라가며 매번 다시 검사한다 */
export async function fetchPage(raw: string, opts: PageOptions = {}): Promise<{ html: string; finalUrl: string; title: string; spa?: true }> {
  const deadline = Date.now() + TIMEOUT_MS
  let u = checkUrl(raw, opts)
  for (let hop = 0; ; hop++) {
    const r = await getOnce(u, opts, deadline)
    if (r.location) {
      if (hop >= MAX_REDIRECTS) throw new PageError('too-many-redirects')
      try {
        u = checkUrl(new URL(r.location, u).href, opts)
      } catch (e) {
        throw e instanceof PageError ? e : new PageError('bad-url')
      }
      continue
    }
    const { html, title } = sanitizeHtml(decode(r.body, r.contentType), u.href)
    return { html, finalUrl: u.href, title, ...(looksClientRendered(html) ? { spa: true as const } : {}) }
  }
}

// ---------- 거르기 ----------

const entity = (s: string) => s.replace(/&(amp|quot|lt|gt|apos|#39|#x27|#x2f);/gi, (_, e: string) => ({ amp: '&', quot: '"', lt: '<', gt: '>', apos: "'", '#39': "'", '#x27': "'", '#x2f': '/' })[e.toLowerCase()] ?? '')
const escAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

/** 상대 주소를 절대 주소로. 바꿀 수 없거나 코드 실행 주소면 null */
function abs(v: string, base: string): string | null {
  const s = entity(v).trim()
  if (!s || s.startsWith('#')) return s
  if (/^(data|blob|mailto|tel|sms):/i.test(s)) return s
  // 제어 문자와 공백으로 가린 javascript: 를 막는다
  if (/^[\s\u0000-\u001f]*(javascript|vbscript|data\s*:\s*text\/html)/i.test(s.replace(/[\u0000- ]/g, ''))) return null
  try {
    const u = new URL(s, base)
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null
  } catch {
    return null
  }
}

/** CSS 안의 url() 과 @import 를 절대 주소로 */
export function rewriteCss(css: string, base: string): string {
  const fix = (u: string) => abs(u, base) ?? ''
  return css
    .replace(/url\(\s*(['"]?)([^'")]*)\1\s*\)/gi, (_m, q: string, u: string) => `url(${q || '"'}${fix(u).replace(/"/g, '%22')}${q || '"'})`)
    .replace(/@import\s+(['"])([^'"]+)\1/gi, (_m, q: string, u: string) => `@import ${q}${fix(u)}${q}`)
}

const DROP_BLOCK = new Set(['script', 'iframe', 'object', 'noscript', 'applet', 'frameset'])
const DROP_VOID = new Set(['embed', 'base', 'frame'])
const URL_ATTRS = new Set(['href', 'xlink:href', 'src', 'poster', 'data-src', 'background', 'cite', 'longdesc'])
// SVG 애니메이션은 href 를 javascript: 로 바꿀 수 있어 href 를 건드리는 것은 통째로 버린다
const SVG_ANIM = new Set(['animate', 'set', 'animatemotion', 'animatetransform'])
const SRCSET_ATTRS = new Set(['srcset', 'data-srcset'])
const DROP_ATTRS = new Set(['srcdoc', 'action', 'formaction', 'integrity', 'crossorigin', 'nonce', 'ping'])
// 속성 나누기는 브라우저의 토큰 규칙을 그대로 따른다. 이름은 공백, /, >, = 전까지(따옴표와 < 도 이름에 낄 수 있음),
// 값은 따옴표로 시작하면 짝이 맞는 따옴표까지(짝이 없으면 끝까지), 아니면 공백이나 > 전까지(따옴표가 가운데 있어도 값의 일부).
// 여기가 브라우저와 다르면 거르기가 본 태그 경계와 브라우저가 본 태그 경계가 갈라져 onerror 같은 속성이 살아남는다
const ATTR = /(=[^\s/>=]*|[^\s/>=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|["']([\s\S]*)|([^\s>]+)))?/g
// 태그 하나. 속성 부분은 위 ATTR 와 같은 규칙으로 끝(>)을 찾는다. 이 반복은 > 나 글 끝 말고는 멈추지 않아 되돌아가기가 없다
const TAG = /<!--[\s\S]*?(?:-->|$)|<!\[CDATA\[[\s\S]*?\]\]>|<(\/?)([a-zA-Z][^\s/>]*)((?:[\s/]|(?:=[^\s/>=]*|[^\s/>=]+)(?:\s*=\s*(?:"[^"]*"|'[^']*'|["'][\s\S]*|[^\s>]+))?)*)(?:>|$)/g
const SAFE_NAME = /^[a-z][a-z0-9_.:-]*$/
const SAFE_ATTR = /^[a-z_:][a-z0-9_.:-]*$/

/** 태그 하나의 속성을 걸러 다시 쓴다. 버릴 태그면 null */
function rewriteTag(name: string, rest: string, base: string): string | null {
  const attrs: [string, string | null][] = []
  for (const m of rest.matchAll(ATTR)) attrs.push([m[1].toLowerCase(), m[2] ?? m[3] ?? m[4] ?? m[5] ?? null])
  const get = (k: string) => attrs.find(([n]) => n === k)?.[1] ?? ''
  if (name === 'meta' && attrs.some(([n]) => n === 'http-equiv')) return null
  if (name === 'link' && !/\bstylesheet\b/i.test(get('rel'))) return null
  if (SVG_ANIM.has(name) && /href/i.test(get('attributename'))) return null
  const out: string[] = []
  for (const [n, v] of attrs) {
    if (n.startsWith('on') || DROP_ATTRS.has(n) || !SAFE_ATTR.test(n)) continue
    if (v === null) {
      out.push(n)
    } else if (URL_ATTRS.has(n)) {
      const a = abs(v, base)
      out.push(a === null ? `${n}="#"` : `${n}="${escAttr(a)}"`)
    } else if (SRCSET_ATTRS.has(n)) {
      const list = entity(v)
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean)
        .map((c) => {
          const [u, ...d] = c.split(/\s+/)
          const a = abs(u, base)
          return a ? [a, ...d].join(' ') : ''
        })
        .filter(Boolean)
      out.push(`${n}="${escAttr(list.join(', '))}"`)
    } else if (n === 'style') {
      out.push(`style="${escAttr(rewriteCss(entity(v), base))}"`)
    } else {
      out.push(`${n}="${escAttr(entity(v))}"`)
    }
  }
  return `<${name}${out.length ? ' ' + out.join(' ') : ''}>`
}

/** 받은 HTML 에서 실행되는 것을 모두 걷어 내고, 상대 주소를 절대 주소로 바꾼다. 정규식 토큰 분해라 완전한 파서는 아니지만 걷어 낼 것을 모르면 통째로 버리는 쪽으로 간다 */
export function sanitizeHtml(html: string, base: string): { html: string; title: string } {
  const title = entity(/<title[^>]*>([\s\S]*?)<\/title\s*>/i.exec(html)?.[1] ?? '').replace(/\s+/g, ' ').trim().slice(0, 120)
  let out = ''
  let last = 0
  TAG.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = TAG.exec(html))) {
    out += html.slice(last, m.index)
    last = TAG.lastIndex
    if (m[2] === undefined) continue // 주석, CDATA 는 버림
    const name = m[2].toLowerCase()
    const closing = m[1] === '/'
    if (!SAFE_NAME.test(name)) continue // 이름에 따옴표나 < 가 낀 태그는 버림
    if (DROP_BLOCK.has(name)) {
      if (!closing) {
        const end = new RegExp(`</${name}\\s*>`, 'ig')
        end.lastIndex = last
        const e = end.exec(html)
        last = TAG.lastIndex = e ? e.index + e[0].length : html.length
      }
      continue
    }
    if (DROP_VOID.has(name)) continue
    if (closing) {
      out += `</${name}>`
      continue
    }
    if (name === 'style') {
      const end = /<\/style\s*>/gi
      end.lastIndex = last
      const e = end.exec(html)
      const stop = e ? e.index : html.length
      const attrs = rewriteTag('style', m[3], base)
      out += `${attrs}${rewriteCss(html.slice(last, stop), base).replace(/</g, '\\3c ')}</style>`
      last = TAG.lastIndex = e ? e.index + e[0].length : html.length
      continue
    }
    const t = rewriteTag(name, m[3], base)
    // SVG 안의 자기 닫는 태그는 닫는 표시를 남겨야 뒤 형제가 안에 들어가지 않는다
    if (t) out += /\/\s*$/.test(m[3]) ? t.replace(/>$/, ' />') : t
  }
  out += html.slice(last)
  return { html: out, title }
}

// ---------- 요청 처리 ----------

type Req = { method?: string; url?: string; headers?: Record<string, string | string[] | undefined> }
type Res = { statusCode: number; setHeader(k: string, v: string): void; end(b: string): void }

const STATUS: Record<PageErrorCode, number> = { 'bad-url': 400, 'bad-origin': 403, blocked: 403, timeout: 504, 'too-big': 413, 'not-html': 415, 'too-many-redirects': 502, 'http-error': 502, 'fetch-failed': 502 }

// 이 길은 우리 화면에서만 쓴다. 다른 사이트 화면이나 스크립트가 서버를 프록시로 쓰지 못하게 요청이 온 곳(Origin, 없으면 Referer)의 호스트를 본다.
// 브라우저가 붙이는 헤더라 브라우저 밖의 직접 호출까지 막지는 못한다. 그 부분은 checkUrl 의 내부망 차단과 크기·시간 제한이 맡는다
const ORIGIN_HOSTS = new Set(['app.kiln.brainchild.studio', 'kiln.brainchild.studio'])
const PREVIEW_HOST = /^kiln[a-z0-9-]*\.vercel\.app$/

/** 요청이 온 곳이 허용된 화면인지. localhost 는 개발용이라 http 도 받고, 나머지는 https 만 받는다 */
export function isAllowedOrigin(req: Req): boolean {
  const h = req.headers ?? {}
  const pick = (k: string) => (Array.isArray(h[k]) ? h[k][0] : h[k]) || ''
  const from = pick('origin') || pick('referer')
  let u: URL
  try {
    u = new URL(from)
  } catch {
    return false
  }
  if (u.hostname === 'localhost') return u.protocol === 'http:' || u.protocol === 'https:'
  return u.protocol === 'https:' && (ORIGIN_HOSTS.has(u.hostname) || PREVIEW_HOST.test(u.hostname))
}

/** GET ?url=... 한 번을 처리한다. 성공은 {html, finalUrl, title, spa?}, 실패는 {error: 코드} */
export async function pageHandler(req: Req, res: Res, opts: PageOptions = {}): Promise<void> {
  const send = (status: number, body: unknown) => {
    res.statusCode = status
    res.setHeader('content-type', 'application/json; charset=utf-8')
    res.setHeader('cache-control', 'no-store')
    res.end(JSON.stringify(body))
  }
  if (req.method !== 'GET') return send(405, { error: 'bad-url' })
  if (!isAllowedOrigin(req)) return send(STATUS['bad-origin'], { error: 'bad-origin' })
  const raw = new URL(req.url ?? '', 'http://x').searchParams.get('url') ?? ''
  try {
    send(200, await fetchPage(raw, opts))
  } catch (e) {
    const code: PageErrorCode = e instanceof PageError ? e.code : 'fetch-failed'
    send(STATUS[code], { error: code })
  }
}
