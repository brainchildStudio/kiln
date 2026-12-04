// 출처: ai-design-harness @ df625bef91edb5059adabf0d29ec2574118b6d94. scripts/sync-lint.mjs 로 복사한 파일이에요. 직접 고치지 말고 하네스에서 고친 뒤 다시 복사해요.
// 디자인 규칙 정본. 사람이 읽는 문서(DESIGN.md), AI 가 읽는 llms.txt, 검사기(ds-lint)가 모두 이 파일 하나에서 나온다.
// 규칙을 고치려면 여기만 고치고 `pnpm rules:build` 를 돌린다. 검사 로직은 tools/ds-lint/ 에 있다.

export type Severity = "error" | "warn";
/** auto: --fix 가 안전하게 고침. suggest: 고칠 값을 알려 주지만 사람이나 AI 가 정함. manual: 판단이 필요해요. */
export type FixMode = "auto" | "suggest" | "manual";
export type RuleGroup = "color" | "type" | "space" | "touch" | "number" | "copy" | "a11y" | "icon";

export interface Rule {
  id: string;
  group: RuleGroup;
  title: string;
  /** 규칙 한 줄 (해요체) */
  summary: string;
  /** 왜 지키는지 */
  why: string;
  severity: Severity;
  fix: FixMode;
  /** --fix 가 하는 일, 또는 직접 고치는 방법 */
  how: string;
  good: string;
  bad: string;
  /** 규칙을 잠깐 꺼야 할 때 쓰는 표시 */
  exception: string;
}

export const GROUP_LABEL: Record<RuleGroup, string> = {
  color: "색",
  type: "글자",
  space: "간격",
  touch: "터치",
  number: "숫자",
  copy: "문구",
  a11y: "접근성",
  icon: "아이콘",
};

