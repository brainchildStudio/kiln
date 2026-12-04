// WK 작업 화면 와이어 데이터. 규칙 이름은 하네스 rules/rules.ts 의 실제 값이다.
// 점수식은 하네스 tools/ds-lint/score.ts 와 같다(오류 5점, 경고 2점). 규칙별 개수와 레인 결과는 예시값이다.
// 합계만 문서 숫자: 원본 위반 42 → 자동 고침 28개 → 남은 14 → 위반 0.

export type Sev = 'error' | 'warn'
export type Fix = 'auto' | 'suggest' | 'manual'

export interface RuleInfo {
  id: string
  title: string
  sev: Sev
  fix: Fix
  /** 하네스 why 의 첫 문장 */
  why: string
}

export const RULE_LIST: RuleInfo[] = [
  { id: 'color/token-only', title: '토큰 밖 색 금지', sev: 'error', fix: 'auto', why: '색 값이 코드에 박히면 다크 모드, 두 번째 테마, 대비 보정이 그 자리에서 끊겨요.' },
  { id: 'token/exists', title: '없는 토큰 이름 금지', sev: 'error', fix: 'suggest', why: '없는 변수는 오류 없이 빈 값이 돼요.' },
  { id: 'type/scale', title: '글자 크기는 타입 단계만', sev: 'error', fix: 'auto', why: '크기가 제각각이면 위계가 흐려져요.' },
  { id: 'space/scale', title: '간격은 4의 배수 단계만', sev: 'warn', fix: 'auto', why: '4px 격자에서 벗어난 간격은 화면이 쌓일수록 줄이 어긋나요.' },
  { id: 'touch/min-44', title: '누르는 요소는 44px 이상', sev: 'error', fix: 'suggest', why: '작은 버튼은 잘못 눌리고, 금융 화면에서는 잘못 누른 한 번이 송금 실수로 이어져요.' },
  { id: 'contrast/aa', title: '글자 대비 4.5:1', sev: 'error', fix: 'suggest', why: '연한 회색 글자는 밝은 화면 밖에서 읽히지 않아요.' },
  { id: 'number/tabular', title: '바뀌는 숫자는 고정폭', sev: 'warn', fix: 'auto', why: '폭이 제각각인 숫자는 값이 바뀔 때마다 글자가 좌우로 흔들려요.' },
  { id: 'copy/button-noun', title: '버튼 문구는 명사형', sev: 'warn', fix: 'auto', why: '버튼은 짧을수록 빨리 읽혀요.' },
  { id: 'copy/haeyo', title: '설명 문장은 해요체', sev: 'warn', fix: 'manual', why: '한 말투로 맞추면 화면이 한 사람이 쓴 것처럼 보여요.' },
  { id: 'a11y/label', title: '아이콘 버튼과 입력창에는 이름', sev: 'error', fix: 'suggest', why: '이름이 없으면 「버튼」이라고만 나와서 무엇을 누르는지 알 수 없어요.' },
]
export const RULE_BY_ID = Object.fromEntries(RULE_LIST.map((r) => [r.id, r]))

export type ElId = 'root' | 'card' | 'lbl1' | 'name' | 'lbl2' | 'amount' | 'fee' | 'input' | 'row' | 'next' | 'send' | 'icon' | 'note'

export interface Violation {
  n: number
  rule: string
  el: ElId
  found: string
  cand?: string
}

