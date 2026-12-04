// 킬른 Flow 판 데이터. 정본: ai-design-harness/docs/workbench/KILN-FLOW.md (2026-12-04 기획판)
// 칸 문구는 문서 문구 그대로. flow-data.test.ts 가 단계 수 합계와 칩의 대상 흐름을 검사한다.

/** flow: 다른 흐름으로 이어짐(노랑) · out: 바깥(회색) · note: 덧붙임(흰) */
export type ChipKind = 'flow' | 'out' | 'note'

export interface Chip {
  k: ChipKind
  text: string
  /** k 가 flow 일 때 이어지는 흐름 번호. 예: F8 */
  to?: string
  /** 그 흐름 안의 단계 번호 */
  step?: number
}

export interface FlowStep {
  /** 흐름 안 단계 번호 */
  n: number
  /** 화면 ID. HM · WK · WK-TB · WK-L · WK-C · WK-R · ST · SH-IM · SH-EX · SH-FIRE · SH-DEL */
  sid: string
  /** 문서의 화면 칸 문구 */
  screen: string
  route: string
  tap?: string
  chips: Chip[]
  /** 와이어 캡처 `<화면 id>-<상태 key>`. 비면 화면 ID 이름표를 보여 준다 */
  shot?: string
}

export interface Flow {
  id: string
  title: string
  /** 흐름 목록 표의 단계 수 */
  stepCount: number
  tasks: string
  spine: boolean
  who?: string
  /** 찍기 위한 상태 */
  shootState?: string
  /** 끝나는 곳 */
  ends?: string
  steps: FlowStep[]
}

const to = (text: string, flow: string, step?: number): Chip => ({ k: 'flow', text, to: flow, step })
const out = (text: string): Chip => ({ k: 'out', text })
const note = (text: string): Chip => ({ k: 'note', text })

const s = (n: number, sid: string, screen: string, route: string, tap: string | undefined, chips: Chip[] = []): FlowStep => ({
  n,
  sid,
  screen,
  route,
  tap,
  chips,
})

