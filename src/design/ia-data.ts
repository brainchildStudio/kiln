// 킬른 IA 판 데이터. 정본: ai-design-harness/docs/workbench/KILN-IA.md (2026-12-04 기획판)
// 칸 문구는 문서 문구 그대로. 화면 코드와 떼어 두고 ia-data.test.ts 가 화살표 대상을 검사한다.

/** 상시 · 조건([키]) · 시트 · 앱에서만 · 예정([M3] · [M4]) */
export type Kind = 'now' | 'cond' | 'sheet' | 'app' | 'plan'

export interface Go {
  /** 칸 id, 그룹 id, 열 id 중 하나 */
  to: string
  label: string
}

export interface IaCell {
  id: string
  t: string
  kind: Kind
  /** 칸 오른쪽 위 표기. 예: [키] */
  tag?: string
  /** 진입점(← 뒤) */
  from?: string
  lines?: string[]
  go?: Go[]
  /** 7절 결정 필요 번호 */
  q?: number[]
  kids?: IaCell[]
}

export interface IaGroup {
  id: string
  title?: string
  sub?: string
  /** 열 안에서 놓일 세로줄(0부터). 기본 0 */
  lane?: number
  cells: IaCell[]
}

export interface IaColumn {
  id: string
  label: string
  route?: string
  tag?: string
  question?: string
  lanes?: number
  groups: IaGroup[]
}

const c = (id: string, t: string, x: Partial<IaCell> = {}): IaCell => ({ id, t, kind: 'now', ...x })

