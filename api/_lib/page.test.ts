import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { checkUrl, fetchPage, isAllowedOrigin, isBlockedIp, MAX_BYTES, pageHandler, rewriteCss, safeLookup, sanitizeHtml } from './page'

const B = 'https://example.com/a/b/page.html'

describe('isBlockedIp', () => {
  test.each(['127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '0.0.0.0', '100.64.0.1', '224.0.0.1', '255.255.255.255', '::', '::1', 'fe80::1', 'fc00::1', 'fd12:3456::1', 'ff02::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:10.0.0.1', '64:ff9b::a00:1', '2002:7f00:1::', '2001:db8::1', 'not-an-ip'])('막음: %s', (ip) => {
    expect(isBlockedIp(ip)).toBe(true)
  })
  test.each(['93.184.216.34', '8.8.8.8', '172.15.0.1', '172.32.0.1', '1.1.1.1', '2606:4700:4700::1111', '::ffff:8.8.8.8', '2001:4860:4860::8888'])('허용: %s', (ip) => {
    expect(isBlockedIp(ip)).toBe(false)
  })
})

describe('checkUrl', () => {
  test('http, https 만', () => {
    expect(checkUrl('https://example.com/x').href).toBe('https://example.com/x')
    for (const u of ['ftp://example.com', 'file:///etc/passwd', 'javascript:alert(1)', 'data:text/html,x', 'example.com', '']) expect(() => checkUrl(u)).toThrow(expect.objectContaining({ code: 'bad-url' }))
  })
  test('내부 주소와 이름, 우회 표기를 막는다', () => {
    for (const u of ['http://localhost/', 'http://foo.localhost/', 'http://127.0.0.1/', 'http://2130706433/', 'http://0x7f.1/', 'http://017700000001/', 'http://[::1]/', 'http://[::ffff:127.0.0.1]/', 'http://169.254.169.254/latest', 'http://10.0.0.5/', 'http://printer.local/', 'http://svc.internal/', 'http://example.com:22/', 'http://127.1/'])
      expect(() => checkUrl(u), u).toThrow(expect.objectContaining({ code: 'blocked' }))
  })
  test('계정 정보가 든 주소는 거부', () => {
    expect(() => checkUrl('https://user:pw@example.com/')).toThrow(expect.objectContaining({ code: 'bad-url' }))
  })
  test('allowLocal 이면 루프백과 포트를 허용', () => {
    expect(checkUrl('http://127.0.0.1:4999/', { allowLocal: true }).port).toBe('4999')
  })
})

describe('rewriteCss', () => {
  test('url() 과 @import 를 절대 주소로', () => {
    const css = `a{background:url(img/x.png)} b{background:url('../y.svg')} c{background:url("data:image/png;base64,AAAA")} @import "t.css"; d{background:url(javascript:alert(1))}`
    const out = rewriteCss(css, B)
    expect(out).toContain('url(https://example.com/a/b/img/x.png)'.replace('url(', 'url("').replace('png)', 'png")'))
    expect(out).toContain("url('https://example.com/a/y.svg')")
    expect(out).toContain('url("data:image/png;base64,AAAA")')
    expect(out).toContain('@import "https://example.com/a/b/t.css"')
    expect(out).not.toMatch(/javascript:/)
  })
})