const FLOW_LIST: Flow[] = [
  {
    id: 'F1',
    title: '첫 방문 · 예시로 해 보기 (키 없이 끝까지)',
    stepCount: 8,
    tasks: 'T4',
    spine: false,
    who: '링크로 처음 온 사람. 키가 없다.',
    shootState:
      '기기 저장 비움, 키 없음. 6 의 「후보 값으로 바꾸기」는 검사기가 후보를 낸 위반에만 보인다(대비·터치 크기처럼 판단이 필요한 것은 후보만 보이고 바꾸지는 않음, 하네스 규칙 그대로).',
    ends: '8. 여기까지 키 없이 된다는 것이 F1 의 요점이다.',
    steps: [
      s(1, 'HM', 'HM 처음', '/', '예시 카드 「예시로 해 보기」', [to('「새 작업」 → F2', 'F2'), out('「설정」 → ST')]),
      s(2, 'WK', 'WK 예시 · 원본 판', '/w/example → /w/:id', '(자동) 점수 배지 · 핀 42', [
        note('예시는 내 기기로 복사본을 만들어 열린다. 고쳐도 예시 원본은 그대로'),
      ]),
      s(3, 'WK-R', 'WK-R 검사 탭', '같은 곳', '「안전한 것 자동 고침(28개)」', [to('위반 줄을 눌러 핀 보기 → F3', 'F3')]),
      s(4, 'WK', 'WK · 자동 고침 판', '?v=<autofix>', '(자동) 점수 오름 · 남은 14', [
        note('왼쪽 판 목록에 「자동 고침」 줄이 생기고 지금 판이 됨'),
      ]),
      s(5, 'WK-R', 'WK-R AI 탭 · 키 없음', '같은 곳', '읽기만', [
        note('안내 「키를 넣으면 AI 가 나머지를 고쳐요」.'),
        to('「키 넣기」 → F6', 'F6'),
      ]),
      s(6, 'WK-R', 'WK-R 검사 탭 · 위반 줄', '같은 곳', '줄 하나 → 「후보 값으로 바꾸기」 또는 코드 탭 직접 고침', [
        to('끝까지 손으로 → F8', 'F8'),
        to('예외 → F8 4', 'F8', 4),
      ]),
      s(7, 'WK', 'WK · 위반 0', '같은 곳', '툴바 「굽기」(켜짐)', [note('남은 게 있으면 꺼진 채 툴팁 「위반 n개 남음」')]),
      s(8, 'SH-FIRE', 'SH-FIRE', '같은 곳 위', '「내려받기(zip)」', [to('→ F9 3 부터 같음', 'F9', 3)]),
    ],
  },
  {
    id: 'F2',
    title: '새 작업 가져오기 (붙여 넣기 · 파일 · 감지 · 미리보기 오류)',
    stepCount: 5,
    tasks: 'T1',
    spine: true,
    who: 'v0 · Lovable · Stitch · Claude 결과를 복사해 온 사람.',
    shootState: 'React 샘플 하나, HTML 샘플 하나(하네스 `scripts/browser-lint/sample.html`), 일부러 깨진 코드 하나.',
    ends: '4 또는 5. 이어서 F3.',
    steps: [
      s(1, 'HM', 'HM', '/', '「새 작업」'),
      s(2, 'SH-IM', 'SH-IM 가져오기', '/ 위', '붙여 넣기 칸에 코드', [
        note('「파일 올리기」(.tsx .jsx .html 하나). 감지 표시 「React+Tailwind」 / 「HTML」, 틀리면 손으로 바꿈'),
      ]),
      s(3, 'SH-IM', 'SH-IM · 이름', '같은 곳', '「가져오기」', [note('이름을 비우면 코드의 첫 제목 글자로. 비어 있는 코드면 버튼이 꺼짐')]),
      s(4, 'WK', 'WK · 원본 판', '/w/:id', '(자동) 미리보기 · 점수', [note('3초 안에 둘 다 보여야 함(M2 완료 기준 2)')]),
      s(5, 'WK', 'WK · 미리보기 오류', '같은 곳', '프레임 안 「코드 보기」', [
        note('점수는 그대로 나온다(검사는 미리보기와 따로 돎).'),
        to('코드 탭에서 고치면 → F8', 'F8'),
      ]),
    ],
  },
  {
    id: 'F3',
    title: '검사 읽기 (점수 · 핀 · 위반 목록 오가기)',
    stepCount: 4,
    tasks: 'T1',
    spine: true,
    ends: '사용자가 무엇이 남았는지 앎. 이어서 F4 · F5 · F8.',
    steps: [
      s(1, 'WK-TB', 'WK-TB 점수 배지', '/w/:id', '배지', [note('오른쪽 패널이 검사 탭으로')]),
      s(2, 'WK-C', 'WK-C 핀', '같은 곳', '핀 번호 하나', [note('검사 탭이 그 줄로 스크롤되고 줄이 강조됨')]),
      s(3, 'WK-R', 'WK-R 위반 줄', '같은 곳', '줄 하나', [note('캔버스가 그 핀으로 옮겨 가고 핀이 커짐. 코드 탭이 열려 있으면 그 줄로')]),
      s(4, 'WK-R', 'WK-R 규칙 묶음', '같은 곳', '묶음 머리(예: 색은 토큰만 · 12)', [
        note('접기 · 펼치기. 묶음 머리에 이유 한 줄과 좋은 예'),
      ]),
    ],
  },
  {
    id: 'F4',
    title: '안전한 것 자동 고침',
    stepCount: 3,
    tasks: 'T2',
    spine: true,
    steps: [
      s(1, 'WK-R', 'WK-R 검사 탭', '/w/:id', '「안전한 것 자동 고침(n개)」', [
        note('n 이 0 이면 버튼 없음, 대신 「자동으로 고칠 것 없음」'),
      ]),
      s(2, 'WK', 'WK · 자동 고침 판', '?v=<autofix>', '(자동)', [note('새 판이 지금 판이 됨. 판 목록에 원본 아래 들여 쓴 줄')]),
      s(3, 'WK-R', 'WK-R 결과 한 줄', '같은 곳', '「원본과 비교」', [note('코드 탭 diff 로. 「되돌리기」는 판 목록에서 원본을 고르면 됨')]),
    ],
  },
  {
    id: 'F5',
    title: '두 레인에 맡기기 [키]',
    stepCount: 6,
    tasks: 'T2',
    spine: true,
    who: '자동 고침 뒤 남은 위반(판단이 필요한 것)을 AI 에 맡길 때.',
    shootState: '실제 키로 한 번 돈 결과(F1 예시의 자동 고침 판에서, 남은 14). 두 레인 점수가 다르게 나온 판이 비교에 좋다.',
    steps: [
      s(1, 'WK-R', 'WK-R AI 탭', '/w/:id', '레인 칸 확인(Claude · GPT, 둘 다 켜짐)', [
        note('키가 하나뿐이면 그 레인만 켜지고 다른 칸에 「키 넣기」'),
      ]),
      s(2, 'WK-R', 'WK-R 요청 칸', '같은 곳', '「두 레인에 맡기기」', [note('기본 문장 「남은 위반 전부 고쳐 줘」. 덧붙일 말은 선택')]),
      s(3, 'WK-R', 'WK-R 진행', '같은 곳', '「멈추기」(선택)', [
        note('레인마다 보내는 중 → 받는 중 → 검사 중. 캔버스에는 자리 프레임 둘이 먼저 생김'),
      ]),
      s(4, 'WK', 'WK · 레인 판 둘', '?v=<claude>,<gpt>', '(자동) 나란히 모드로 열림', [note('각 프레임 머리에 점수 · 걸린 시간')]),
      s(5, 'WK-R', 'WK-R 레인 실패', '같은 곳', '「다시」', [
        out('키 틀림 → 「키 확인」(ST)'),
        note('한도 → 한 줄 안내'),
        note('응답이 코드가 아님 → 판을 만들지 않음(IA 7절 3)'),
      ]),
      s(6, 'WK-L', 'WK-L 판 목록', '같은 곳', '판 하나', [to('→ F7', 'F7')]),
    ],
  },
  {
    id: 'F6',
    title: '키 없이 AI 탭 · 키 넣고 돌아오기',
    stepCount: 5,
    tasks: 'T2',
    spine: false,
    steps: [
      s(1, 'WK-R', 'WK-R AI 탭 · 키 없음', '/w/:id', '「키 넣기」', [to('무시하고 F8(직접 고치기)로 가도 굽기까지 됨', 'F8')]),
      s(2, 'ST', 'ST 키 칸', '/settings#keys', 'Anthropic 또는 OpenAI 칸에 붙여 넣기', [
        note('설명 「키는 이 브라우저에만 저장돼요. 킬른 서버로 보내지 않아요.」'),
      ]),
      s(3, 'ST', 'ST 확인', '같은 곳', '「연결 확인」', [note('됨 · 틀림 · 확인 중. 틀리면 칸 아래 한 줄')]),
      s(4, 'ST', 'ST → WK', '「작업으로 돌아가기」', '같은 버튼', [note('AI 탭에서 왔을 때만 머리에 이 버튼이 뜸')]),
      s(5, 'WK-R', 'WK-R AI 탭 · 키 있음', '/w/:id', undefined, [to('→ F5 1', 'F5', 1)]),
    ],
  },
  {
    id: 'F7',
    title: '판 나란히 비교 · 고르기',
    stepCount: 4,
    tasks: 'T2',
    spine: true,
    steps: [
      s(1, 'WK-L', 'WK-L 판 목록', '/w/:id', 'Shift + 판 둘 · 셋', [to('레인 직후에는 이미 나란히(F5 4)', 'F5', 4)]),
      s(2, 'WK-C', 'WK-C 나란히', '?v=a,b', '프레임 머리 「이 판으로」', [
        note('같은 위반은 같은 번호 핀. 한쪽에만 남은 위반은 그쪽에만 핀'),
      ]),
      s(3, 'WK-R', 'WK-R 코드 탭 diff', '같은 곳', '「두 판 비교」', [note('고른 두 판끼리 diff')]),
      s(4, 'WK', 'WK · 지금 판 바뀜', '?v=<고른 판>', '(자동)', [note('툴바 점수가 그 판으로. 고르지 않은 판도 지우지 않고 남음')]),
    ],
  },
  {
    id: 'F8',
    title: '직접 고치기 · 예외로 두기',
    stepCount: 5,
    tasks: 'T2 · T3',
    spine: false,
    steps: [
      s(1, 'WK-R', 'WK-R 코드 탭', '/w/:id', '코드 고치기', [note('고치는 동안은 지금 판 위의 임시 상태')]),
      s(2, 'WK', 'WK · 직접 고침 판', '?v=<manual>', '멈추고 1초 뒤 자동 저장 · 다시 검사', [
        note('처음 고칠 때 한 번만 「직접 고침」 판이 생기고 그 뒤로는 같은 판에 덮어씀'),
      ]),
      s(3, 'WK-R', 'WK-R 검사 탭', '같은 곳', '위반 줄 더보기 「예외로 두기」', [note('판단으로 남길 위반(예: 지도 라이브러리 색)')]),
      s(4, 'SH-EX', 'SH-EX 예외 사유', '같은 곳 위', '사유 한 줄 → 「예외로 두기」', [note('사유가 비면 버튼 꺼짐. 「같은 규칙 전부」 체크')]),
      s(5, 'WK-R', 'WK-R 예외 목록', '같은 곳', '「예외 풀기」(선택)', [note('예외는 점수에서 빠지고 굽기 보고서에 사유와 함께 남음')]),
    ],
  },
  {
    id: 'F9',
    title: '굽기 · 내려받기',
    stepCount: 5,
    tasks: 'T3',
    spine: true,
    ends: '4. 보고서 첫 줄은 「규칙 n개 · 위반 0 · 예외 n」.',
    steps: [
      s(1, 'WK-TB', 'WK-TB 「굽기」', '/w/:id', '「굽기」', [note('위반이 남아 있으면 꺼짐, 툴팁 「위반 n개 남음」. 예외만 남았으면 켜짐')]),
      s(2, 'SH-FIRE', 'SH-FIRE', '같은 곳 위', '묶음 체크 확인', [
        note('코드 파일 · 토큰 CSS · 점수 보고서(md). 예외가 있으면 사유 목록이 보고서에 들어간다는 한 줄'),
      ]),
      s(3, 'SH-FIRE', 'SH-FIRE · 내려받기', '같은 곳', '「내려받기(zip)」', [note('파일 이름 `<작업 이름>-kiln.zip`')]),
      s(4, 'WK', 'WK · 구운 판', '?v=<fired>', '(자동)', [note('판 목록에 「구운 판」(잠금 아이콘). 단계 표시가 굽기까지 채워짐')]),
      s(5, 'WK', 'WK · 구운 판 보기', '같은 곳', '「여기서 새 판」(선택)', [note('구운 판은 읽기 전용. 다시 다듬으려면 새 판')]),
    ],
  },
  {
    id: 'F10',
    title: '다시 열기 · 작업 정리',
    stepCount: 4,
    tasks: 'T5',
    spine: false,
    steps: [
      s(1, 'HM', 'HM 작업 있음', '/', '최근 작업 카드', [note('카드에 점수 · 지금 단계 · 고친 때')]),
      s(2, 'WK', 'WK · 지난 지금 판', '/w/:id', '(자동)', [note('떠날 때의 판과 나란히 모드 그대로')]),
      s(3, 'HM', 'HM 카드 더보기', '/', '「이름 바꾸기」 · 「복제」 · 「삭제」', [note('삭제 → SH-DEL')]),
      s(4, 'SH-DEL', 'SH-DEL', '/ 위', '「삭제」', [note('「이 기기에서 지워지고 되살릴 수 없어요」. ST 「전체 지우기」도 같은 시트')]),
    ],
  },
]

