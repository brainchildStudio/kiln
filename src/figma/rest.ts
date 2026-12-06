// Figma REST API 로 프레임 하나를 받아 온다. 브라우저에서 api.figma.com 을 바로 부르고, 토큰은 이 기기 밖으로 나가지 않는다.
// 받은 노드는 FNode 꼴로 바꿔 samplesFromNodes 에 넣는다.
import { t } from '../i18n'
import { MAX_NODES, type FNode, type FPaint } from '../profile/figmaSamples'

const API = 'https://api.figma.com'

/** 프레임 주소에서 파일 키와 노드 번호를 읽는다. 프레임(node-id)이 없거나 Figma 주소가 아니면 null */
export function parseFigmaUrl(raw: string): { fileKey: string; nodeId: string } | null {
  const s = raw.trim()
  if (!s) return null
  let u: URL
  try {
    u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `https://${s}`)
  } catch {
    return null
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
  if (u.hostname !== 'figma.com' && !u.hostname.endsWith('.figma.com')) return null
  const p = u.pathname.split('/').filter(Boolean)
  if (p[0] !== 'design' && p[0] !== 'file' && p[0] !== 'proto') return null
  const fileKey = p[0] === 'design' && p[2] === 'branch' && p[3] ? p[3] : p[1]
  const node = u.searchParams.get('node-id')
  if (!fileKey || !node) return null
  const nodeId = node.replace(/-/g, ':')
  return /^\d+:\d+(?::\d+)*$|^[\w;:]+$/.test(nodeId) ? { fileKey, nodeId } : null
}

interface RPaint {
  type: string
  visible?: boolean
  opacity?: number
  color?: { r: number; g: number; b: number; a?: number }
}
export interface RNode {
  id: string
  name?: string
  type: string
  visible?: boolean
  absoluteBoundingBox?: { width: number; height: number }
  fills?: RPaint[]
  strokes?: RPaint[]
  strokeWeight?: number
  cornerRadius?: number
  characters?: string
  style?: { fontSize?: number }
  layoutMode?: 'NONE' | 'HORIZONTAL' | 'VERTICAL' | 'GRID'
  paddingTop?: number
  paddingRight?: number
  paddingBottom?: number
  paddingLeft?: number
  itemSpacing?: number
  counterAxisSpacing?: number
  children?: RNode[]
}

const paintOf = (p: RPaint): FPaint => {
  const o: FPaint = { type: p.type }
  if (p.visible === false) o.visible = false
  if (p.color) o.color = { r: p.color.r, g: p.color.g, b: p.color.b }
  const op = (p.opacity ?? 1) * (p.type === 'SOLID' ? (p.color?.a ?? 1) : 1)
  if (op !== 1) o.opacity = op
  return o
}

/** REST 노드를 FNode 로. 노드 수는 MAX_NODES 까지만 옮긴다 */
export function restToFNode(node: RNode): FNode {
  let count = 0
  const walk = (n: RNode): FNode => {
    count++
    const o: FNode = { id: n.id, type: n.type }
    if (n.visible === false) o.visible = false
    if (n.absoluteBoundingBox) {
      o.width = n.absoluteBoundingBox.width
      o.height = n.absoluteBoundingBox.height
    }
    if (n.fills) o.fills = n.fills.map(paintOf)
    if (n.strokes) o.strokes = n.strokes.map(paintOf)
    if (typeof n.strokeWeight === 'number') o.strokeWeight = n.strokeWeight
    if (typeof n.cornerRadius === 'number') o.cornerRadius = n.cornerRadius
    if (n.type === 'TEXT') {
      if (n.characters !== undefined) o.characters = n.characters
      if (typeof n.style?.fontSize === 'number') o.fontSize = n.style.fontSize
    }
    if (n.layoutMode) o.layoutMode = n.layoutMode
    for (const k of ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'itemSpacing', 'counterAxisSpacing'] as const) if (typeof n[k] === 'number') o[k] = n[k]
    if (n.children?.length) {
      const kids: FNode[] = []
      for (const c of n.children) {
        if (count >= MAX_NODES) break
        kids.push(walk(c))
      }
      o.children = kids
    }
    return o
  }
  return walk(node)
}

export type FigmaFrameResult = { ok: true; name: string; root: FNode; imageDataUrl?: string; imageUrl?: string } | { ok: false; error: string }

const dataUrlOf = async (blob: Blob) => {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return `data:${blob.type || 'image/png'};base64,${btoa(bin)}`
}

const failOf = (status: number) => t(status === 401 || status === 403 ? 'fg.err.token' : status === 404 ? 'fg.err.notFound' : status === 429 ? 'fg.err.rate' : 'fg.err.fail')

/** 프레임의 노드와 그림을 받아 온다. 그림은 data URL 로 바꿔 보고, 막히면 임시 주소를 그대로 돌려준다. 실패는 안내 문구로 돌려준다 */
export async function fetchFigmaFrame(token: string, fileKey: string, nodeId: string): Promise<FigmaFrameResult> {
  const tk = token.trim()
  if (!tk) return { ok: false, error: t('fg.err.noToken') }
  const headers = { 'X-Figma-Token': tk }
  const id = encodeURIComponent(nodeId)
  const key = encodeURIComponent(fileKey)
  try {
    const nres = await fetch(`${API}/v1/files/${key}/nodes?ids=${id}`, { headers })
    if (!nres.ok) return { ok: false, error: failOf(nres.status) }
    const nj = (await nres.json().catch(() => null)) as { nodes?: Record<string, { document?: RNode } | null> } | null
    const doc = nj?.nodes?.[nodeId]?.document
    if (!doc) return { ok: false, error: t('fg.err.node') }
    const ires = await fetch(`${API}/v1/images/${key}?ids=${id}&format=png&scale=1`, { headers })
    if (!ires.ok) return { ok: false, error: failOf(ires.status) }
    const ij = (await ires.json().catch(() => null)) as { images?: Record<string, string | null> } | null
    const imageUrl = ij?.images?.[nodeId]
    if (!imageUrl) return { ok: false, error: t('fg.err.image') }
    const base = { ok: true as const, name: doc.name || nodeId, root: restToFNode(doc) }
    try {
      const img = await fetch(imageUrl)
      if (!img.ok) return { ...base, imageUrl }
      return { ...base, imageDataUrl: await dataUrlOf(await img.blob()) }
    } catch {
      return { ...base, imageUrl }
    }
  } catch {
    return { ok: false, error: t('fg.err.network') }
  }
}

/** 프레임 그림 하나를 폭 가득 보여 주는 최소 HTML */
export function figmaHtml(name: string, src: string): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
  // 임시 주소는 시간이 지나면 만료된다. 깨지면 이유와 다시 받는 법을 대신 보인다
  const gone = src.startsWith('data:') ? '' : ` onerror="this.outerHTML='&lt;p style=&quot;margin:0;padding:48px 24px;font:14px/1.6 system-ui,sans-serif;color:#666;text-align:center&quot;&gt;${esc(esc(t('fg.imgExpired')))}&lt;/p&gt;'"`
  return `<img src="${esc(src)}" alt="${esc(name)}" style="width:100%;display:block"${gone}>`
}
