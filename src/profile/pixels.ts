// 그림 픽셀에서 대표 색을 뽑는다. 채널을 16 단계로 줄인 히스토그램이라 단순하고 결과가 결정적이다.
// canvas 를 모르는 순수 함수라 Uint8ClampedArray(RGBA)만 있으면 시험할 수 있다.
import type { ColorSample } from './read'

export interface ClusterOptions {
  /** 돌려줄 색 개수 */
  top?: number
  /** 이 비율보다 적게 차지한 색은 잡음으로 버림 */
  minShare?: number
}

const STEP = 16

export function clusterPixels(data: Uint8ClampedArray, { top = 12, minShare = 0.004 }: ClusterOptions = {}): ColorSample[] {
  const bins = new Map<number, { n: number; r: number; g: number; b: number }>()
  let seen = 0
  for (let i = 0; i + 3 < data.length; i += 4) {
    if (data[i + 3] < 128) continue
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const key = Math.floor(r / STEP) * 256 + Math.floor(g / STEP) * 16 + Math.floor(b / STEP)
    const bin = bins.get(key)
    if (bin) {
      bin.n++
      bin.r += r
      bin.g += g
      bin.b += b
    } else bins.set(key, { n: 1, r, g, b })
    seen++
  }
  if (!seen) return []
  return [...bins.entries()]
    .sort((a, b) => b[1].n - a[1].n || a[0] - b[0])
    .slice(0, top)
    .filter(([, v]) => v.n / seen >= minShare)
    .map(([, v]) => ({ rgb: [Math.round(v.r / v.n), Math.round(v.g / v.n), Math.round(v.b / v.n)] as [number, number, number], weight: v.n / seen }))
}
