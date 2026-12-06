// 프로필 강조색으로 스타일 기준(토큰 CSS)을 만든다. 하네스 토큰 엔진(vendor)의 기본 묶음에서 강조색 램프와 그에서 나오는 값만 갈아 끼운다.
// 강조색이 비어 있으면 앱에 들어 있는 기본 CSS 를 그대로 돌려준다(글자 하나 안 바뀜).
import defaultTokens from '../lint/vendor/default-tokens.css?raw'
import { DEFAULT_DIALS, buildTokens, hueOf, type Dials } from '../lint/vendor/src/tokens/engine.ts'

/** 강조색은 기본 묶음의 둘째 색 자리(초록 한 점)에 들어간다. 첫째 색(먹 버튼)과 나머지 다이얼은 그대로 */
export const dialsFor = (accent: string): Dials => ({ ...DEFAULT_DIALS, hue: hueOf(accent), secondary: accent })

const LINE = /^(\s*)(--[\w-]+):\s*([^;]+);/gm

/** 기본 CSS 의 변수 줄 값을 주어진 변수 맵으로 바꾼다. 밝은 블록은 밝은 값, 어두운 블록은 어두운 값 */
export function swapCss(base: string, light: Record<string, string>, dark: Record<string, string>): string {
  const at = base.indexOf(':root[data-theme="dark"]')
  const swap = (css: string, vars: Record<string, string>) => css.replace(LINE, (m, ind: string, k: string) => (vars[k] === undefined ? m : `${ind}${k}: ${vars[k]};`))
  return at < 0 ? swap(base, light) : swap(base.slice(0, at), light) + swap(base.slice(at), dark)
}

/** 프로필 강조색으로 기본 CSS 를 갈아 끼운다 */
export function tokensCssFor(accent: string, base: string = defaultTokens): string {
  if (!accent) return base
  const dials = dialsFor(accent)
  return swapCss(base, buildTokens({ ...dials, theme: 'light' }).vars, buildTokens({ ...dials, theme: 'dark' }).vars)
}
