// 출처: ai-design-harness @ df625bef91edb5059adabf0d29ec2574118b6d94. scripts/sync-lint.mjs 로 복사한 파일이에요. 직접 고치지 말고 하네스에서 고친 뒤 다시 복사해요.
// 지금 다이얼에서 세 가지 산출물을 만든다: tokens.css, DTCG tokens.json, DESIGN.md.
import { rulesSection } from "../../rules/render.ts";
import { ACCENT_STEPS, NEUTRAL_STEPS, PAIRING_META, SPACE_SCALE, TYPE_STEPS, activePreset, buildTokens, dialsToQuery, type Dials, type Tokens } from "./engine.ts";

export type ExportKind = "css" | "json" | "md";
export const EXPORTS: { kind: ExportKind; file: string; label: string; note: string }[] = [
  { kind: "css", file: "tokens.css", label: "CSS 변수", note: "그대로 붙이면 화면 전체가 같은 색과 모서리를 써요" },
  { kind: "json", file: "tokens.json", label: "디자인 토큰 JSON", note: "W3C 디자인 토큰 형식이라 Figma, Style Dictionary에서 읽어요" },
  { kind: "md", file: "DESIGN.md", label: "AI 규칙 문서", note: "AI가 새 화면을 만들 때 지킬 토큰 규칙을 적은 문서예요" },
];

const both = (d: Dials): { light: Tokens; dark: Tokens } => ({ light: buildTokens({ ...d, theme: "light" }), dark: buildTokens({ ...d, theme: "dark" }) });

// 밝기에 따라 값이 달라지는 시맨틱 변수만 다크 블록에 다시 쓴다
const MODE_PREFIX = ["--surface-", "--text-default", "--text-muted", "--text-subtle", "--text-inverse", "--line-", "--accent-default", "--accent-on", "--accent-text", "--accent-soft", "--trend-", "--status-", "--series-", "--widget-ring"];
const isModeVar = (k: string) => MODE_PREFIX.some((p) => k.startsWith(p));

const GROUPS: { title: string; test: (k: string) => boolean }[] = [
  { title: "원시 토큰: 색 램프, 간격, 모서리, 글자, 모션", test: (k) => /^--(accent|neutral)-\d+$/.test(k) || /^--(space|radius|text-(xs|sm|base|lg|xl|2xl|3xl)|number|font|heading|duration|ease|touch|num)-?/.test(k) },
  { title: "시맨틱 토큰: 역할 이름. 밝기에 따라 값이 바뀌어요", test: (k) => isModeVar(k) || k === "--focus-ring" || k.startsWith("--selection-") },
];

export function toCss(d: Dials): string {
  const { light, dark } = both(d);
  const keys = Object.keys(light.vars);
  const used = new Set<string>();
  const block = (title: string, ks: string[], vars: Record<string, string>) => {
    if (!ks.length) return "";
    return `  /* ${title} */\n${ks.map((k) => `  ${k}: ${vars[k]};`).join("\n")}\n`;
  };
  const sections: string[] = [];
  for (const g of GROUPS) {
    const ks = keys.filter((k) => !used.has(k) && g.test(k));
    ks.forEach((k) => used.add(k));
    sections.push(block(g.title, ks, light.vars));
  }
  const rest = keys.filter((k) => !used.has(k) && !k.startsWith("--antd-"));
  sections.push(block("컴포넌트 토큰: 시맨틱 토큰을 가리켜요", rest, light.vars));
  const darkKeys = keys.filter((k) => isModeVar(k) && dark.vars[k] !== light.vars[k]);
  const preset = activePreset(d);
  const head = `/* AI 디자인 하네스 토큰${preset ? `: ${preset.name} 프리셋` : ""}\n * 다시 만들려면 ?${dialsToQuery(d) || "preset=personal"} */\n`;
  return `${head}:root {\n${sections.filter(Boolean).join("\n")}}\n\n:root[data-theme="dark"],\n:root.dark {\n${darkKeys.map((k) => `  ${k}: ${dark.vars[k]};`).join("\n")}\n}\n`;
}

type DtcgColor = { $type: "color"; $value: string; $description?: string; $extensions?: { mode: { light: string; dark: string } } };
const color = (v: string, extra?: Partial<DtcgColor>): DtcgColor => ({ $type: "color", $value: v, ...extra });