export const RULES: Rule[] = [
  {
    id: "color/token-only",
    group: "color",
    title: "토큰 밖 색 금지",
    summary: "색은 `var(--surface-*)`, `var(--text-*)`, `var(--accent-*)` 같은 토큰으로만 써요. hex, rgb, hsl, oklch 값을 코드에 직접 적지 않아요.",
    why: "색 값이 코드에 박히면 다크 모드, 두 번째 테마, 대비 보정이 그 자리에서 끊겨요. 토큰을 거치면 다이얼 하나로 전체가 같이 바뀌어요.",
    severity: "error",
    fix: "auto",
    how: "가장 가까운 토큰으로 바꿔요. 쓰임(글자, 바탕, 선)에 맞는 토큰만 후보로 삼고, 너무 멀면 고치지 않고 알려만 줘요.",
    good: `<span style={{ color: "var(--text-muted)" }}>`,
    bad: `<span style={{ color: "#8a8a8a" }}>`,
    exception: "장식 그라데이션(카드 일러스트, 동전 반짝임)은 바로 앞 줄에 `// ds-decor: 사유` 를 적으면 통과해요. 그 밖의 예외는 `// ds-allow color/token-only: 사유`.",
  },
  {
    id: "token/exists",
    group: "color",
    title: "없는 토큰 이름 금지",
    summary: "`var(--이름)` 의 이름은 토큰 CSS 에 있는 것만 써요. 폴백을 붙인 `var(--x, #fff)` 도 같아요. 같은 파일이나 그 파일이 가져오는 CSS 에서 직접 정의한 지역 변수는 괜찮아요.",
    why: "없는 변수는 오류 없이 빈 값이 돼요. 시연에서 `var(--accent)` 를 쓴 송금 버튼이 바탕과 같은 색이 되어 화면에서 사라졌어요. 눈으로는 오타인지 알 수 없어서 검사기가 이름을 대조해요.",
    severity: "error",
    fix: "suggest",
    how: "이름이 가장 가까운 토큰을 알려 줘요. 쓰임(글자, 바탕, 선)이 맞는지는 사람이나 AI 가 정해서 자동 수정은 하지 않아요.",
    good: `background: var(--accent-default)  /  style={{ "--row": "48px" }} 를 정의한 파일에서 var(--row)`,
    bad: `background: var(--accent)  /  color: var(--muted, #888)`,
    exception: "`// ds-allow token/exists: 사유`. Tailwind 의 `--tw-*` 같은 도구 변수는 대상이 아니고, 더 있으면 설정의 `tokenAllow` 에 적어요.",
  },
  {
    id: "type/scale",
    group: "type",
    title: "글자 크기는 타입 단계만",
    summary: "글자 크기는 타입 단계(12, 14, 16, 18, 22, 28, 36)와 큰 숫자 단계(24, 30, 34)만 써요. 9px 미만은 어떤 경우에도 쓰지 않아요.",
    why: "크기가 제각각이면 위계가 흐려져요. 9px 미만은 읽을 수 없어서 규칙 위반 중에서도 가장 무거워요.",
    severity: "error",
    fix: "auto",
    how: "가장 가까운 단계로 바꿔요. 같은 거리면 큰 쪽을 골라요. `var(--text-*)` 로 적은 값은 그대로 둬요.",
    good: `className="text-[14px]"  /  font-size: var(--text-sm)`,
    bad: `className="text-[13px]"  /  font-size: 10px`,
    exception: "`// ds-allow type/scale: 사유`",
  },
  {
    id: "space/scale",
    group: "space",
    title: "간격은 4의 배수 단계만",
    summary: "padding, margin, gap 은 4의 배수(4, 8, 12, 16, 24, 32, 48...)만 써요. 6px, 10px, 2.5 단계 같은 반 칸은 쓰지 않아요.",
    why: "4px 격자에서 벗어난 간격은 눈으로는 안 보이지만 화면이 쌓일수록 줄이 어긋나요. 밀도 다이얼도 4의 배수 단계를 기준으로 계산해요.",
    severity: "warn",
    fix: "auto",
    how: "가장 가까운 4의 배수로 반올림해요. 같은 거리면 큰 쪽을 골라요.",
    good: `className="gap-2 p-4"  /  padding: 0 var(--space-4)`,
    bad: `className="gap-[7px] p-2.5"  /  padding: 0 10px`,
    exception: "`// ds-allow space/scale: 사유`. 선 두께, 1px 보정, 글자 줄 간격은 대상이 아니에요.",
  },
  {
    id: "touch/min-44",
    group: "touch",
    title: "누르는 요소는 44px 이상",
    summary: "버튼, 탭, 누르는 행은 높이가 44px 이상이어야 해요. 눈에 보이는 크기가 작을 때는 `hit-44` 로 누르는 영역만 넓혀요.",
    why: "손가락 끝은 약 44px 예요. 작은 버튼은 잘못 눌리고, 금융 화면에서는 잘못 누른 한 번이 송금 실수로 이어져요.",
    severity: "error",
    fix: "suggest",
    how: "높이를 `min-h-11`(44px)로 올리거나, 보이는 크기를 두고 누르는 영역만 `hit-44` 클래스로 넓혀요. 안쪽 간격을 바꾸는 일이라 자동 수정은 하지 않아요.",
    good: `<button className="min-h-11 px-4">  /  <Segmented className="hit-44" />`,
    bad: `<button className="h-8 px-3">  /  .chip { height: 32px; cursor: pointer }`,
    exception: "`// ds-allow touch/min-44: 사유`. 줄 안에 이어진 링크 글자는 대상이 아니에요.",
  },
  {
    id: "contrast/aa",
    group: "color",
    title: "글자 대비 4.5:1",
    summary: "글자색과 바탕색의 대비는 4.5:1 이상이어야 해요. 토큰 엔진의 대비 계산(WCAG)을 그대로 써요.",
    why: "연한 회색 글자는 밝은 화면 밖에서 읽히지 않아요. 토큰 쪽은 엔진이 알아서 보정하지만 코드에 직접 쓴 색은 아무도 보정해 주지 않아요.",
    severity: "error",
    fix: "suggest",
    how: "엔진의 `nudgeForContrast` 로 밝기만 밀어 기준을 넘기는 첫 값을 찾아 알려 줘요. 색 선택은 디자인 판단이라 자동 수정은 하지 않아요.",
    good: `color: var(--text-muted); background: var(--surface-raised)`,
    bad: `color: #b0b8c1; background: #ffffff  /* 2.0:1 */`,
    exception: "`// ds-allow contrast/aa: 사유`. 장식용 글자(꺼진 상태 표시)는 사유를 적고 통과시켜요.",
  },
  {
    id: "number/tabular",
    group: "number",
    title: "바뀌는 숫자는 고정폭",
    summary: "금액, 퍼센트, 개수처럼 값이 바뀌는 숫자는 `tabular-nums`(고정폭 숫자)로 써요.",
    why: "폭이 제각각인 숫자는 값이 바뀔 때마다 글자가 좌우로 흔들려요. 세로로 쌓인 금액은 자릿수가 줄 맞춰 보여야 비교돼요.",
    severity: "warn",
    fix: "auto",
    how: "요소에 `tabular` 클래스(`font-variant-numeric: tabular-nums`)를 더해요. 부모가 이미 고정폭이면 통과예요.",
    good: `<span className="tabular">{krw(balance)}</span>`,
    bad: `<span>{krw(balance)}</span>`,
    exception: "`// ds-allow number/tabular: 사유`. 고정된 안내 숫자(번호 목록)는 대상이 아니에요.",
  },
  {
    id: "copy/button-noun",
    group: "copy",
    title: "버튼 문구는 명사형",
    summary: "버튼 문구는 동작을 명사로 써요. 「확인하기」가 아니라 「확인」, 「송금하기」가 아니라 「송금」이에요.",
    why: "버튼은 짧을수록 빨리 읽혀요. 「~하기」는 같은 뜻인데 두 글자가 더 들고, 화면마다 「~하기」와 「~」가 섞이면 말투가 들쭉날쭉해져요.",
    severity: "warn",
    fix: "auto",
    how: "사전에 있는 문구를 명사형으로 바꿔요. 사전에 없는 「~하기」는 알려만 주고 고치지 않아요.",
    good: `<Button>확인</Button>  <Button>송금</Button>`,
    bad: `<Button>확인하기</Button>  <Button>송금하기</Button>`,
    exception: "`// ds-allow copy/button-noun: 사유`. 서비스 고유 이름이 「~하기」인 경우에만 써요.",
  },
  {
    id: "copy/haeyo",
    group: "copy",
    title: "설명 문장은 해요체",
    summary: "안내와 설명 문장은 해요체로 써요. 「~합니다」「~한다」가 아니라 「~해요」예요. 한 화면에서 말투를 섞지 않아요.",
    why: "금융 앱은 딱딱해지기 쉬워요. 같은 정보도 해요체로 쓰면 가깝게 읽히고, 한 말투로 맞추면 화면이 한 사람이 쓴 것처럼 보여요.",
    severity: "warn",
    fix: "manual",
    how: "문장 끝만 바꾸는 일이 아니라 문장을 다시 읽어야 해서 자동 수정은 하지 않아요. 고칠 후보 끝맺음을 알려 줘요.",
    good: `수수료는 1,000원이 들어요`,
    bad: `수수료는 1,000원이 발생합니다`,
    exception: "`// ds-allow copy/haeyo: 사유`. 법적 고지 원문은 그대로 둬요.",
  },
  {
    id: "copy/hapsyo",
    group: "copy",
    title: "설명 문장은 합쇼체 (합쇼체 앱 전용)",
    summary: "합쇼체로 쓰는 앱은 안내와 설명 문장을 「~합니다」「~입니다」로 끝내요. 「~해요」「~예요」를 섞지 않아요. 버튼과 라벨은 명사형 그대로예요.",
    why: "앱마다 말투가 달라요. 합쇼체로 정한 앱은 한 문장만 해요체여도 화면이 두 사람이 쓴 것처럼 보여요. `copyTone: \"hapsyo\"` 로 켜고, 이때 `copy/haeyo` 는 꺼져요.",
    severity: "warn",
    fix: "manual",
    how: "문장 끝만 바꾸는 일이 아니라 문장을 다시 읽어야 해서 자동 수정은 하지 않아요. 고칠 후보 끝맺음을 알려 줘요.",
    good: `수수료는 1,000원이 듭니다`,
    bad: `수수료는 1,000원이 들어요`,
    exception: "`// ds-allow copy/hapsyo: 사유`. 사용자가 쓴 글이나 인용문은 그대로 둬요.",
  },
  {
    id: "copy/no-emdash",
    group: "copy",
    title: "긴 줄표 금지",
    summary: "긴 줄표(U+2014)를 화면 문구, 코드, 주석, 커밋 어디에도 쓰지 않아요. 쉼표, 하이픈, 괄호로 바꿔요.",
    why: "긴 줄표는 문장을 기계가 쓴 것처럼 보이게 해요. 쓰지 않는 쪽으로 한 번 정하면 더 이상 고민할 일이 없어요.",
    severity: "warn",
    fix: "auto",
    how: "앞뒤 띄어쓰기를 포함한 긴 줄표를 쉼표와 공백(`, `)으로 바꿔요.",
    good: `수수료가 없어요, 바로 도착해요`,
    bad: "수수료가 없어요 (U+2014) 바로 도착해요, 처럼 두 문장 사이에 긴 줄표를 넣은 문장",
    exception: "없어요. 인용한 영문 원문도 줄표를 바꿔 적어요.",
  },
  {
    id: "a11y/label",
    group: "a11y",
    title: "아이콘 버튼과 입력창에는 이름",
    summary: "아이콘만 있는 버튼과 입력창에는 `aria-label` 을 달아요. 화면에 글자가 없어도 읽어 주는 이름이 있어야 해요. placeholder 는 이름이 아니에요.",
    why: "스크린 리더는 아이콘을 읽지 못해요. 이름이 없으면 「버튼」이라고만 나와서 무엇을 누르는지 알 수 없어요.",
    severity: "error",
    fix: "suggest",
    how: "버튼이 하는 일을 명사로 `aria-label` 에 적어요. 이름은 동작을 알아야 정할 수 있어서 자동 수정은 하지 않아요.",
    good: `<button aria-label="링크 복사"><Link20Regular /></button>`,
    bad: `<button><Link20Regular /></button>`,
    exception: "`// ds-allow a11y/label: 사유`. 장식용 아이콘은 `aria-hidden` 을 쓰세요.",
  },
];

