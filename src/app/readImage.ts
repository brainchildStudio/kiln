// 캡처 그림에서 스타일을 읽는다. 그림에서는 색상각만 추정하고, 모서리·글자 크기·간격은 읽지 않는다(코드에서만 읽음).
import { clusterPixels } from '../profile/pixels'
import { emptySamples, readStyle, type StyleRead } from '../profile/read'

const SIDE = 96

const load = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const im = new Image()
    im.onload = () => resolve(im)
    im.onerror = () => reject(new Error('image'))
    im.src = src
  })

/** data URL 그림을 작게 줄여 색 군집으로 읽는다. 읽지 못하면 null */
export async function readImageStyle(dataUrl: string): Promise<StyleRead | null> {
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
    return readStyle({ ...emptySamples(), colors }, { maxConfidence: 'medium' })
  } catch {
    return null
  }
}
