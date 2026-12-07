// 기준 토큰 이름(accent-500, trend-down-text)을 사람이 읽는 이름으로 바꾼다. 순수 함수라 화면과 따로 시험한다.
// 말은 i18n 사전의 tn.* 키로 받아 오고, 밝기 단계 숫자와 모르는 이름은 그대로 둔다.
import { t, type Key } from '../i18n'

const HEAD: Record<string, Key> = {
  accent: 'tn.accent',
  neutral: 'tn.neutral',
  surface: 'tn.surface',
  text: 'tn.text',
  line: 'tn.line',
  trend: 'tn.trend',
  series: 'tn.series',
}
const STATUS: Record<string, Key> = { positive: 'tn.positive', negative: 'tn.negative', warning: 'tn.warning' }

/** 사람이 읽는 이름. 알 수 없는 이름은 원래 이름 그대로 */
export function tokenLabel(name: string): string {
  const n = name.replace(/^--/, '')
  const [head, ...rest] = n.split('-')
  if (head === 'status') return STATUS[rest[0]] ? t(STATUS[rest[0]]) : n
  if (!HEAD[head]) return n
  const step = rest.find((x) => /^\d+$/.test(x))
  const text = rest.includes('text')
  const up = rest[0] === 'up' ? t('tn.up') : rest[0] === 'down' ? t('tn.down') : ''
  const base = head === 'accent' && text ? t('tn.accentText') : head === 'trend' && text ? t('tn.text') : t(HEAD[head])
  return [up, base, step].filter(Boolean).join(' ')
}
