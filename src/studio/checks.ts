import { t } from '../i18n'
// 스튜디오 점검. 3D 작업대와 같은 점수, 굽기 흐름(꼭 고칠 것 -10, 살펴볼 것 -7)을 쓴다.
// 세 가지: 기준 색만 쓰기, 빈 칸 없음, 글자 넘침 없음. 넘침은 화면에 그린 뒤 재는 값이라 바깥에서 받는다.
import { type Check, colorEq, openChecks, scoreOf } from '../bench3d/checks'
import type { ProjectProfile } from '../profile/model'
import { accentOf, snsCardEmpty, snsIssueOf, printProfileOf } from './apply'
import type { SnsBody, PrintBody, StudioDoc } from './model'
import { exportBlock } from './sheets'
import type { Fit } from './render/print/fit'
import { MIN_PT } from './render/print/units'

export { openChecks, scoreOf }
export type { Check }

export type StudioCheckId = 'color' | 'empty' | 'overflow'

/** 글자 넘침 측정값. null 이면 아직 못 쟀음(그린 직후) */
export type Overflow = Pick<Fit, 'out' | 'cut' | 'minPt'> | null

const pass = () => t('b3c.pass')

export function runStudioChecks(doc: StudioDoc, profile: ProjectProfile, palette: readonly string[], overflow: Overflow): Check<StudioCheckId>[] {
  const own = doc.body.accent
  const used = accentOf(profile, own)
  const colorOk = own === '' || palette.some((c) => colorEq(c, own)) || colorEq(used, accentOf(profile))
  let emptyN = 0
  let emptyText = ''
  if (doc.kind === 'sns') {
    emptyN = (doc.body as SnsBody).cards.filter((c) => snsCardEmpty(c) || snsIssueOf(c) !== null).length
    emptyText = t('ws.nSheets', { n: emptyN })
  } else {
    const why = exportBlock(doc.body as PrintBody, printProfileOf(profile, used))
    emptyN = why ? 1 : 0
    emptyText = why ? t('stc.bodyEmpty') : ''
  }
  const fitBad = overflow ? overflow.out + overflow.cut : 0
  const tiny = overflow ? overflow.minPt > 0 && overflow.minPt < MIN_PT : false
  const overflowOk = !fitBad && !tiny
  return [
    { id: 'color', label: t('stc.color'), sev: colorOk ? 'ok' : 'err', value: colorOk ? pass() : t('b3c.outside'), fixable: !colorOk },
    { id: 'empty', label: t('stc.fill'), sev: emptyN === 0 ? 'ok' : 'err', value: emptyN === 0 ? pass() : emptyText, fixable: false },
    { id: 'overflow', label: t('stc.safe'), sev: overflowOk ? 'ok' : 'warn', value: overflow ? (overflowOk ? pass() : tiny && !fitBad ? `${overflow.minPt}pt` : t('stc.places', { n: fitBad })) : t('stc.measuring'), fixable: false },
  ]
}

/** 안전한 고침: 기준 밖 강조색을 프로젝트 기준으로 되돌린다 */
export function autofixStudio(doc: StudioDoc, profile: ProjectProfile, palette: readonly string[]): { doc: StudioDoc; fixed: number } {
  const bad = runStudioChecks(doc, profile, palette, null).some((c) => c.id === 'color' && c.fixable)
  if (!bad) return { doc, fixed: 0 }
  return { doc: { ...doc, body: { ...doc.body, accent: '' } } as StudioDoc, fixed: 1 }
}

/** 굽기 표시. 문서와 쓰는 프로필 값이 달라지면 다시 굽는다 */
export const studioSignature = (doc: StudioDoc, profile: ProjectProfile) => JSON.stringify([doc, profile])