export const IA_COLUMNS: IaColumn[] = [
  {
    id: 'HM',
    label: 'HM 홈',
    route: '/',
    tag: '[M2]',
    question: '이어서 할 작업이 뭐고, 새로 하나 시작하려면 어디를 누르나',
    groups: [
      {
        id: 'HM-main',
        cells: [
          c('HM-head', '머리: 워드마크 Kiln · 「설정」', { go: [{ to: 'ST', label: 'ST' }] }),
          c('HM-new', '「새 작업」 (주 버튼)', { go: [{ to: 'SH-IM', label: 'SH-IM 가져오기' }] }),
          c('HM-example', '예시 작업 카드 「예시로 해 보기」', {
            lines: ['송금 확인 화면, 위반 42'],
            go: [{ to: 'WK', label: 'WK (예시 복사본)' }],
            q: [2],
          }),
          c('HM-recent', '최근 작업 목록', {
            lines: ['카드: 이름 · 점수 · 단계 · 고친 때'],
            go: [{ to: 'WK', label: 'WK' }],
            kids: [
              c('HM-more', '카드 더보기', {
                lines: ['「이름 바꾸기」 · 「복제」 · 「삭제」'],
                go: [{ to: 'SH-DEL', label: 'SH-DEL 확인' }],
              }),
            ],
          }),
          c('HM-empty', '빈 상태(작업 없음)', { lines: ['예시 카드가 맨 위로, 짧은 설명 네 줄(가져오기 · 점검 · 고치기 · 굽기)'] }),
          c('HM-foot', '바닥 줄', { lines: ['「작업은 이 기기에만 저장」'] }),
        ],
      },
    ],
  },
  {
    id: 'WK',
    label: 'WK 작업',
    route: '/w/:id',
    tag: '[M2]',
    question: '이 화면은 지금 몇 점이고, 무엇이 남았고, 구울 수 있나',
    lanes: 2,
    groups: [
      {
        id: 'WK-TB',
        title: 'WK-TB 툴바',
        sub: '높이 40',
        lane: 0,
        cells: [
          c('WK-TB-home', '「홈」 · 작업 이름', { lines: ['누르면 바로 고침'] }),
          c('WK-TB-step', '단계 표시: 가져오기 › 점검 › 고치기 › 굽기', { lines: ['지금 단계 굵게, 누르면 그 단계 탭으로'] }),
          c('WK-TB-score', '점수 배지', { lines: ['지금 판의 점수 · 오류 n · 경고 n'] }),
          c('WK-TB-fire', '「굽기」', {
            lines: ['조건이 맞을 때만 켜짐, 꺼져 있으면 툴팁 「위반 n개 남음」'],
            go: [{ to: 'SH-FIRE', label: 'SH-FIRE' }],
            q: [1],
          }),
        ],
      },
      {
        id: 'WK-L',
        title: 'WK-L 왼쪽 패널',
        sub: '폭 240',
        lane: 0,
        cells: [
          c('WK-L-list', '판 목록', {
            lines: [
              '원본 · 자동 고침 · Claude · GPT · 직접 고침 · 구운 판',
              '각 줄: 판 이름 · 출처 아이콘 · 점수 · 부모 판(들여쓰기)',
              '한 번 누르면 캔버스에 그 판, Shift 로 둘·셋 고르면 나란히',
            ],
          }),
          c('WK-L-new', '「새 원본」', {
            kind: 'plan',
            tag: '[M3]',
            go: [{ to: 'SH-IM', label: 'SH-IM 가져오기' }],
          }),
          c('WK-L-base', '기준', {
            lines: ['지금 쓰는 토큰 묶음 이름(하네스 기본 · 내 다이얼)'],
            go: [{ to: 'ST-tokens', label: 'ST 기준 토큰' }],
            q: [4],
          }),
        ],
      },
      {
        id: 'WK-C',
        title: 'WK-C 가운데 캔버스',
        sub: '무한 캔버스, 점 격자',
        lane: 0,
        cells: [
          c('WK-C-frame', '판 프레임', { lines: ['미리보기(샌드박스 iframe, 내보낼 코드와 같은 것) + 프레임 이름 · 점수'] }),
          c('WK-C-width', '폭 전환', { lines: ['390 · 768 · 1280 (프레임마다)'] }),
          c('WK-C-pin', '위반 핀(번호) on/off', {
            lines: ['핀을 누르면'],
            go: [{ to: 'WK-R-inspect', label: 'WK-R 검사 탭의 그 줄로' }],
          }),
          c('WK-C-side', '나란히 모드', { lines: ['프레임 2~3개, 같은 위반은 같은 번호'] }),
          c('WK-C-err', '미리보기 오류', {
            lines: ['프레임 안에 오류 한 줄 + 「코드 보기」'],
            go: [{ to: 'WK-R-code', label: 'WK-R 코드 탭' }],
          }),
        ],
      },
      {
        id: 'WK-R-inspect',
        title: 'WK-R 검사 탭',
        sub: 'WK-R 오른쪽 패널 · 폭 300, 탭 셋',
        lane: 1,
        cells: [
          c('WK-R-score', '점수 · 오류 · 경고 · 예외 수'),
          c('WK-R-autofix', '「안전한 것 자동 고침」(n개)', { go: [{ to: 'WK-L-list', label: '새 판 「자동 고침」' }] }),
          c('WK-R-viol', '위반 목록 (규칙별 묶음)', {
            lines: ['줄: 번호 · 규칙 · 이유 · 후보 값'],
            kids: [
              c('WK-R-more', '줄 더보기: 「예외로 두기」', { go: [{ to: 'SH-EX', label: 'SH-EX 사유 적기' }] }),
            ],
          }),
          c('WK-R-exc', '예외 목록', { lines: ['사유 포함, 「예외 풀기」'] }),
        ],
      },
      {
        id: 'WK-R-ai',
        title: 'WK-R AI 탭',
        sub: 'WK-R 오른쪽 패널 · 폭 300, 탭 셋',
        lane: 1,
        cells: [
          c('WK-R-lanes', '레인 칸 둘: Claude · GPT', { kind: 'cond', tag: '[키]', lines: ['각: 모델 이름 · 키 상태'] }),
          c('WK-R-req', '요청 칸', { lines: ['기본 문장 「남은 위반 전부 고쳐 줘」 + 덧붙일 말'] }),
          c('WK-R-send', '「두 레인에 맡기기」', { go: [{ to: 'WK-L-list', label: '레인마다 새 판' }] }),
          c('WK-R-prog', '진행', {
            lines: ['레인마다 단계(보내는 중 · 받는 중 · 검사 중) · 결과 점수 · 「멈추기」'],
            q: [3],
          }),
          c('WK-R-nokey', '키 없음', {
            lines: ['레인 칸 자리에 안내 「키를 넣으면 AI 가 나머지를 고쳐요」 + 「키 넣기」'],
            go: [{ to: 'ST-keys', label: 'ST' }],
            q: [1],
          }),
        ],
      },
      {
        id: 'WK-R-code',
        title: 'WK-R 코드 탭',
        sub: 'WK-R 오른쪽 패널 · 폭 300, 탭 셋',
        lane: 1,
        cells: [
          c('WK-R-edit', '지금 판 코드', { lines: ['편집 가능, 고치면 「직접 고침」 판으로 저장 · 다시 검사'] }),
          c('WK-R-diff', '「원본과 비교」 diff'),
          c('WK-R-copy', '「복사」'),
        ],
      },
    ],
  },
  {
    id: 'ST',
    label: 'ST 설정',
    route: '/settings',
    tag: '[M2]',
    question: '내 키와 기준 토큰이 어떻게 들어가 있고, 어디에 저장되나',
    groups: [
      {
        id: 'ST-main',
        cells: [
          c('ST-keys', '키: Anthropic · OpenAI', {
            lines: ['넣기 · 지우기 · 「연결 확인」', '설명: 「키는 이 브라우저에만 저장. 킬른 서버로 보내지 않음」'],
          }),
          c('ST-tokens', '기준 토큰', {
            lines: ['하네스 기본 · 「다이얼 JSON 가져오기」 · 지금 값 미리보기'],
            q: [4],
          }),
          c('ST-store', '저장', {
            lines: ['작업 수 · 쓴 용량 · 「모든 작업 내보내기(JSON)」 · 「전체 지우기」'],
            go: [{ to: 'SH-DEL', label: 'SH-DEL' }],
          }),
          c('ST-app', '앱 안내 줄', { kind: 'app', tag: '[앱]', lines: ['「로컬 Claude Code · Codex 를 쓰려면 앱」'] }),
        ],
      },
    ],
  },
  {
    id: 'SH',
    label: '공통 시트',
    groups: [
      {
        id: 'SH-main',
        cells: [
          c('SH-IM', 'SH-IM 가져오기', {
            kind: 'sheet',
            tag: '[시트]',
            from: 'HM 「새 작업」, WK 판 목록 「새 원본」[M3]',
            lines: [
              '붙여 넣기 칸(React+Tailwind 또는 HTML, 자동 감지 · 손으로 바꾸기)',
              '「파일 올리기」(.tsx .jsx .html, 하나)',
              '작업 이름(비우면 첫 제목에서)',
              '「가져오기」',
            ],
            go: [{ to: 'WK', label: 'WK (원본 판 + 첫 점수)' }],
          }),
          c('SH-EX', 'SH-EX 예외 사유', {
            kind: 'sheet',
            tag: '[시트]',
            from: '위반 줄 더보기',
            lines: ['사유 한 줄(필수) · 「예외로 두기」 · 같은 규칙 전부 적용 체크'],
          }),
          c('SH-FIRE', 'SH-FIRE 굽기', {
            kind: 'sheet',
            tag: '[시트]',
            from: 'WK-TB 「굽기」',
            lines: ['판 이름 · 점수 0 · 예외 n(사유 목록)', '묶음 체크: 코드 파일 · 토큰 CSS · 점수 보고서(md)', '「내려받기(zip)」'],
            go: [{ to: 'WK-L-list', label: '「구운 판」 생김, 툴바 단계 「굽기」 완료' }],
          }),
          c('SH-DEL', 'SH-DEL 지우기 확인', { kind: 'sheet', tag: '[시트]', from: '작업 삭제, 전체 지우기' }),
        ],
      },
    ],
  },
]