// 송금 확인 예시 화면(하네스 fixtures/transfer-confirm.before.tsx)의 위 요소부터 아래 요소 순서
const RAW: [string, ElId, string, string?][] = [
  ['color/token-only', 'root', 'background #f4f4f4', 'var(--surface-base)'],
  ['color/token-only', 'root', 'color #222222', 'var(--text-default)'],
  ['space/scale', 'root', 'padding 13px', '12px'],
  ['color/token-only', 'card', 'background #ffffff', 'var(--surface-raised)'],
  ['token/exists', 'card', 'var(--surface-card)', 'var(--surface-raised)'],
  ['type/scale', 'lbl1', 'font-size 13px', '14px'],
  ['color/token-only', 'lbl1', 'color #999999', 'var(--text-muted)'],
  ['contrast/aa', 'lbl1', '#999999 on #ffffff 2.8:1', '#767676'],
  ['type/scale', 'name', 'font-size 15px', '16px'],
  ['space/scale', 'name', 'margin-top 5px', '4px'],
  ['space/scale', 'name', 'margin-bottom 14px', '16px'],
  ['type/scale', 'lbl2', 'font-size 13px', '14px'],
  ['color/token-only', 'lbl2', 'color #999999', 'var(--text-muted)'],
  ['contrast/aa', 'lbl2', '#999999 on #ffffff 2.8:1', '#767676'],
  ['number/tabular', 'amount', '바뀌는 금액에 tabular 없음', 'className="tabular"'],
  ['color/token-only', 'amount', 'color #111111', 'var(--text-default)'],
  ['token/exists', 'amount', 'var(--text-strong)', 'var(--text-default)'],
  ['type/scale', 'fee', 'font-size 11px', '12px'],
  ['color/token-only', 'fee', 'color #bbbbbb', 'var(--text-muted)'],
  ['color/token-only', 'fee', 'background #ffffff', 'var(--surface-raised)'],
  ['contrast/aa', 'fee', '#bbbbbb on #ffffff 1.9:1', '#767676'],
  ['space/scale', 'fee', 'margin-top 6px', '8px'],
  ['a11y/label', 'input', '입력창에 aria-label 없음', 'aria-label="메모"'],
  ['space/scale', 'input', 'padding 0 13px', '12px'],
  ['space/scale', 'input', 'margin 10px 0', '12px'],
  ['space/scale', 'row', 'gap 6px', '8px'],
  ['touch/min-44', 'next', '높이 36px', 'min-h-11'],
  ['color/token-only', 'next', 'background #eeeeee', 'var(--surface-raised)'],
  ['copy/button-noun', 'next', '다음으로', '다음'],
  ['touch/min-44', 'send', '높이 32px', 'min-h-11'],
  ['color/token-only', 'send', 'background #2b6cff', 'var(--accent-default)'],
  ['color/token-only', 'send', 'color #8fb2ff', 'var(--accent-on)'],
  ['contrast/aa', 'send', '#8fb2ff on #2b6cff 2.4:1', '#ffffff'],
  ['copy/button-noun', 'send', '송금하기', '송금'],
  ['token/exists', 'send', 'var(--accent)', 'var(--accent-default)'],
  ['a11y/label', 'icon', '아이콘 버튼에 aria-label 없음', 'aria-label="닫기"'],
  ['space/scale', 'icon', 'margin-top 10px', '12px'],
  ['type/scale', 'note', 'font-size 11px', '12px'],
  ['color/token-only', 'note', 'color #777777', 'var(--text-muted)'],
  ['contrast/aa', 'note', '#777777 on #f4f4f4 4.1:1', '#6b6b6b'],
  ['copy/haeyo', 'note', '취소할 수 없습니다', '~해요, ~예요 로 끝내요'],
  ['token/exists', 'note', 'var(--muted, #888)', 'var(--text-muted)'],
]
export const VIOLATIONS: Violation[] = RAW.map(([rule, el, found, cand], i) => ({ n: i + 1, rule, el, found, cand }))

const isAuto = (v: Violation) => RULE_BY_ID[v.rule].fix === 'auto'
export const AUTO_COUNT = VIOLATIONS.filter(isAuto).length
export const REMAIN_AFTER_AUTO = VIOLATIONS.filter((v) => !isAuto(v))

export type VId = 'orig' | 'auto' | 'claude' | 'gpt' | 'manual' | 'fired'

export interface VersionDef {
  id: VId
  name: string
  /** 출처 칩 글자 */
  tag: string
  depth: number
  remaining: number[]
  /** 레인 판의 걸린 시간(예시값) */
  time?: string
}

const ids = (f: (v: Violation) => boolean) => VIOLATIONS.filter(f).map((v) => v.n)
export const VERSION_DEFS: Record<VId, VersionDef> = {
  orig: { id: 'orig', name: '원본', tag: '원', depth: 0, remaining: VIOLATIONS.map((v) => v.n) },
  auto: { id: 'auto', name: '자동 고침', tag: '자', depth: 1, remaining: REMAIN_AFTER_AUTO.map((v) => v.n) },
  claude: {
    id: 'claude',
    name: 'Claude',
    tag: 'C',
    depth: 2,
    remaining: ids((v) => REMAIN_AFTER_AUTO.includes(v) && (v.rule === 'copy/haeyo' || (v.rule === 'contrast/aa' && v.el === 'send'))),
    time: '18.4초',
  },
  gpt: {
    id: 'gpt',
    name: 'GPT',
    tag: 'G',
    depth: 2,
    remaining: ids((v) => REMAIN_AFTER_AUTO.includes(v) && (v.rule === 'touch/min-44' || v.rule === 'a11y/label' || (v.rule === 'contrast/aa' && v.el === 'fee'))),
    time: '24.1초',
  },
  manual: { id: 'manual', name: '직접 고침', tag: '수', depth: 2, remaining: ids((v) => v.rule === 'copy/haeyo') },
  fired: { id: 'fired', name: '구운 판', tag: '굽', depth: 3, remaining: ids((v) => v.rule === 'copy/haeyo') },
}