/**
 * 단계별 와이어 캡처 (`<화면 id>-<상태 key>`, src/wire 의 /wire/<id>?state=<key>).
 * 상태 label 앞의 Flow 단계 번호로 맞췄고, 번호가 없는 단계는 가장 가까운 상태를 골랐다.
 * 번호 없음: F1-3 F1-6 F1-8 F2-1 F3-1 F3-4 F4-1 F5-6 F6-5 F7-1 F7-4 F8-3
 */
const SHOT_OF: Record<string, string> = {
  'F1-1': 'hm-first', 'F1-2': 'wk-original', 'F1-3': 'wk-original', 'F1-4': 'wk-autofix', 'F1-5': 'wk-ai-nokey',
  'F1-6': 'wk-pin-focus', 'F1-7': 'wk-ready', 'F1-8': 'wk-fire-sheet',
  'F2-1': 'hm-first', 'F2-2': 'hm-im-empty', 'F2-3': 'hm-im-react', 'F2-4': 'wk-original', 'F2-5': 'wk-preview-error',
  'F3-1': 'wk-original', 'F3-2': 'wk-pin-focus', 'F3-3': 'wk-pin-focus', 'F3-4': 'wk-pin-focus',
  'F4-1': 'wk-original', 'F4-2': 'wk-autofix', 'F4-3': 'wk-code-diff',
  'F5-1': 'wk-ai-key', 'F5-2': 'wk-ai-key', 'F5-3': 'wk-lane-running', 'F5-4': 'wk-lane-both', 'F5-5': 'wk-lane-failed', 'F5-6': 'wk-lane-both',
  'F6-1': 'wk-ai-nokey', 'F6-2': 'st-none', 'F6-3': 'st-checking', 'F6-4': 'st-from-ai', 'F6-5': 'wk-ai-key',
  'F7-1': 'wk-lane-both', 'F7-2': 'wk-lane-both', 'F7-3': 'wk-code-diff', 'F7-4': 'wk-lane-both',
  'F8-1': 'wk-manual-edit', 'F8-2': 'wk-manual-edit', 'F8-3': 'wk-manual-edit', 'F8-4': 'wk-exception-sheet', 'F8-5': 'wk-exceptions',
  'F9-1': 'wk-fire-blocked', 'F9-2': 'wk-fire-sheet', 'F9-3': 'wk-fire-sheet', 'F9-4': 'wk-fired', 'F9-5': 'wk-fired',
  'F10-1': 'hm-works', 'F10-2': 'wk-reopen', 'F10-3': 'hm-menu', 'F10-4': 'hm-del',
}

export const FLOWS: Flow[] = FLOW_LIST.map((f) => ({
  ...f,
  steps: f.steps.map((st) => ({ ...st, shot: SHOT_OF[`${f.id}-${st.n}`] })),
}))

/** 척추 흐름 순서 */
export const SPINE = ['F2', 'F3', 'F4', 'F5', 'F7', 'F9']

export const FLOW_TOTAL_NOTE = '합계 10흐름 · 49단계. 척추는 F2 → F3 → F4 → F5 → F7 → F9.'

/** 시트 칸 여부: 화면 ID 가 SH- 로 시작 */
export const isSheet = (sid: string): boolean => sid.startsWith('SH-')
