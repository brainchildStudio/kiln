// 출처: ai-design-harness @ df625bef91edb5059adabf0d29ec2574118b6d94. scripts/sync-lint.mjs 로 복사한 파일이에요. 직접 고치지 말고 하네스에서 고친 뒤 다시 복사해요.
// Node 없이 도는 검사 핵심. 브라우저(킬른)와 CLI, 훅, MCP 가 같은 코드를 써요. 이 그래프에는 node: 를 가져오는 파일이 없어야 해요.
// 파서는 host.ts 로 꽂아요(Node 는 lint.ts, 브라우저는 browser.ts).
import { RULE_BY_ID } from "../../rules/rules.ts";
import { scanCss } from "./css.ts";
import { EM_DASH, emDashEdit } from "./detect.ts";
import { scanHtml } from "./html.ts";
import { useProfile } from "./palette.ts";
import { tokenExistsFindings } from "./token-exists.ts";
import { profileFor } from "./profile.ts";
import { isSuppressed } from "./suppress.ts";
import { scanTs, type RawHit } from "./ts.ts";
import { designScore } from "./score.ts";
import { DEFAULT_CONFIG, type Edit, type LintConfig, type Violation } from "./types.ts";

export { DEFAULT_CONFIG, designScore };
export type { Edit, LintConfig, Violation };

// ** 는 폴더 여러 겹, * 는 한 칸. 자리표시자를 거쳐서 바꿔야 .* 의 별이 다시 치환되지 않아요.
const globToRe = (g: string) =>
  new RegExp(
    "^" +
      g
        .replace(/[.+^${}()|[\]\\]/g, "\\$&")
        .replace(/\*\*\//g, "\u0001")
        .replace(/\*\*/g, "\u0002")
        .replace(/\*/g, "[^/]*")
        .replace(/\u0001/g, "(?:.*/)?")
        .replace(/\u0002/g, ".*") +
      "$",
  );
export const matchesAny = (path: string, globs: string[]) => globs.some((g) => globToRe(g).test(path));

const lineIndex = (text: string) => {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === "\n") starts.push(i + 1);
  return (off: number) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid] <= off) lo = mid;
      else hi = mid - 1;
    }
    return { line: lo + 1, col: off - starts[lo] + 1 };
  };
};