export const designScore = (errors: number, warns: number) => Math.max(0, 100 - errors * 5 - warns * 2)

export interface Resolved {
  def: VersionDef
  open: Violation[]
  excepted: Violation[]
  errors: number
  warns: number
  score: number
}

export function resolve(id: VId, exceptions: number[]): Resolved {
  const def = VERSION_DEFS[id]
  const hasEx = id === 'manual' || id === 'fired'
  const ex = hasEx ? exceptions : []
  const open = VIOLATIONS.filter((v) => def.remaining.includes(v.n) && !ex.includes(v.n))
  const excepted = VIOLATIONS.filter((v) => def.remaining.includes(v.n) && ex.includes(v.n))
  const errors = open.filter((v) => RULE_BY_ID[v.rule].sev === 'error').length
  const warns = open.length - errors
  return { def, open, excepted, errors, warns, score: designScore(errors, warns) }
}

export type Tab = 'check' | 'ai' | 'code'
export type Sheet = 'ex' | 'fire' | null

export interface Scene {
  key: string
  label: string
  /** 0 가져오기, 1 다듬기, 2 굽기, 3 굽기까지 채움 */
  step: 0 | 1 | 2 | 3
  versions: VId[]
  current: VId
  view: VId[]
  tab: Tab
  exceptions?: number[]
  aiKeys?: 'none' | 'both'
  lane?: 'idle' | 'running' | 'done' | 'failed'
  code?: 'view' | 'diff' | 'edit'
  sheet?: Sheet
  focusPin?: number
  previewError?: boolean
  scoring?: boolean
  fireTip?: boolean
  openGroup?: string
  readOnly?: boolean
}

const HAEYO_N = VIOLATIONS.find((v) => v.rule === 'copy/haeyo')!.n
const FOCUS_N = VIOLATIONS.find((v) => v.rule === 'contrast/aa' && v.el === 'send')!.n