describe('sanitizeHtml', () => {
  const run = (h: string) => sanitizeHtml(h, B).html
  test('script, iframe, object, embed, base, noscript 를 걷어 낸다', () => {
    const out = run('<head><base href="/x/"><script>alert(1)</script><script src="a.js"></script></head><body><iframe src="//e"></iframe><object data="x"><param></object><embed src="x"><noscript><p>js</p></noscript><p>keep</p></body>')
    expect(out).not.toMatch(/script|iframe|object|embed|<base|noscript|alert/i)
    expect(out).toContain('<p>keep</p>')
  })
  test('닫히지 않은 script 는 끝까지 버린다', () => {
    expect(run('<p>a</p><script>alert(1)')).toBe('<p>a</p>')
  })
  test('인라인 이벤트, javascript: 주소, srcdoc, form action 을 없앤다', () => {
    const out = run(`<a href="javascript:alert(1)" onclick="x()" ONMOUSEOVER='y()'>a</a><a href=" JaVa\nScRiPt:alert(1)">b</a><div srcdoc="<script>1</script>"></div><form action="/post"><button formaction="/z">go</button></form>`)
    expect(out).not.toMatch(/onclick|onmouseover|alert|srcdoc|action/i)
    expect(out).toContain('href="#"')
  })
  test('meta refresh 와 http-equiv, 스크립트 링크를 버리고 스타일 링크는 남긴다', () => {
    const out = run('<meta http-equiv="refresh" content="0;url=/x"><meta charset="utf-8"><link rel="stylesheet" href="s.css" integrity="sha" crossorigin><link rel="modulepreload" href="m.js"><link rel="preload" as="script" href="p.js">')
    expect(out).not.toMatch(/refresh|http-equiv|preload|m\.js|integrity|crossorigin/i)
    expect(out).toContain('<meta charset="utf-8">')
    expect(out).toContain('<link rel="stylesheet" href="https://example.com/a/b/s.css">')
  })
  test('href, src, srcset, style 의 상대 주소를 절대 주소로', () => {
    const out = run(`<img src="/i.png" srcset="a.png 1x, //cdn.test/b.png 2x" style="background:url(bg.png)"><a href="../up">u</a><a href="#top">t</a><a href="mailto:a@b.c">m</a><img src="data:image/gif;base64,R0lG">`)
    expect(out).toContain('src="https://example.com/i.png"')
    expect(out).toContain('srcset="https://example.com/a/b/a.png 1x, https://cdn.test/b.png 2x"')
    expect(out).toContain('url(&quot;https://example.com/a/b/bg.png&quot;)')
    expect(out).toContain('href="https://example.com/a/up"')
    expect(out).toContain('href="#top"')
    expect(out).toContain('href="mailto:a@b.c"')
    expect(out).toContain('src="data:image/gif;base64,R0lG"')
  })
  test('style 블록의 url() 을 바꾸고 닫는 태그를 못 만들게 한다', () => {
    const out = run('<style>.a{background:url(x.png)}</style><p>t</p>')
    expect(out).toContain('url("https://example.com/a/b/x.png")')
    expect(out).toContain('<p>t</p>')
  })
  test('속성값 안의 > 와 주석, SVG 자기 닫는 태그', () => {
    const out = run('<!-- <script>x</script> --><div title="a>b" data-x=\'1\'>x</div><svg><path d="M0 0" /><g></g></svg>')
    expect(out).not.toMatch(/<!--|script/)
    expect(out).toContain('title="a>b"')
    expect(out).toContain('<path d="M0 0" />')
  })
  test('title 을 꺼낸다', () => {
    expect(sanitizeHtml('<title> Hello &amp;\n World </title>', B).title).toBe('Hello & World')
  })
})

