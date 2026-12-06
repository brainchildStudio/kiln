// 아이콘 점검. 3D, 스튜디오 작업대와 같은 점수, 굽기 흐름(꼭 고칠 것 -10, 살펴볼 것 -7)을 쓴다.
// 넷: 기준 색만 쓰기, 로고 글자 있음, 작은 크기에서 마크가 보임, 밝은 바탕에서 마크가 보임.
import { t } from '../i18n'
import { type Check, colorEq, openChecks, scoreOf } from '../bench3d/checks'
import type { ProjectProfile } from '../profile/model'
import { accentOf } from '../studio/apply'
import { contrast } from '../studio/render/color'
import { colorsOf, glyphContrast, minVisiblePx, wordOf } from './render'
import type { IconBody } from './model'

export { openChecks, scoreOf }
export type { Check }
export type IconCheckId = 'color' | 'word' | 'small' | 'light'

const pass = () => t('b3c.pass')
/** 밝은 바탕(흰색)에 놓았을 때 마크 바탕이 이 대비 아래면 윤곽이 옅다 */
export const LIGHT_MIN = 2

export function runIconChecks(body: IconBody, profile: ProjectProfile, palette: readonly string[]): Check<IconCheckId>[] {
  const own = body.accent
  const used = accentOf(profile, own)
  const colorOk = own === '' || palette.some((c) => colorEq(c, own)) || colorEq(used, accentOf(profile))
  const wordOk = wordOf(body, profile) !== ''
  const sizes = body.sizes.filter((s) => s <= 64)
  const smallest = sizes.length ? Math.min(...sizes) : 32
  const need = minVisiblePx(body)
  const smallOk = need <= smallest
  const c = colorsOf(profile, own)
  const lightRatio = contrast(c.primary, '#ffffff')
  const lightOk = lightRatio >= LIGHT_MIN
  const inner = glyphContrast(body, c)
  return [
    { id: 'color', label: t('ick.color'), sev: colorOk ? 'ok' : 'err', value: colorOk ? pass() : t('b3c.outside'), fixable: !colorOk },
    { id: 'word', label: t('ick.word'), sev: wordOk ? 'ok' : 'err', value: wordOk ? pass() : t('ick.empty'), fixable: false },
    { id: 'small', label: t('ick.small', { n: smallest }), sev: smallOk ? 'ok' : 'warn', value: smallOk ? pass() : t('ick.from', { n: need }), fixable: false },
    { id: 'light', label: t('ick.light'), sev: lightOk && inner >= 3 ? 'ok' : 'warn', value: lightOk && inner >= 3 ? pass() : lightOk ? t('ick.markContrast', { n: inner.toFixed(1) }) : t('ick.bgContrast', { n: lightRatio.toFixed(1) }), fixable: false },
  ]
}

/** 안전한 고침: 기준 밖 주색을 프로젝트 기준으로 되돌린다 */
export function autofixIcon(body: IconBody, profile: ProjectProfile, palette: readonly string[]): { body: IconBody; fixed: number } {
  const bad = runIconChecks(body, profile, palette).some((c) => c.id === 'color' && c.fixable)
  return bad ? { body: { ...body, accent: '' }, fixed: 1 } : { body, fixed: 0 }
}

/** 굽기 표시. 문서와 쓰는 프로필 값이 달라지면 다시 굽는다 */
export const iconSignature = (body: IconBody, profile: ProjectProfile) => JSON.stringify([body, profile.accent, profile.name, profile.nameEn, profile.tagline, profile.web, profile.email])