/** 칸 아래 칸까지 펼친 목록 */
export function flattenCells(cells: IaCell[]): IaCell[] {
  return cells.flatMap((x) => [x, ...flattenCells(x.kids ?? [])])
}

export const allIaCells = (): IaCell[] => IA_COLUMNS.flatMap((col) => col.groups.flatMap((g) => flattenCells(g.cells)))

/** 화살표가 가리킬 수 있는 id: 열, 그룹, 칸 */
export const iaTargetIds = (): Set<string> =>
  new Set([
    ...IA_COLUMNS.map((col) => col.id),
    ...IA_COLUMNS.flatMap((col) => col.groups.map((g) => g.id)),
    ...allIaCells().map((x) => x.id),
  ])

// 0절 표기
export const IA_LEGEND: { kind: Kind; mark: string; text: string }[] = [
  { kind: 'now', mark: '[M2]', text: '첫 공개에 들어감' },
  { kind: 'cond', mark: '[키]', text: '사용자 키가 있어야 보임·동작' },
  { kind: 'sheet', mark: '[시트]', text: '주소 없이 화면 위에 뜨는 시트·대화상자' },
  { kind: 'app', mark: '[앱]', text: '데스크톱 앱에서만(로컬 CLI 레인·폴더 접근). 웹에서는 「앱에서 열기」 안내' },
  { kind: 'plan', mark: '[M3] · [M4]', text: '다음 단계. 자리만 잡아 두고 M2 에는 그리지 않음' },
]