// ---- 실제 연결(내 컴퓨터 안의 시험용 서버만) ----
let srv: http.Server
let base = ''
beforeAll(async () => {
  srv = http.createServer((req, res) => {
    const u = req.url ?? ''
    if (u === '/ok') return void res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end('<title>T</title><script>1</script><link rel="stylesheet" href="s.css"><p>hi</p>')
    if (u === '/json') return void res.writeHead(200, { 'content-type': 'application/json' }).end('{}')
    if (u === '/big') return void res.writeHead(200, { 'content-type': 'text/html' }).end('x'.repeat(MAX_BYTES + 10))
    if (u === '/r1') return void res.writeHead(302, { location: '/r2' }).end()
    if (u === '/r2') return void res.writeHead(302, { location: '/r3' }).end()
    if (u === '/r3') return void res.writeHead(302, { location: '/ok' }).end()
    if (u === '/loop') return void res.writeHead(302, { location: '/loop' }).end()
    if (u === '/404') return void res.writeHead(404, { 'content-type': 'text/html' }).end('no')
    res.writeHead(404).end()
  })
  await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r))
  base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`
})
afterAll(() => srv.close())

describe('fetchPage (시험용 서버)', () => {
  const local = { allowLocal: true }
  test('기본 설정에서는 루프백 서버를 거부', async () => {
    await expect(fetchPage(`${base}/ok`)).rejects.toMatchObject({ code: 'blocked' })
  })
  test('받아서 거른다', async () => {
    const r = await fetchPage(`${base}/ok`, local)
    expect(r.title).toBe('T')
    expect(r.html).toBe(`<title>T</title><link rel="stylesheet" href="${base}/s.css"><p>hi</p>`)
    expect(r.finalUrl).toBe(`${base}/ok`)
  })
  test('html 이 아니면 거부', async () => {
    await expect(fetchPage(`${base}/json`, local)).rejects.toMatchObject({ code: 'not-html' })
  })
  test('2MB 를 넘으면 거부', async () => {
    await expect(fetchPage(`${base}/big`, local)).rejects.toMatchObject({ code: 'too-big' })
  })
  test('이동은 세 번까지, 그 이상은 거부', async () => {
    expect((await fetchPage(`${base}/r2`, local)).finalUrl).toBe(`${base}/ok`)
    await expect(fetchPage(`${base}/r1`, local)).resolves.toMatchObject({ finalUrl: `${base}/ok` })
    await expect(fetchPage(`${base}/loop`, local)).rejects.toMatchObject({ code: 'too-many-redirects' })
  })
  test('내부 주소를 곧바로 적으면 거부', async () => {
    await expect(fetchPage('http://169.254.169.254/')).rejects.toMatchObject({ code: 'blocked' })
  })
  test('연결 시점의 이름 풀이도 검사한다(내 컴퓨터 이름은 루프백으로 풀림)', async () => {
    const run = (allowLocal: boolean) => new Promise<{ err: unknown; addr: unknown }>((r) => safeLookup(allowLocal)('localhost', { all: true }, (err, addr) => r({ err, addr })))
    expect((await run(false)).err).toMatchObject({ code: 'blocked' })
    const ok = await run(true)
    expect(ok.err).toBeNull()
    expect((ok.addr as { address: string }[]).length).toBeGreaterThan(0)
  })
  test('오류 상태는 http-error', async () => {
    await expect(fetchPage(`${base}/404`, local)).rejects.toMatchObject({ code: 'http-error' })
  })
})

describe('pageHandler', () => {
  const call = async (method: string, url: string, headers: Record<string, string | undefined> = { origin: 'https://app.kiln.brainchild.studio' }) => {
    const r = { statusCode: 0, headers: {} as Record<string, string>, body: '' }
    await pageHandler({ method, url, headers }, { get statusCode() { return r.statusCode }, set statusCode(v) { r.statusCode = v }, setHeader: (k, v) => (r.headers[k] = v), end: (b) => (r.body = b) })
    return { ...r, json: JSON.parse(r.body) }
  }
  test('주소 없음, 막힌 주소, GET 아님', async () => {
    expect((await call('GET', '/api/page')).json).toEqual({ error: 'bad-url' })
    const blocked = await call('GET', '/api/page?url=' + encodeURIComponent('http://127.0.0.1/'))
    expect(blocked.statusCode).toBe(403)
    expect(blocked.json).toEqual({ error: 'blocked' })
    expect((await call('POST', '/api/page?url=x')).statusCode).toBe(405)
  })
  test('허용되지 않은 곳에서 온 요청은 주소를 보기 전에 403', async () => {
    const u = '/api/page?url=' + encodeURIComponent('https://example.com/')
    for (const headers of [{}, { origin: 'https://evil.example' }, { origin: 'null' }, { referer: 'https://evil.example/app.kiln.brainchild.studio' }]) {
      const r = await call('GET', u, headers)
      expect(r.statusCode, JSON.stringify(headers)).toBe(403)
      expect(r.json).toEqual({ error: 'bad-origin' })
    }
  })
})

describe('isAllowedOrigin', () => {
  const ok = (headers: Record<string, string>) => isAllowedOrigin({ headers })
  test('우리 화면, 이 프로젝트 미리보기, localhost 는 허용', () => {
    for (const o of ['https://app.kiln.brainchild.studio', 'https://kiln.brainchild.studio', 'https://kiln-git-main-team.vercel.app', 'https://kiln-abc123-team.vercel.app', 'http://localhost:5173', 'http://localhost']) expect(ok({ origin: o }), o).toBe(true)
  })
  test('Origin 이 없으면 Referer 를 본다', () => {
    expect(ok({ referer: 'https://app.kiln.brainchild.studio/work/1' })).toBe(true)
    expect(ok({ referer: 'http://localhost:5173/' })).toBe(true)
    expect(ok({ referer: 'https://evil.example/' })).toBe(false)
  })
  test('비슷한 이름, 다른 프로젝트, http 는 막는다', () => {
    for (const o of ['https://app.kiln.brainchild.studio.evil.example', 'https://evilkiln.brainchild.studio', 'https://other-abc.vercel.app', 'https://evil.vercel.app', 'http://app.kiln.brainchild.studio', 'http://kiln-abc.vercel.app', 'http://localhost.evil.example', 'ftp://localhost', '']) expect(ok({ origin: o }), o).toBe(false)
    expect(ok({})).toBe(false)
  })
})

describe('sanitizeHtml: SVG 로 javascript 를 숨기는 길', () => {
  test('xlink:href 의 javascript: 는 막고, 상대 주소는 절대로', () => {
    const { html } = sanitizeHtml('<svg><a xlink:href="javascript:alert(1)"><text>x</text></a><use xlink:href="/i.svg#a"/></svg>', 'https://ex.com/p/')
    expect(html).not.toMatch(/javascript/i)
    expect(html).toContain('xlink:href="https://ex.com/i.svg#a"')
  })
  test('href 를 바꾸는 animate, set 은 버리고, 다른 애니메이션은 둔다', () => {
    const { html } = sanitizeHtml('<svg><a href="#"><set attributeName="href" to="javascript:alert(1)"/><animate attributeName="xlink:href" values="javascript:alert(1)"/><animate attributeName="opacity" values="0;1"/></a></svg>', 'https://ex.com/')
    expect(html).not.toMatch(/javascript/i)
    expect(html).toContain('attributename="opacity"')
  })
})

describe('sanitizeHtml: 거르기를 빠져나가던 입력', () => {
  const run = (h: string) => sanitizeHtml(h, B).html
  // 공격 입력은 이 파일 안의 글자로만 둔다
  const hook = "parent.postMessage('x','*')"
  test('닫히지 않은 따옴표가 든 태그에서 onerror 를 남기지 않는다', () => {
    const out = run(`<p>a</p><img src=x"y onerror=${hook}>`)
    expect(out).not.toMatch(/onerror/i)
    expect(out).toMatch(/^<p>a<\/p><img src="[^"]*">$/)
  })
  test('따옴표가 속성 이름이나 이름 가운데 끼어도 onerror 를 남기지 않는다', () => {
    for (const h of [`<img "a=1 onerror=${hook}>`, `<img src='x onerror=${hook}>`, `<img/onerror=${hook}>`, `<img src=x\nonerror\n=\n${hook}>`, `<img"onerror=${hook}>`]) {
      // 값 안에 글자로 남는 것은 괜찮고, 속성 이름으로 살아남지 않으면 된다
      expect(run(h)).not.toMatch(/[\s"]onerror[=\s>]/i)
      expect(run(h)).toMatch(/^(<img( [a-z-]+="[^"]*")*>)?$/)
    }
  })
  test('svg 안의 style 에 든 마크업은 태그로 살아나지 않는다', () => {
    const out = run(`<svg><style><img src=x onerror=${hook}></style></svg>`)
    expect(out).not.toMatch(/<img/i)
    expect(out).not.toMatch(/onerror=[^>]*>.*<\/style>.*<img/i)
    expect(out.match(/</g)).toHaveLength(4) // <svg> <style> </style> </svg> 만
  })
  test('math 안의 style 에 든 마크업은 태그로 살아나지 않는다', () => {
    const out = run(`<math><style><img src=x onerror=${hook}></style></math>`)
    expect(out).not.toMatch(/<img/i)
    expect(out.match(/</g)).toHaveLength(4)
  })
  test('style 안의 </style 변형과 주석 여는 글자도 태그가 되지 않는다', () => {
    const out = run(`<svg><style></style foo><!--<img src=x onerror=${hook}>--></style></svg>`)
    expect(out).not.toMatch(/<img|<!--/i)
  })
  test('이름이 깨진 태그와 속성은 버리고, 일반 태그는 그대로 둔다', () => {
    expect(run('<a"b>x</a"b>')).toBe('x')
    expect(run('<div data-a="1" @click="x" class=c>t</div>')).toBe('<div data-a="1" class="c">t</div>')
  })
  test('닫히지 않은 따옴표가 글 끝까지 이어져도 느려지지 않는다', () => {
    const t0 = Date.now()
    run('<a b="'.repeat(20000))
    run('<a b=\'' + ' x'.repeat(100000))
    expect(Date.now() - t0).toBeLessThan(1500)
  })
})
