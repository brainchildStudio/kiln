// 출처: ai-design-harness @ df625bef91edb5059adabf0d29ec2574118b6d94. scripts/sync-lint.mjs 로 복사한 파일이에요. 직접 고치지 말고 하네스에서 고친 뒤 다시 복사해요.
// 규칙 원천(rules.ts)을 사람과 AI 가 읽는 글로 바꾼다. DESIGN.md 의 규칙 부분과 llms.txt 가 여기서 나온다.
import { GROUP_LABEL, RULES, type FixMode, type Rule } from "./rules.ts";

const FIX_LABEL: Record<FixMode, string> = {
  auto: "자동 수정 (`pnpm ds-lint --fix`)",
  suggest: "고칠 값을 알려 줌, 적용은 사람이나 AI",
  manual: "직접 고침",
};

function ruleBlock(r: Rule, level: string): string {
  return `${level} \`${r.id}\` ${r.title}

${r.summary}

- 이유: ${r.why}
- 심각도: ${r.severity === "error" ? "오류" : "경고"} · 고치는 방식: ${FIX_LABEL[r.fix]}
- 고치는 법: ${r.how}
- 좋은 예: \`${r.good}\`
- 나쁜 예: \`${r.bad}\`
- 예외: ${r.exception}
`;
}

/** DESIGN.md 에 붙는 검사 규칙 구역 */
export function rulesSection(n = 7): string {
  const groups = [...new Set(RULES.map((r) => r.group))];
  const body = groups.map((g) => `### ${GROUP_LABEL[g]}\n\n${RULES.filter((r) => r.group === g).map((r) => ruleBlock(r, "####")).join("\n")}`).join("\n");
  return `## ${n}. 검사 규칙 (ds-lint)

아래 규칙은 \`rules/rules.ts\` 한 곳에서 나와요. 사람은 이 문서로, AI 는 \`llms.txt\` 와 스킬로, 검사기는 같은 원천으로 읽어요.
화면 코드를 쓰거나 고친 뒤에는 \`pnpm ds-lint <파일>\` 로 확인하고, 남은 위반은 안내대로 고쳐요.

${body}`;
}

/** AI 가 먼저 읽는 요약. 길지 않게, 규칙 한 줄씩과 어디를 읽을지만 적는다. */
export function llmsTxt(): string {
  const lines = RULES.map((r) => `- ${r.id}: ${r.summary.replace(/`/g, "")}`).join("\n");
  return `# AI 디자인 하네스

> 디자인 규칙을 사람이 아니라 시스템이 지키게 하는 작은 금융 UI 시스템이에요. 화면을 만들 때는 아래 규칙 안에서만 만들어요.

## 먼저 읽을 것

- [DESIGN.md](DESIGN.md): 토큰 값과 규칙 전문 (이유, 좋은 예, 나쁜 예 포함)
- [rules/rules.ts](rules/rules.ts): 규칙 원천. 규칙을 바꾸려면 여기만 고치고 \`pnpm rules:build\` 를 돌려요.
- [src/ui/index.ts](src/ui/index.ts): 화면은 \`@/ui\` 컴포넌트로만 만들어요. 필요한 게 없으면 먼저 컴포넌트를 더해요.
- [docs/korean-style.md](docs/korean-style.md): 화면 문구 규칙. 버튼은 명사형, 설명은 해요체예요.

## 규칙

${lines}

## 작업 순서

1. 규칙, 컴포넌트, 토큰을 읽어요.
2. 화면을 만들어요. 색, 크기, 간격은 토큰과 타입 단계만 써요.
3. \`pnpm ds-lint <바꾼 파일>\` 을 돌려요. 편집 직후에 훅이 같은 검사를 자동으로 해서 위반을 돌려 줘요.
4. 자동 수정이 되는 것은 \`--fix\`, 나머지는 안내대로 고치고 위반 0건이 될 때까지 반복해요.

## 예외

- 장식 그라데이션: 바로 앞 줄에 \`// ds-decor: 사유\`
- 그 밖: \`// ds-allow <규칙 번호>: 사유\`, 파일 전체는 \`/* ds-allow-file <규칙 번호> */\`
- \`fixtures/\` 는 규칙을 일부러 어긴 시연용 파일이라 훅이 건너뛰어요.
`;
}
