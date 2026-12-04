// 출처: ai-design-harness @ df625bef91edb5059adabf0d29ec2574118b6d94. scripts/sync-lint.mjs 로 복사한 파일이에요. 직접 고치지 말고 하네스에서 고친 뒤 다시 복사해요.
// token/exists: var(--이름) 의 이름이 토큰 CSS 에도, 그 파일이 가져오는 지역 정의에도 없으면 위반.
import { host } from "./host.ts";
import { P } from "./palette.ts";
import type { Finding } from "./detect.ts";
import type { LintConfig } from "./types.ts";

/** 도구가 만드는 변수. 설정의 tokenAllow 로 더 늘려요 (끝에 * 를 붙이면 앞부분 일치) */
const TOOL_VARS = ["--tw-*"];

const DEF = /(--[\w-]+)["'\]]?\s*:/g; // CSS 선언, 인라인 style 키, Tailwind [--x:1px]
const AT_PROPERTY = /@property\s+(--[\w-]+)/g;
const SET_PROP = /setProperty\(\s*["'`](--[\w-]+)/g;
export const CSS_IMPORT = /(?:@import\s+(?:url\()?|\bimport\s+(?:[\w*{}\s,]+\s+from\s+)?|\brequire\()\s*["'`](\.{1,2}\/[^"'`]+\.css)["'`]/g;

export const defsOf = (text: string) => {
  const names = new Set<string>();
  for (const m of text.matchAll(DEF)) names.add(m[1]);
  for (const m of text.matchAll(SET_PROP)) names.add(m[1]);
  for (const m of text.matchAll(AT_PROPERTY)) names.add(m[1]);
  return names;
};

const tokenCache = new WeakMap<LintConfig, Set<string>>();
function tokenNames(cfg: LintConfig): Set<string> {
  const hit = tokenCache.get(cfg);
  if (hit) return hit;
  const names = new Set<string>();
  if (cfg.tokenVars) Object.keys(cfg.tokenVars).forEach((n) => names.add(n));
  else if (cfg.tokensCss && host.readTokenNames) host.readTokenNames(cfg).forEach((n) => names.add(n));
  else {
    for (const theme of P.themes) Object.keys(P.vars[theme] ?? {}).forEach((n) => names.add(n));
  }
  tokenCache.set(cfg, names);
  return names;
}

function lev(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/** 이름이 가장 가까운 토큰. 쓴 이름으로 시작하는 토큰(--accent -> --accent-default)을 먼저 봐요 */
export function nearestTokenName(name: string, tokens: Iterable<string>): string | undefined {
  let best: string | undefined;
  let bestScore = Infinity;
  for (const t of tokens) {
    let score = lev(name, t);
    if (t.startsWith(`${name}-`)) score = Math.min(score, 0.5 + (t.length - name.length) * 0.01 - (t.endsWith("-default") ? 0.1 : 0));
    if (score < bestScore) {
      best = t;
      bestScore = score;
    }
  }
  return best;
}

const allowed = (name: string, allow: string[]) => allow.some((a) => (a.endsWith("*") ? name.startsWith(a.slice(0, -1)) : name === a));

/** 주석 안의 글자는 위치를 지키며 공백으로 가려요 */
function maskComments(text: string, css: boolean): string {
  const blank = (s: string) => s.replace(/[^\n]/g, " ");
  let out = text.replace(/\/\*[\s\S]*?\*\//g, blank);
  if (!css) out = out.replace(/(^|[\s;{}(),])\/\/[^\n]*/g, (m, p) => p + blank(m.slice(p.length)));
  return out;
}

export function tokenExistsFindings(file: string, text: string, cfg: LintConfig): Finding[] {
  if (!text.includes("var(")) return [];
  const tokens = tokenNames(cfg);
  const known = new Set<string>(tokens);
  (host.readImportedNames?.(file, text, cfg) ?? defsOf(text)).forEach((n) => known.add(n));
  const allow = [...TOOL_VARS, ...(cfg.tokenAllow ?? [])];
  const out: Finding[] = [];
  const src = maskComments(text, file.endsWith(".css"));
  for (const m of src.matchAll(/var\(\s*(--[\w-]+)/g)) {
    const name = m[1];
    // 이름 끝이 \${ 로 이어지면 값이 실행 때 정해져서 검사할 수 없어요
    if (src.startsWith("${", m.index! + m[0].length)) continue;
    if (known.has(name) || allowed(name, allow)) continue;
    const start = m.index! + m[0].length - name.length;
    const near = nearestTokenName(name, tokens);
    out.push({
      ruleId: "token/exists",
      start,
      end: start + name.length,
      message: `${name} 는 토큰 CSS 에 없는 이름이에요. 값이 비어서 색이나 크기가 사라질 수 있어요`,
      how: near ? `이름이 가장 가까운 토큰은 var(${near}) 예요. 쓰임이 맞는지 보고 바꿔요` : "토큰 CSS 에 있는 이름으로 바꿔요",
    });
  }
  return out;
}