const base = { step: 1 as const, tab: 'check' as Tab }
export const SCENES: Scene[] = [
  { key: 'original', label: 'F1-2 · F2-4 원본 판 (규칙별 개수는 예시값, 합계 42 · 28 · 14 는 문서 숫자)', ...base, step: 0, versions: ['orig'], current: 'orig', view: ['orig'] },
  { key: 'scoring', label: 'F2-4 점수 계산 중 (IA 4절 상태)', step: 0, tab: 'check', versions: ['orig'], current: 'orig', view: ['orig'], scoring: true },
  { key: 'preview-error', label: 'F2-5 미리보기 오류 (점수는 그대로 나옴)', step: 0, tab: 'check', versions: ['orig'], current: 'orig', view: ['orig'], previewError: true },
  { key: 'pin-focus', label: 'F3-2 · F3-3 핀 고름 (핀 하나와 검사 줄 강조)', ...base, step: 0, versions: ['orig'], current: 'orig', view: ['orig'], focusPin: FOCUS_N, openGroup: 'contrast/aa' },
  { key: 'autofix', label: 'F1-4 · F4-2 자동 고침 판 (번호는 원본과 같게 유지)', ...base, versions: ['orig', 'auto'], current: 'auto', view: ['auto'] },
  { key: 'ai-nokey', label: 'F1-5 · F6-1 AI 키 없음', ...base, tab: 'ai', versions: ['orig', 'auto'], current: 'auto', view: ['auto'], aiKeys: 'none' },
  { key: 'ai-key', label: 'F5-1 · F5-2 AI 키 있음', ...base, tab: 'ai', versions: ['orig', 'auto'], current: 'auto', view: ['auto'], aiKeys: 'both', lane: 'idle' },
  { key: 'lane-running', label: 'F5-3 레인 진행 (자리 프레임 둘)', ...base, tab: 'ai', versions: ['orig', 'auto'], current: 'auto', view: ['auto'], aiKeys: 'both', lane: 'running' },
  { key: 'lane-both', label: 'F5-4 · F7-2 레인 둘 나란히 (점수 · 시간은 예시값)', ...base, tab: 'ai', versions: ['orig', 'auto', 'claude', 'gpt'], current: 'claude', view: ['claude', 'gpt'], aiKeys: 'both', lane: 'done' },
  { key: 'lane-failed', label: 'F5-5 레인 실패 (GPT 한도, 판 만들지 않음)', ...base, tab: 'ai', versions: ['orig', 'auto', 'claude'], current: 'claude', view: ['claude'], aiKeys: 'both', lane: 'failed' },
  { key: 'code-diff', label: 'F4-3 · F7-3 코드 탭 diff (원본과 비교)', ...base, tab: 'code', versions: ['orig', 'auto'], current: 'auto', view: ['auto'], code: 'diff' },
  { key: 'manual-edit', label: 'F8-1 · F8-2 직접 고침 (1초 뒤 자동 저장, 판 생김)', ...base, tab: 'code', versions: ['orig', 'auto', 'manual'], current: 'manual', view: ['manual'], code: 'edit' },
  { key: 'exception-sheet', label: 'F8-4 예외 사유 시트 SH-EX', ...base, versions: ['orig', 'auto', 'manual'], current: 'manual', view: ['manual'], sheet: 'ex', focusPin: HAEYO_N, openGroup: 'copy/haeyo' },
  { key: 'exceptions', label: 'F8-5 예외 목록', ...base, versions: ['orig', 'auto', 'manual'], current: 'manual', view: ['manual'], exceptions: [HAEYO_N] },
  { key: 'fire-blocked', label: 'F9-1 굽기 꺼짐 (툴팁 위반 n개 남음)', ...base, versions: ['orig', 'auto'], current: 'auto', view: ['auto'], fireTip: true },
  { key: 'ready', label: 'F1-7 · F9-1 위반 0 굽기 켜짐', step: 2, tab: 'check', versions: ['orig', 'auto', 'manual'], current: 'manual', view: ['manual'], exceptions: [HAEYO_N] },
  { key: 'fire-sheet', label: 'F9-2 · F9-3 굽기 시트 SH-FIRE', step: 2, tab: 'check', versions: ['orig', 'auto', 'manual'], current: 'manual', view: ['manual'], exceptions: [HAEYO_N], sheet: 'fire' },
  { key: 'fired', label: 'F9-4 · F9-5 구운 판 (읽기 전용)', step: 3, tab: 'check', versions: ['orig', 'auto', 'manual', 'fired'], current: 'fired', view: ['fired'], exceptions: [HAEYO_N], readOnly: true },
  { key: 'reopen', label: 'F10-2 지난 판 다시 열기 (떠날 때의 나란히 그대로)', ...base, tab: 'code', versions: ['orig', 'auto', 'manual'], current: 'manual', view: ['auto', 'manual'], code: 'diff', exceptions: [] },
]

export const STATES = SCENES.map((s) => ({ key: s.key, label: s.label }))

// ---- 코드 탭 예시 줄 (하네스 fixtures/transfer-confirm.before.tsx 발췌) ----
export type Chunk = { t: 'ctx'; s: string } | { t: 'chg'; del: string; add: string; stage: 1 | 2 }
export const CODE: Chunk[] = [
  { t: 'ctx', s: '<div style={{' },
  { t: 'chg', del: '  background: "#f4f4f4",', add: '  background: "var(--surface-base)",', stage: 1 },
  { t: 'chg', del: '  padding: "13px", width: 340,', add: '  padding: "12px", width: 340,', stage: 1 },
  { t: 'ctx', s: '}}>' },
  { t: 'ctx', s: '  <p style={{' },
  { t: 'chg', del: '    fontSize: 13, color: "#999999",', add: '    fontSize: 14, color: "var(--text-muted)",', stage: 1 },
  { t: 'ctx', s: '  }}>받는 분</p>' },
  { t: 'ctx', s: '  <div style={{ fontSize: 30 }}>' },
  { t: 'chg', del: '    {(500000).toLocaleString("ko-KR")}원', add: '    <span className="tabular">{krw(500000)}</span>', stage: 1 },
  { t: 'ctx', s: '  </div>' },
  { t: 'ctx', s: '  <div style={{ display: "flex" }}>' },
  { t: 'chg', del: '    <button className="h-9">다음으로</button>', add: '    <button className="min-h-11">다음</button>', stage: 2 },
  { t: 'chg', del: '    <button className="h-8">송금하기</button>', add: '    <button className="min-h-11">송금</button>', stage: 2 },
  { t: 'ctx', s: '  </div>' },
]
export const STAGE: Record<VId, number> = { orig: 0, auto: 1, claude: 2, gpt: 2, manual: 2, fired: 2 }
