// 출처: ai-design-harness @ df625bef91edb5059adabf0d29ec2574118b6d94. scripts/sync-lint.mjs 로 복사한 파일이에요. 직접 고치지 말고 하네스에서 고친 뒤 다시 복사해요.
// CSS 정적 검사. postcss 로 선언을 훑는다.
import postcss from "postcss";
import type { Declaration, Rule as CssRule } from "postcss";
import { P, worstContrast, suggestOnBg } from "./palette.ts";
import { classFindings as _unused, closeParen, colorFinding, colorLiterals, emDashEdit, haeyoFindings as _h, sizeFinding, spaceFindingsInValue, SPACE_PROP, type Finding } from "./detect.ts";
import { addComment, newSuppressions, type Suppressions } from "./suppress.ts";
import { roleOfCssProp, type RawHit } from "./ts.ts";
import type { LintConfig } from "./types.ts";

void _unused;
void _h;
void emDashEdit;

// ---- 아주 작은 길이 계산기: px, var(), max(), min(), calc(a + b) ----
function splitTop(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of s) {
    if (ch === "(") depth++;
    if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

export function evalLength(value: string, locals: Record<string, string>, depth = 0): number | null {
  const s = value.trim();
  if (depth > 8) return null;
  let m = s.match(/^(-?\d*\.?\d+)(px|rem)$/);
  if (m) return parseFloat(m[1]) * (m[2] === "rem" ? 16 : 1);
  if (s === "0") return 0;
  m = s.match(/^var\((--[\w-]+)(?:\s*,\s*(.*))?\)$/s);
  if (m) {
    const raw = locals[m[1]] ?? P.vars[P.themes[0]]?.[m[1]] ?? m[2];
    return raw === undefined ? null : evalLength(raw, locals, depth + 1);
  }
  m = s.match(/^(max|min)\((.*)\)$/s);
  if (m) {
    const parts = splitTop(m[2]).map((p) => evalLength(p, locals, depth + 1));
    if (parts.some((p) => p === null)) return null;
    return m[1] === "max" ? Math.max(...(parts as number[])) : Math.min(...(parts as number[]));
  }
  m = s.match(/^calc\((.*)\)$/s);
  if (m) {
    const t = m[1].match(/^(.+?)\s+([+-])\s+(.+)$/s);
    if (!t) return null;
    const a = evalLength(t[1], locals, depth + 1);
    const b = evalLength(t[3], locals, depth + 1);
    return a === null || b === null ? null : t[2] === "+" ? a + b : a - b;
  }
  return null;
}

const PRESS_SELECTOR = /(^|[\s>+~,])(button|a|summary)([\s.:#[,]|$)|\[role=["']?(button|tab|switch|checkbox|radio|menuitem|option)|\[type=["']?(checkbox|radio|button|submit)/;

export function scanCss(file: string, text: string, cfg: LintConfig): { hits: RawHit[]; sup: Suppressions } {
  const hits: RawHit[] = [];
  const sup = newSuppressions();
  const lineStarts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === "\n") lineStarts.push(i + 1);
  void lineStarts;
  let root: postcss.Root;
  try {
    root = postcss.parse(text, { from: file });
  } catch {
    return { hits, sup };
  }
  root.walkComments((c) => addComment(sup, c.text, c.source!.start!.line, c.source!.end!.line));

  const pushAt = (ruleId: string, start: number, end: number, message: string, how: string, replacement?: string) => hits.push({ ruleId, start, end, message, how, replacement });
  const valueStartOf = (d: Declaration) => d.source!.start!.offset + d.prop.length + (d.raws.between?.length ?? 1);

  root.walkDecls((d) => {
    const prop = d.prop.toLowerCase();
    const vs = valueStartOf(d);
    const value = d.value;
    if (d.raws.value?.raw && d.raws.value.raw !== value) return; // 주석이 낀 값은 위치가 어긋나므로 건너뛴다

    // color/token-only. :root 의 커스텀 속성은 토큰을 정의하는 자리라서 건너뛴다
    const defines = prop.startsWith("--") && d.parent?.type === "rule" && (d.parent as CssRule).selector.split(",").some((x) => x.trim() === ":root");
    if (!defines) {
      const lits = colorLiterals(value);
      const whole = lits.length === 1 && lits[0].start === 0 && lits[0].end === value.length;
      for (const hit of lits) {
        const gradient = /gradient\(/.test(value);
        const decorative = gradient || /shadow/.test(prop);
        const f = colorFinding(hit, { role: roleOfCssProp(prop), maxDistance: cfg.maxColorDistance, wholeValue: whole, decorative });
        pushAt(f.ruleId, vs + f.start, vs + f.end, f.message, f.how, f.replacement);
      }
    }
    // type/scale
    if (prop === "font-size") {
      const m = value.match(/^(-?\d*\.?\d+)(px|rem)$/);
      if (m) {
        const f = sizeFinding(parseFloat(m[1]) * (m[2] === "rem" ? 16 : 1), 0, value.length, "css");
        if (f) pushAt(f.ruleId, vs, vs + value.length, f.message, f.how, f.replacement);
      }
    }
    // space/scale
    if (SPACE_PROP.test(prop)) {
      for (const f of spaceFindingsInValue(value)) pushAt(f.ruleId, vs + f.start, vs + f.end, f.message, f.how, f.replacement);
    }
  });

  // 키가 같은 ::after 로 누르는 영역을 넓힌 선택자
  const expanded = new Set<string>();
  root.walkRules((r) => {
    if (!/::?(after|before)/.test(r.selector)) return;
    let big = false;
    r.walkDecls((d) => {
      if (/^(min-)?(height|block-size)$/.test(d.prop) && (evalLength(d.value, {}) ?? 0) >= P.touchMinPx) big = true;
    });
    if (big) r.selector.split(",").forEach((s) => expanded.add(s.replace(/::?(after|before)/g, "").trim()));
  });

  root.walkRules((r: CssRule) => {
    const decls = (r.nodes ?? []).filter((n): n is Declaration => n.type === "decl");
    if (decls.length === 0) return;
    const locals: Record<string, string> = {};
    for (const d of decls) if (d.prop.startsWith("--")) locals[d.prop] = d.value;
    const get = (p: string) => decls.find((d) => d.prop === p);

    // touch/min-44
    const sels = r.selector.split(",").map((s) => s.trim());
    const pressable = decls.some((d) => d.prop === "cursor" && d.value === "pointer") || sels.some((s) => PRESS_SELECTOR.test(s));
    const exempt = sels.some((s) => expanded.has(s) || /hit-44/.test(s));
    if (pressable && !exempt && !/::?(after|before)/.test(r.selector)) {
      let eff: number | null = null;
      let at: Declaration | null = null;
      for (const p of ["height", "min-height", "block-size", "min-block-size"]) {
        const d = get(p);
        if (!d) continue;
        const px = evalLength(d.value, locals);
        if (px === null || px === 0) continue; // 0 은 「정해진 높이 없음」(min-height: 0)
        eff = Math.max(eff ?? 0, px);
        if (!at || px < (evalLength(at.value, locals) ?? Infinity)) at = d;
      }
      if (eff !== null && eff < P.touchMinPx && at) {
        const vs = valueStartOf(at);
        pushAt("touch/min-44", vs, vs + at.value.length, `누르는 요소(${r.selector.replace(/\s+/g, " ")})의 높이가 ${eff}px 예요 (44px 미만)`, `${at.prop} 를 var(--touch-min)(44px) 이상으로 올리거나, 보이는 크기는 두고 ::after 로 누르는 영역을 넓혀요`, at.prop.startsWith("min-") || at.prop === "height" ? "var(--touch-min)" : undefined);
        const last = hits[hits.length - 1];
        // 높이를 바꾸는 일은 자리가 달라질 수 있어 자동 수정하지 않는다
        delete last.replacement;
      }
    }

    // contrast/aa
    const fg = get("color");
    const bg = get("background") ?? get("background-color");
    if (fg && bg) {
      const w = worstContrast(fg.value, bg.value);
      if (w && w.ratio < 4.5) {
        const vs = valueStartOf(fg);
        pushAt("contrast/aa", vs, vs + fg.value.length, `글자 ${fg.value} 와 바탕 ${bg.value} 의 대비가 ${w.ratio.toFixed(2)}:1 이에요 (${w.theme === "dark" ? "어두운" : "밝은"} 모드, 기준 4.5:1)`, `글자를 ${suggestOnBg(w.fg, w.bg)} 쯤으로 바꾸거나 토큰(--text-muted 등)을 써요`);
      }
    }
  });
  void closeParen;
  void (null as Finding | null);
  return { hits, sup };
}
