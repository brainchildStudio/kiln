// 캡처 그림에서 스타일을 읽는다. 그림에서는 색상각만 추정하고, 모서리·글자 크기·간격은 읽지 않는다(코드에서만 읽음).
import { AgentError, createApiAgent, errorLine, type Provider } from '../agent'
import { getLang, t } from '../i18n'
import { clusterPixels } from '../profile/pixels'
import { emptySamples, mergeVision, parseVision, readStyle, VISION_PROMPT, VISION_SYSTEM, type StyleRead } from '../profile/read'

const SIDE = 96

const load = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const im = new Image()
    im.onload = () => resolve(im)
    im.onerror = () => reject(new Error('image'))
    im.src = src
  })

export interface ImageRead {
  read: StyleRead
  /** 그림에서 가장 많이 쓰인 색(#rrggbb), 많은 순 */
  swatches: string[]
}

const hex = ([r, g, b]: [number, number, number]) => `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`

/** data URL 그림을 작게 줄여 색 군집으로 읽는다. 읽지 못하면 null */
export async function readImageStyle(dataUrl: string): Promise<ImageRead | null> {
  try {
    const im = await load(dataUrl)
    const k = Math.min(1, SIDE / Math.max(im.naturalWidth, im.naturalHeight))
    const w = Math.max(1, Math.round(im.naturalWidth * k))
    const h = Math.max(1, Math.round(im.naturalHeight * k))
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const g = c.getContext('2d', { willReadFrequently: true })
    if (!g) return null
    g.drawImage(im, 0, 0, w, h)
    const colors = clusterPixels(g.getImageData(0, 0, w, h).data)
    return { read: readStyle({ ...emptySamples(), colors }, { maxConfidence: 'medium' }), swatches: colors.slice(0, 6).map((c) => hex(c.rgb)) }
  } catch {
    return null
  }
}

/** 저장된 키 중 쓸 곳. Claude 를 먼저 본다 */
export const visionProvider = (keys: Partial<Record<Provider, string>>): Provider | null => (keys.anthropic ? 'anthropic' : keys.openai ? 'openai' : null)

/** 버튼을 눌렀을 때만 부른다. 그림을 AI 에 보내 모서리, 글자, 간격을 추정받아 base 에 합친다. 실패하면 사용자에게 보일 한 줄을 던진다 */
export async function readImageWithAi(dataUrl: string, base: StyleRead, keys: Partial<Record<Provider, string>>, signal?: AbortSignal): Promise<StyleRead> {
  const p = visionProvider(keys)
  if (!p) throw new Error(t('err.badKey'))
  let text: string
  try {
    text = (await createApiAgent(p, keys[p]!).ask(VISION_SYSTEM, `${VISION_PROMPT} Write the reasons in ${getLang() === 'ko' ? 'Korean' : 'English'}.`, [dataUrl], { signal })).text
  } catch (e) {
    throw new Error(e instanceof AgentError ? errorLine(e.kind) : t('err.network'))
  }
  const v = parseVision(text)
  if (!v) throw new Error(t('sr.aiBad'))
  return mergeVision(base, v)
}