export function toJson(d: Dials): string {
  const { light, dark } = both(d);
  const ref = (hex: string, t: Tokens) => {
    const a = t.accent.indexOf(hex);
    if (a >= 0) return `{color.accent.${ACCENT_STEPS[a]}}`;
    const n = t.neutral.indexOf(hex);
    if (n >= 0) return `{color.neutral.${NEUTRAL_STEPS[n]}}`;
    return hex;
  };
  const mode = (key: string, desc?: string): DtcgColor => {
    const l = light.vars[key];
    const dk = dark.vars[key];
    const lv = ref(l, light);
    const dv = ref(dk, dark);
    return color(lv, { ...(desc ? { $description: desc } : {}), $extensions: { mode: { light: lv, dark: dv } } });
  };
  const ramp = (steps: readonly number[], arr: string[]) => Object.fromEntries(steps.map((s, i) => [String(s), color(arr[i])]));
  const dim = (v: string) => ({ $type: "dimension", $value: v });
  const num = (v: string) => ({ $type: "number", $value: Number(v) });
  const lv = light.vars;
  const out = {
    $description: "AI 디자인 하네스 토큰. 다이얼에서 만든 값이에요.",
    $extensions: { dials: d, query: dialsToQuery(d) },
    color: { accent: ramp(ACCENT_STEPS, light.accent), neutral: ramp(NEUTRAL_STEPS, light.neutral) },
    semantic: {
      surface: Object.fromEntries(["canvas", "raised", "sunken", "inverse"].map((k) => [k, mode(`--surface-${k}`)])),
      text: Object.fromEntries(["default", "muted", "subtle", "inverse"].map((k) => [k, mode(`--text-${k}`)])),
      line: Object.fromEntries(["default", "strong"].map((k) => [k, mode(`--line-${k}`)])),
      accent: Object.fromEntries(["default", "on", "text", "soft"].map((k) => [k, mode(`--accent-${k}`)])),
      trend: {
        up: mode("--trend-up", d.trend === "kr" ? "상승. 한국식은 빨강" : "상승. 글로벌은 초록"),
        down: mode("--trend-down", d.trend === "kr" ? "하락. 한국식은 파랑" : "하락. 글로벌은 빨강"),
        "up-text": mode("--trend-up-text"),
        "down-text": mode("--trend-down-text"),
      },
      status: Object.fromEntries(["positive", "negative", "warning"].map((k) => [k, mode(`--status-${k}`)])),
      series: Object.fromEntries([1, 2, 3, 4, 5, 6].map((i) => [String(i), mode(`--series-${i}`)])),
    },
    space: Object.fromEntries(SPACE_SCALE.map((_, i) => [String(i + 1), dim(lv[`--space-${i + 1}`])])),
    radius: Object.fromEntries(["1", "2", "3", "4"].map((k) => [k, dim(lv[`--radius-${k}`])])),
    type: {
      family: { $type: "fontFamily", $value: PAIRING_META[d.pairing].stack.split(",").map((s) => s.trim().replace(/'/g, "")) },
      size: Object.fromEntries(TYPE_STEPS.map((s) => [s.name, dim(lv[`--text-${s.name}`])])),
      number: Object.fromEntries(["sm", "md", "lg"].map((k) => [k, dim(lv[`--number-${k}`])])),
    },
    motion: { duration: Object.fromEntries(["1", "2", "3"].map((k) => [k, { $type: "duration", $value: lv[`--duration-${k}`] }])), ease: { $type: "cubicBezier", $value: lv["--ease-default"] } },
    size: { "touch-min": dim(lv["--touch-min"]), "button-height": dim(lv["--button-height"]), "field-height": dim(lv["--field-height"]) },
    scale: num(lv["--num-scale"]),
  };
  return JSON.stringify(out, null, 2) + "\n";
}

export function toDesignMd(d: Dials): string {
  const { light, dark } = both(d);
  const l = light.semantic;
  const k = dark.semantic;
  const preset = activePreset(d);
  const pair = PAIRING_META[d.pairing];
  const kr = d.trend === "kr";
  const fixes = light.fixes.length + dark.fixes.length;
  return `# DESIGN.md

AI 디자인 하네스에서 내보낸 디자인 규칙이에요.
화면을 새로 만드는 AI는 이 문서의 토큰만 써요. 색, 모서리, 간격을 직접 정하지 않아요.

- 프리셋: ${preset ? preset.name : "직접 조정"}
- 다시 만드는 주소: \`?${dialsToQuery(d) || "preset=personal"}\`
- 대비 자동 보정: ${fixes}건 (밝은 모드 ${light.fixes.length}, 어두운 모드 ${dark.fixes.length})

## 1. 토큰 사용 규칙

1. 색은 \`var(--surface-*)\`, \`var(--text-*)\`, \`var(--accent-*)\`, \`var(--trend-*)\`, \`var(--series-*)\` 만 써요. 색 값(hex)을 코드에 쓰지 않아요.
2. 컴포넌트는 \`--button-*\`, \`--card-*\`, \`--field-*\`, \`--row-*\`, \`--cta-*\`, \`--tab-*\`, \`--badge-*\` 컴포넌트 토큰을 읽어요. 새 컴포넌트도 먼저 이 층에 토큰을 만들어요.
3. 모서리는 \`--radius-1\` ~ \`--radius-4\`, 간격은 \`--space-1\` ~ \`--space-10\` 에서 골라요. 중간 값을 만들지 않아요.
4. 글자는 \`--text-xs\` ~ \`--text-3xl\`, 큰 숫자는 \`--number-sm\`, \`--number-md\`, \`--number-lg\` 를 써요. 숫자 크기는 \`--num-scale\`(${lv(light, "--num-scale")})을 따라 함께 변해요.
5. 모션 시간은 \`--duration-1\` ~ \`--duration-3\`, 곡선은 \`--ease-default\` 를 써요. 모션이 \`off\` 면 모두 0이에요.

## 2. 색

| 역할 | 토큰 | 밝은 모드 | 어두운 모드 |
|---|---|---|---|
| 바탕 | \`--surface-canvas\` | ${l.surface.canvas} | ${k.surface.canvas} |
| 카드 | \`--surface-raised\` | ${l.surface.raised} | ${k.surface.raised} |
| 글자 | \`--text-default\` | ${l.text.default} | ${k.text.default} |
| 보조 글자 | \`--text-muted\` | ${l.text.muted} | ${k.text.muted} |
| 브랜드 | \`--accent-default\` | ${l.accent.default} | ${k.accent.default} |
| 브랜드 위 글자 | \`--accent-on\` | ${l.accent.on} | ${k.accent.on} |
| 상승 | \`--trend-up\` | ${l.trend.up} | ${k.trend.up} |
| 하락 | \`--trend-down\` | ${l.trend.down} | ${k.trend.down} |

- 글자에 쓰는 색은 모두 바탕 위에서 4.5:1 이상이에요. 부족하면 엔진이 밝기만 밀어서 고쳐요.
- 상승·하락 글자는 \`--trend-up-text\`, \`--trend-down-text\` 를, 칸 채움은 \`--trend-up-soft\`, \`--trend-down-soft\` 를 써요.
- 차트와 구분 색은 \`--series-1\` ~ \`--series-6\` 이고, 글자로 쓸 때는 \`--series-N-text\` 를 써요.

## 3. 금융 화면 규칙

- 등락색은 ${kr ? "한국식이에요. 상승은 빨강, 하락은 파랑" : "글로벌 방식이에요. 상승은 초록, 하락은 빨강"}.
- 등락은 색만으로 알리지 않아요. 부호(+, -)와 화살표를 함께 써요.
- 금액과 퍼센트는 항상 탭 숫자(\`tabular-nums\`)로 쓰고 오른쪽에 맞춰요.
- 금액은 \`1,234,500원\` 처럼 천 단위 쉼표를 붙여요. 좁은 칸에서만 \`123만\`, \`1.2억\` 으로 줄여요.
- 누를 수 있는 것은 높이 ${lv(light, "--touch-min")} 이상이에요. 한 화면의 강조 버튼은 하나예요.
- 회색 바탕 위에 글자를 얹지 않아요. 글자 카드는 \`--surface-raised\` 위에 둬요.

## 4. 글자

- 글꼴: ${pair.label}. 고딕만 써요.
- 글꼴 목록: \`${pair.stack}\`
- 제목 굵기 ${pair.weight}, 자간 ${pair.tracking}

## 5. 모양과 밀도

- 모서리: 버튼과 입력창 ${lv(light, "--radius-2")}, 카드와 위젯 ${lv(light, "--radius-4")}
- 밀도: ${d.density === "compact" ? "촘촘" : d.density === "airy" ? "여유" : "기본"}. 버튼 높이 ${lv(light, "--button-height")}, 입력창 높이 ${lv(light, "--field-height")}
- 모션: ${d.motion === "off" ? "없음" : d.motion === "calm" ? "차분" : "생동"}

## 6. 문구

- 버튼, 탭, 라벨은 명사형으로 써요. 예: \`송금\`, \`내보내기\`
- 설명 문장은 해요체로 써요. 예: \`링크를 복사했어요\`
- 가짜 숫자와 가짜 이름만 쓰고, 얼굴 사진은 쓰지 않아요.

${rulesSection()}`;
}

const lv = (t: Tokens, key: string) => t.vars[key];

export function exportText(kind: ExportKind, d: Dials): string {
  return kind === "css" ? toCss(d) : kind === "json" ? toJson(d) : toDesignMd(d);
}