export const RULE_BY_ID: Record<string, Rule> = Object.fromEntries(RULES.map((r) => [r.id, r]));
export const RULE_IDS = RULES.map((r) => r.id);

// ---------- 검사기가 쓰는 사전 ----------

/** 버튼 문구 사전: 「~하기」 -> 명사. 여기 없는 「~하기」는 알려만 준다. */
export const BUTTON_NOUN: Record<string, string> = {
  확인하기: "확인",
  송금하기: "송금",
  저장하기: "저장",
  취소하기: "취소",
  삭제하기: "삭제",
  신청하기: "신청",
  등록하기: "등록",
  인증하기: "인증",
  조회하기: "조회",
  변경하기: "변경",
  선택하기: "선택",
  계속하기: "계속",
  이체하기: "이체",
  충전하기: "충전",
  결제하기: "결제",
  입금하기: "입금",
  출금하기: "출금",
  해지하기: "해지",
  가입하기: "가입",
  다음으로: "다음",
  완료하기: "완료",
  동의하기: "동의",
  전송하기: "전송",
  공유하기: "공유",
  복사하기: "복사",
};

/** 해요체로 바꿀 때 알려 줄 끝맺음 후보 */
export const HAEYO_HINT: [RegExp, string][] = [
  [/(합니다|됩니다|입니다|습니다)[.!]?$/, "~해요, ~예요 로 끝내요"],
  [/(한다|된다|있다|없다|이다)[.!]?$/, "~해요, ~예요 로 끝내요"],
];

/** 합쇼체로 바꿀 때 알려 줄 끝맺음 후보 */
export const HAPSYO_HINT: [RegExp, string][] = [[/(어요|아요|해요|에요|예요|세요|네요|죠)[.!?]?$/, "~합니다, ~입니다 로 끝내요"]];