// 2절 겹침 표
export const IA_OVERLAPS: { job: string; entry: string; note: string }[] = [
  { job: '새 작업', entry: 'HM 「새 작업」 / HM 빈 상태', note: 'M3 에서 WK 안 「새 원본」 추가' },
  { job: '판 만들기', entry: '자동 고침 / 두 레인 / 코드 탭 직접 고침', note: '셋 다 「지금 판」을 부모로 삼음' },
  { job: '굽기', entry: 'WK-TB 「굽기」 하나', note: '일부러 하나만 둔다' },
  { job: '설정 열기', entry: 'HM 머리 / WK-L 기준 / AI 탭 「키 넣기」', note: 'AI 탭에서 가면 키 칸으로 바로, 돌아오면 같은 작업' },
]

// 3절 판 모델
export const IA_VERSION_MODEL: { field: string; meaning: string }[] = [
  { field: '`id` · `parentId`', meaning: '판끼리 나무 꼴. 원본만 부모 없음' },
  { field: '`source`', meaning: '`original` · `autofix` · `lane:claude` · `lane:gpt` · `manual` · `fired` · `image`(이미지로 시작한 일의 첫 판)' },
  { field: '`lang`', meaning: '`react` · `html`' },
  { field: '`code`', meaning: '판의 코드 전체' },
  { field: '`violations` · `score`', meaning: '검사 결과(브라우저 검사기 `tools/ds-lint/browser.ts`)' },
  { field: '`exceptions`', meaning: '규칙 · 위치 · 사유' },
  { field: '`createdAt` · `meta`', meaning: '레인이면 모델 · 걸린 시간 · 쓴 토큰' },
]

// 4절 상태
export const IA_STATES: { screen: string; states: string }[] = [
  { screen: 'HM', states: '처음(작업 0) · 작업 있음 · 저장 공간 부족' },
  {
    screen: 'WK',
    states: '미리보기 오류 · 점수 계산 중 · 위반 0 · 레인 진행 중 · 레인 실패(키 틀림 · 한도 · 응답이 코드가 아님) · 나란히 모드 · 구운 판 보기(읽기 전용)',
  },
  { screen: 'ST', states: '키 없음 · 키 확인 중 · 키 틀림 · 키 됨' },
]

// 5절 주소
export const IA_ROUTES: { path: string; screen: string }[] = [
  { path: '/', screen: 'HM' },
  { path: '/w/:id', screen: 'WK, 지금 판' },
  { path: '/w/:id?v=:versionId', screen: 'WK, 그 판' },
  { path: '/w/:id?v=a,b', screen: 'WK, 나란히' },
  { path: '/w/example', screen: '예시 작업(열면 내 기기로 복사본을 만들고 `/w/:id` 로 바뀜)' },
  { path: '/settings · /settings#keys', screen: 'ST, 키 칸으로' },
]

// 6절 M3 이후 자리 (판에는 그리지 않음)
export const IA_LATER: string[] = [
  '[M3] URL 로 가져오기, 레인 셋, 스타터 묶음(검사기 · 훅 · 스킬) 굽기, WK 안 「새 원본」.',
  '[M4] 3D · 아이콘 작업대(클레이 스튜디오 합류). 작업대 전환은 WK-TB 왼쪽 끝. Figma · PNG 굽기.',
  '[앱] 로컬 CLI 레인, 폴더 열기, 파일 탭 줄.',
]

// 7절 결정 필요
export const IA_DECISIONS: { n: number; what: string; proposal: string }[] = [
  {
    n: 1,
    what: '키가 없을 때 굽기까지 갈 수 있나',
    proposal: '간다. 자동 고침 + 코드 탭 직접 고침 + 예외 사유로 위반 0 을 만들 수 있다. AI 탭은 안내만 하고 막지 않는다. 그래야 키 없는 첫 방문도 끝까지 겪는다',
  },
  {
    n: 2,
    what: '예시 작업을 첫 화면에 바로 띄우나',
    proposal: '홈 맨 위 카드로. 자동으로 열지 않는다. 처음(작업 0)에는 예시 카드가 가장 크고, 작업이 생기면 작은 줄로 내려간다',
  },
  { n: 3, what: '레인 결과가 코드가 아니면', proposal: '그 레인 판을 만들지 않고 레인 칸에 실패 한 줄 + 「다시」' },
  { n: 4, what: '기준 토큰을 작업마다 둘지 기기 하나로 둘지', proposal: 'M2 는 기기 하나. 작업마다는 M3' },
]