/** 소스 문자열 하나를 검사한다. file 은 확장자와 보고용 이름으로만 쓴다. */
export function lintSource(file: string, text: string, cfg: LintConfig = DEFAULT_CONFIG): Violation[] {
  useProfile(profileFor(cfg));
  const ext = /\.[^./\\]*$/.exec(file)?.[0] ?? "";
  const raw: RawHit[] = [];
  // JSX 가 없는 JS, TS 의 색 문자열은 캔버스, 지도 라이브러리처럼 var() 를 못 읽는 곳일 수 있어 자동 수정하지 않는다
  const plainJs = /^\.(js|mjs|ts)$/.test(ext);
  let sup;
  if (/^\.(ts|tsx|js|jsx|mjs)$/.test(ext)) {
    const r = scanTs(file, text, cfg);
    raw.push(...r.hits);
    sup = r.sup;
  } else if (ext === ".css") {
    const r = scanCss(file, text, cfg);
    raw.push(...r.hits);
    sup = r.sup;
  } else if (ext === ".html") {
    const r = scanHtml(file, text, cfg);
    raw.push(...r.hits);
    sup = r.sup;
  } else sup = scanCommentsOnly(text);

  if (/^\.(ts|tsx|js|jsx|mjs|css)$/.test(ext)) raw.push(...tokenExistsFindings(file, text, cfg));

  // 긴 줄표는 어떤 파일이든 글자 그대로 찾는다
  for (let i = text.indexOf(EM_DASH); i >= 0; i = text.indexOf(EM_DASH, i + 1)) {
    const e = emDashEdit(text, i);
    raw.push({ ruleId: "copy/no-emdash", start: i, end: i + 1, message: "긴 줄표(U+2014)를 썼어요", how: "쉼표, 하이픈, 괄호로 바꿔요", replacement: e.text });
    (raw[raw.length - 1] as RawHit & { editStart?: number; editEnd?: number }).editStart = e.start;
    (raw[raw.length - 1] as RawHit & { editStart?: number; editEnd?: number }).editEnd = e.end;
  }

  const at = lineIndex(text);
  const out: Violation[] = [];
  const seen = new Set<string>();
  for (const h of raw) {
    const rule = RULE_BY_ID[h.ruleId];
    const mode = cfg.rules?.[h.ruleId];
    if (mode === "off") continue;
    const scope = cfg.ruleScopes?.[h.ruleId];
    if (scope && !matchesAny(file, scope)) continue;
    const { line, col } = at(h.start);
    const suppressed = isSuppressed(sup, h.ruleId, line);
    if (suppressed && !cfg.reportSuppressed) continue;
    const key = `${h.ruleId}:${h.start}:${h.end}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const ex = h as RawHit & { editStart?: number; editEnd?: number };
    out.push({
      file,
      line,
      col,
      ruleId: h.ruleId,
      severity: mode ?? rule.severity,
      message: h.message,
      how: h.how,
      fix: !suppressed && !(plainJs && h.ruleId === "color/token-only") && h.replacement !== undefined && rule.fix !== "manual" && rule.fix !== "suggest" ? { start: ex.editStart ?? h.start, end: ex.editEnd ?? h.end, text: h.replacement } : undefined,
      snippet: text.slice(h.start, Math.min(h.end, h.start + 60)).replace(/\s+/g, " "),
      ...(suppressed ? { suppressed: true } : {}),
    });
  }
  return out.sort((a, b) => a.line - b.line || a.col - b.col || a.ruleId.localeCompare(b.ruleId));
}

function scanCommentsOnly(text: string) {
  const sup = { file: new Set<string>(), lines: new Map<number, Set<string>>() };
  const m = text.match(/ds-allow-file\s+([\w/,-]+)/);
  if (m) m[1].split(",").forEach((x) => sup.file.add(x));
  return sup;
}

/** 겹치지 않는 수정만 모아 뒤에서부터 적용한다 */
export function applyFixes(text: string, violations: Violation[]): { text: string; applied: Violation[] } {
  const fixes = violations.filter((v) => v.fix).sort((a, b) => a.fix!.start - b.fix!.start || a.fix!.end - b.fix!.end);
  const applied: Violation[] = [];
  let lastEnd = -1;
  const chosen: Violation[] = [];
  for (const v of fixes) {
    if (v.fix!.start < lastEnd) continue;
    chosen.push(v);
    lastEnd = v.fix!.end;
  }
  let out = text;
  for (const v of [...chosen].reverse()) {
    out = out.slice(0, v.fix!.start) + v.fix!.text + out.slice(v.fix!.end);
    applied.push(v);
  }
  return { text: out, applied: applied.reverse() };
}

/** 수정이 더 이상 줄지 않을 때까지 반복해서 적용 (수정이 새 위반을 드러내는 경우 대비, 최대 4번) */
export function fixSource(file: string, text: string, cfg: LintConfig = DEFAULT_CONFIG): { text: string; applied: Violation[]; remaining: Violation[] } {
  let cur = text;
  const applied: Violation[] = [];
  for (let i = 0; i < 4; i++) {
    const vs = lintSource(file, cur, cfg);
    const r = applyFixes(cur, vs);
    if (r.applied.length === 0) break;
    cur = r.text;
    applied.push(...r.applied);
  }
  return { text: cur, applied, remaining: lintSource(file, cur, cfg) };
}

export function summarize(all: Violation[]) {
  const violations = all.filter((v) => !v.suppressed);
  const byRule: Record<string, number> = {};
  for (const v of violations) byRule[v.ruleId] = (byRule[v.ruleId] ?? 0) + 1;
  const suppressedByRule: Record<string, number> = {};
  for (const v of all) if (v.suppressed) suppressedByRule[v.ruleId] = (suppressedByRule[v.ruleId] ?? 0) + 1;
  return {
    violations: violations.length,
    errors: violations.filter((v) => v.severity === "error").length,
    warnings: violations.filter((v) => v.severity === "warn").length,
    fixable: violations.filter((v) => v.fix).length,
    byRule,
    suppressed: all.length - violations.length,
    suppressedByRule,
  };
}
