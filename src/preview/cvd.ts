// 색약 보기: 미리보기 iframe 에 씌우는 SVG feColorMatrix 필터 값.
// 적색약, 녹색약, 청색약 행렬은 Machado, Oliveira, Fernandes 2009 "A Physiologically-based Model for Simulation of Color Vision Deficiency" 의
// 심각도 1.0(완전 색맹) 표를 선형 RGB 에서 쓴다(필터는 color-interpolation-filters="linearRGB"). 흑백은 Rec.709 휘도 가중치다.

export type Cvd = 'none' | 'protan' | 'deutan' | 'tritan' | 'gray'
export const CVD_KINDS: Cvd[] = ['none', 'protan', 'deutan', 'tritan', 'gray']

type M3 = [number, number, number, number, number, number, number, number, number]

const M: Record<Exclude<Cvd, 'none'>, M3> = {
  protan: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deutan: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritan: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
  gray: [0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722],
}

/** feColorMatrix type="matrix" 의 values(5 x 4). 없음이면 null(필터를 씌우지 않는다) */
export function cvdMatrix(kind: Cvd): string | null {
  if (kind === 'none') return null
  const m = M[kind]
  const rows = [0, 3, 6].map((i) => `${m[i]} ${m[i + 1]} ${m[i + 2]} 0 0`)
  return [...rows, '0 0 0 1 0'].join(' ')
}

export const cvdFilterId = (kind: Cvd) => `kiln-cvd-${kind}`
/** iframe 에 줄 CSS filter 값. 없음이면 undefined */
export const cvdFilter = (kind: Cvd): string | undefined => (kind === 'none' ? undefined : `url(#${cvdFilterId(kind)})`)
