// 출처: ai-design-harness @ df625bef91edb5059adabf0d29ec2574118b6d94. scripts/sync-lint.mjs 로 복사한 파일이에요. 직접 고치지 말고 하네스에서 고친 뒤 다시 복사해요.
// TS, TSX 정적 검사. oxc 파서로 구문 트리를 만들어 JSX 속성, 스타일 객체, 문자열을 훑는다.
import { parseSource } from "./host.ts";
import { RULE_BY_ID } from "../../rules/rules.ts";
import { P, TW_COLOR_VAR, worstContrast, suggestOnBg, normHex, type Role } from "./palette.ts";
import { buttonNounFinding, classFindings, colorFinding, colorLiterals, haeyoFindings, hapsyoFindings, sizeFinding, spaceFindingsInValue, spaceMessage, SPACE_PROP, hasHangul, type Finding } from "./detect.ts";
import { addComment, newSuppressions, type Suppressions } from "./suppress.ts";
import type { LintConfig } from "./types.ts";

type N = any; // oxc 의 ESTree 노드. 필요한 필드만 읽는다.

export interface RawHit extends Finding {
  /** 원본 전체 기준 위치 */
}

const COLOR_KEY = /^(color|background|backgroundColor|backgroundImage|fill|stroke|border|borderTop|borderRight|borderBottom|borderLeft|borderColor|outline|outlineColor|boxShadow|textShadow|stopColor|floodColor|caretColor|accentColor|lightingColor)$/;
const COLOR_ATTR = /^(fill|stroke|stopColor|floodColor|color|lightingColor)$/;
const CLASS_CALLEE = /^(cn|clsx|cva|twMerge|tv|classNames|cx)$/;
const BUTTON_TAGS = new Set(["button", "Button"]);
const PRESS_ROLES = new Set(["button", "tab", "switch", "checkbox", "radio", "menuitem", "option", "link"]);
const NUMERIC_NAME = /^(count|amount|total|balance|price|rate|percent|pct|score|points?|sum|num|number|qty|remaining|limit|shown)$/i;
const NUMERIC_CALL = /^(krw|krwShort|money|comma|won|fmt\w*|format\w*|pct\w*)$/i;
const NUMERIC_METHOD = new Set(["toLocaleString", "toFixed", "toPrecision", "format"]);

const roleOfKey = (k: string): Role => (/^color$/.test(k) ? "text" : /^background/.test(k) ? "bg" : /^(border|outline)/.test(k) ? "line" : "any");

function roleOfCssProp(prop: string): Role {
  return roleOfKey(prop.replace(/-([a-z])/g, (_, c) => c.toUpperCase()));
}
export { roleOfCssProp };

const nameOf = (n: N): string | null => {
  if (!n) return null;
  if (n.type === "JSXIdentifier" || n.type === "Identifier") return n.name;
  if (n.type === "JSXMemberExpression") return `${nameOf(n.object)}.${nameOf(n.property)}`;
  if (n.type === "JSXNamespacedName") return `${n.namespace.name}:${n.name.name}`;
  return null;
};

const keyName = (p: N): string | null => (p.computed ? null : p.key?.type === "Identifier" ? p.key.name : p.key?.type === "Literal" ? String(p.key.value) : null);

interface Ctx {
  /** className 계열 속성, cn() 호출 안 */
  cls: boolean;
  /** 이 문자열이 속한 속성 이름 */
  attr?: string;
  /** 스타일 객체의 키 이름 */
  key?: string;
  /** 버튼 안의 글자인지 */
  button: boolean;
  tabular: boolean;
  /** <label> 안에 있는지 */
  inLabel?: boolean;
  /** JSX style={{...}} 안인지. 거기가 아닌 객체(지도, 캔버스 라이브러리 옵션)의 색은 var() 를 읽는지 알 수 없어요 */
  inStyle?: boolean;
}

export function scanTs(file: string, text: string, cfg: LintConfig): { hits: RawHit[]; sup: Suppressions } {
  const hits: RawHit[] = [];
  const sup = newSuppressions();
  const lineStarts = [0];
  for (let i = 0; i < text.length; i++) if (text[i] === "\n") lineStarts.push(i + 1);
  const lineOf = (off: number) => {
    let lo = 0;
    let hi = lineStarts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (lineStarts[mid] <= off) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };

  const lang = /\.(tsx|jsx)$/.test(file) ? "tsx" : /\.(js|mjs|cjs)$/.test(file) ? "js" : "ts";
  const res = parseSource(file, text, lang);
  for (const c of res.comments) addComment(sup, c.value, lineOf(c.start), lineOf(c.end));

  const push = (f: Finding, base: number) => hits.push({ ...f, start: f.start + base, end: f.end + base });
  const pushAt = (ruleId: string, start: number, end: number, message: string, how: string, replacement?: string) => hits.push({ ruleId, start, end, message, how, replacement });

  // import 경로: 컴포넌트를 알아보기 위한 표
  const imports = new Map<string, string>();
  for (const st of res.program.body as N[]) {
    if (st.type !== "ImportDeclaration") continue;
    for (const sp of st.specifiers ?? []) imports.set(sp.local.name, st.source.value);
  }

  // ---- 문자열 한 조각 ----
  const onText = (value: string, base: number, safe: boolean, ctx: Ctx, kind: "string" | "jsx") => {
    const fixable = (f: Finding): Finding => (safe && !(f.ruleId === "color/token-only" && ctx.key && !ctx.inStyle && !ctx.attr) ? f : { ...f, replacement: undefined });
    // Tailwind 클래스 안의 대괄호 값, 이름 단계
    if (value.length > 3) for (const f of classFindings(value, ctx.cls, cfg.maxColorDistance)) push(fixable(f), base);
    // 색 값을 직접 받는 자리
    const forced = ctx.key && COLOR_KEY.test(ctx.key) ? ctx.key : ctx.attr && COLOR_ATTR.test(ctx.attr) ? ctx.attr : null;
    if (!ctx.cls) {
      const lits = colorLiterals(value);
      const whole = lits.length === 1 && lits[0].start === 0 && lits[0].end === value.trim().length && value.trim() === value;
      for (const hit of lits) {
        if (!forced && !(whole && hit.kind === "hex") && !(hit.kind === "fn")) continue;
        if (!forced && hit.kind === "hex" && !whole) continue;
        const gradient = /gradient\(/.test(value);
        const f = colorFinding(hit, { role: forced ? roleOfKey(forced) : "any", maxDistance: cfg.maxColorDistance, wholeValue: whole, decorative: gradient || (!whole && !forced) || (forced !== null && !whole) });
        push(fixable(f), base);
      }
    }
    // 스타일 객체의 크기, 간격
    if (ctx.key && kind === "string") {
      if (ctx.key === "fontSize") {
        const m = value.match(/^(-?\d*\.?\d+)(px|rem)?$/);
        if (m) {
          const f = sizeFinding(parseFloat(m[1]) * (m[2] === "rem" ? 16 : 1), 0, value.length, m[2] ? "plain" : "number");
          if (f) push(fixable(f), base);
        }
      } else if (SPACE_PROP.test(ctx.key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`))) {
        for (const f of spaceFindingsInValue(value)) push(fixable(f), base);
      }
    }
    // 문구
    if (hasHangul(value) && !ctx.cls) {
      if (ctx.button) {
        const f = buttonNounFinding(value);
        if (f) push(fixable(f), base);
      } else for (const f of cfg.copyTone === "hapsyo" ? hapsyoFindings(value) : haeyoFindings(value)) push(f, base);
    }
  };

  const onLiteral = (node: N, ctx: Ctx) => {
    if (typeof node.value === "string") {
      const raw = text.slice(node.start, node.end);
      const inner = raw.slice(1, -1);
      const safe = inner === node.value;
      onText(inner, node.start + 1, safe, ctx, "string");
    } else if (typeof node.value === "number" && ctx.key) {
      const start = node.start;
      const end = node.end;
      if (ctx.key === "fontSize") {
        const f = sizeFinding(node.value, 0, end - start, "number");
        if (f) push(f, start);
      } else if (SPACE_PROP.test(ctx.key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`))) {
        const r = spaceMessage(node.value);
        if (r) pushAt("space/scale", start, end, r.message, `${r.step}px 로 바꿔요`, String(r.step * Math.sign(node.value)));
      }
    }
  };

  // ---- 요소 단위 검사 ----
  const classTokens = (el: N): { tokens: string[]; attr: N | null } => {
    const attr = (el.attributes as N[]).find((a) => a.type === "JSXAttribute" && (nameOf(a.name) === "className" || nameOf(a.name) === "class")) ?? null;
    const tokens: string[] = [];
    const collect = (n: N) => {
      if (!n || typeof n !== "object") return;
      if (n.type === "Literal" && typeof n.value === "string") tokens.push(...n.value.split(/\s+/).filter(Boolean));
      else if (n.type === "TemplateElement") tokens.push(...String(n.value.raw).split(/\s+/).filter(Boolean));
      else for (const k of Object.keys(n)) if (k !== "start" && k !== "end") collect(n[k]);
    };
    if (attr?.value) collect(attr.value);
    return { tokens, attr };
  };

  const styleProps = (el: N): Map<string, N> => {
    const m = new Map<string, N>();
    const attr = (el.attributes as N[]).find((a) => a.type === "JSXAttribute" && nameOf(a.name) === "style");
    const obj = attr?.value?.expression;
    if (obj?.type === "ObjectExpression") for (const p of obj.properties) if (p.type === "Property") { const k = keyName(p); if (k) m.set(k, p.value); }
    return m;
  };
  const strOf = (n: N): string | null => (n?.type === "Literal" && typeof n.value === "string" ? n.value : null);
  const numOf = (n: N): number | null => (n?.type === "Literal" && typeof n.value === "number" ? n.value : null);

  const twPx = (s: string): number | null => {
    const m = s.match(/^(?:(\d+(?:\.\d+)?)|\[(\d+(?:\.\d+)?)px\])$/);
    if (!m) return null;
    return m[1] !== undefined ? parseFloat(m[1]) * 4 : parseFloat(m[2]);
  };

  const heightOf = (tokens: string[], style: Map<string, N>): number | null => {
    let h: number | null = null;
    let minH: number | null = null;
    for (const t of tokens) {
      if (t.includes(":")) continue; // 변형(md:, hover:)은 보지 않는다
      let m = t.match(/^(?:h|size)-(.+)$/);
      if (m) { const px = twPx(m[1]); if (px !== null) h = px; }
      m = t.match(/^min-h-(.+)$/);
      if (m) { const px = twPx(m[1]); if (px !== null) minH = px; }
    }
    const sh = numOf(style.get("height")) ?? (strOf(style.get("height")) ? parseFloat(strOf(style.get("height"))!) : null);
    if (sh !== null && !Number.isNaN(sh)) h = sh;
    const smh = numOf(style.get("minHeight"));
    if (smh !== null) minH = smh;
    if (!h && !minH) return null; // 0 은 "정해진 높이 없음"과 같아요 (min-h-0)
    return Math.max(h ?? 0, minH ?? 0);
  };

  const colorOfTw = (tokens: string[], prefix: "text" | "bg"): string | null => {
    let out: string | null = null;
    for (const t of tokens) {
      if (t.includes(":")) continue;
      const m = t.match(new RegExp(`^${prefix}-(.+)$`));
      if (!m) continue;
      const name = m[1];
      if (TW_COLOR_VAR[name]) out = `var(${TW_COLOR_VAR[name]})`;
      else {
        const arb = name.match(/^\[(?:color:)?(.+)\]$/);
        if (arb && (/^var\(--/.test(arb[1]) || normHex(arb[1]))) out = arb[1];
      }
    }
    return out;
  };

  const isIconEl = (n: N): boolean => {
    if (n?.type !== "JSXElement") return false;
    const nm = nameOf(n.openingElement.name) ?? "";
    return /(Regular|Filled|Icon)$/.test(nm) || nm === "svg" || nm === "motion.svg";
  };
  const leaves = (n: N): N[] => {
    if (!n) return [];
    if (n.type === "ConditionalExpression") return [...leaves(n.consequent), ...leaves(n.alternate)];
    if (n.type === "LogicalExpression") return leaves(n.right);
    return [n];
  };
  const hasVisibleText = (el: N): boolean => {
    for (const c of el.children as N[]) {
      if (c.type === "JSXText" && c.value.trim()) return true;
      if (c.type === "JSXExpressionContainer" && c.expression.type !== "JSXEmptyExpression") {
        const ls = leaves(c.expression);
        if (ls.some((l) => !(isIconEl(l) || (l.type === "Literal" && l.value == null) || (l.type === "Identifier" && l.name === "undefined")))) return true;
      }
      if (c.type === "JSXElement" && !isIconEl(c)) {
        // 아이콘이 아닌 요소 안에 글자가 있으면 글자가 있는 걸로 본다
        if (hasVisibleText(c)) return true;
      }
    }
    return false;
  };

  const numericExpr = (e: N): boolean => {
    if (!e) return false;
    if (e.type === "CallExpression") {
      const c = e.callee;
      if (c.type === "Identifier" && NUMERIC_CALL.test(c.name)) return true;
      if (c.type === "MemberExpression" && !c.computed && NUMERIC_METHOD.has(c.property.name)) return true;
      if (c.type === "MemberExpression" && c.object?.name === "Math") return true;
      return false;
    }
    if (e.type === "Identifier") return NUMERIC_NAME.test(e.name);
    if (e.type === "MemberExpression" && !e.computed) return NUMERIC_NAME.test(e.property.name) || e.property.name === "length";
    if (e.type === "BinaryExpression") return ["-", "*", "/", "%"].includes(e.operator);
    if (e.type === "TemplateLiteral") return false;
    return false;
  };

  const checkElement = (el: N, ctx: Ctx, parentTabular: boolean): { tabular: boolean; button: boolean } => {
    const tag = nameOf(el.openingElement.name) ?? "";
    const open = el.openingElement;
    const attrs = open.attributes as N[];
    const attrByName = (n: string) => attrs.find((a) => a.type === "JSXAttribute" && nameOf(a.name) === n);
    const { tokens, attr: clsAttr } = classTokens(open);
    const style = styleProps(open);
    const role = strOf(attrByName("role")?.value);
    const intrinsic = /^[a-z]/.test(tag) || /^motion\.[a-z]+$/.test(tag);
    const baseTag = tag.replace(/^motion\./, "");

    const tabular = parentTabular || tokens.some((t) => t === "tabular" || t === "tabular-nums" || /tabular-nums/.test(t)) || /tabular/.test(strOf(style.get("fontVariantNumeric")) ?? "");
    const isButton = BUTTON_TAGS.has(tag) || baseTag === "button" || role === "button";

    // touch/min-44
    const hasHit = tokens.some((t) => t === "hit-44" || t === "hit-44-items");
    const pressable = intrinsic && (baseTag === "button" || baseTag === "a" || (role !== null && PRESS_ROLES.has(role)) || attrs.some((a) => a.type === "JSXAttribute" && ["onClick", "onPointerDown", "onMouseDown"].includes(nameOf(a.name) ?? "")));
    if (pressable && !hasHit && P.touchMinPx > 0) {
      const h = heightOf(tokens, style);
      if (h !== null && h < P.touchMinPx) pushAt("touch/min-44", open.start, open.end, `누르는 요소 <${tag}> 의 높이가 ${h}px 예요 (44px 미만)`, "높이를 `min-h-11` 로 올리거나, 보이는 크기는 두고 `hit-44` 로 누르는 영역만 넓혀요");
    }
    const src = imports.get(tag.split(".")[0]);
    if (src && src.includes("/ui/") && cfg.compHeights[tag] && !hasHit) {
      const sizeAttr = strOf(attrByName("size")?.value) ?? "default";
      const h = cfg.compHeights[tag][sizeAttr] ?? cfg.compHeights[tag].default;
      if (h !== undefined && h < P.touchMinPx) pushAt("touch/min-44", open.start, open.end, `${tag}(size=${sizeAttr}) 의 눈에 보이는 높이가 ${h}px 예요 (44px 미만)`, `\`hit-44\` 를 className 에 더해 누르는 영역을 44px 로 넓혀요`);
    }

    // a11y/label
    if ((isButton || (baseTag === "button")) && !hasVisibleText(el)) {
      const labelled = ["aria-label", "aria-labelledby", "title"].some((n) => attrByName(n));
      if (!labelled) pushAt("a11y/label", open.start, open.end, `글자가 없는 버튼 <${tag}> 에 이름(aria-label)이 없어요`, "버튼이 하는 일을 명사로 `aria-label` 에 적어요. 예: aria-label=\"링크 복사\"");
    }

    if (["input", "select", "textarea"].includes(baseTag) && !ctx.inLabel) {
      const type = strOf(attrByName("type")?.value);
      const named = ["aria-label", "aria-labelledby", "id", "title"].some((n) => attrByName(n));
      if (!named && !["hidden", "submit", "button", "reset", "image"].includes(type ?? "")) {
        pushAt("a11y/label", open.start, open.end, `입력 요소 <${tag}> 에 이름이 없어요 (placeholder 는 이름이 아니에요)`, "`aria-label` 을 달거나 <label htmlFor> 와 `id` 로 이어요. 예: aria-label=\"메모\"");
      }
    }

    // contrast/aa
    const fgExpr = colorOfTw(tokens, "text") ?? strOf(style.get("color"));
    const bgExpr = colorOfTw(tokens, "bg") ?? strOf(style.get("background")) ?? strOf(style.get("backgroundColor"));
    if (fgExpr) {
      const isLiteral = (e: string) => normHex(e) !== null;
      const bgs = bgExpr ? [bgExpr] : isLiteral(fgExpr) ? ["var(--surface-raised)", "var(--surface-canvas)"] : [];
      for (const bg of bgs) {
        const w = worstContrast(fgExpr, bg);
        if (w && w.ratio < 4.5) {
          const sug = suggestOnBg(w.fg, w.bg);
          pushAt("contrast/aa", open.start, open.end, `글자 ${fgExpr} 와 바탕 ${bg} 의 대비가 ${w.ratio.toFixed(2)}:1 이에요 (${w.theme === "dark" ? "어두운" : "밝은"} 모드, 기준 4.5:1)`, `글자를 ${sug} 쯤으로 바꾸거나 토큰(--text-muted 등)을 써요`);
          break;
        }
      }
    }

    // number/tabular
    if (intrinsic && !tabular) {
      const numeric = (el.children as N[]).some((c) => c.type === "JSXExpressionContainer" && numericExpr(c.expression));
      if (numeric) {
        let replacement: string | undefined;
        let at = open.start;
        let end = open.start;
        if (clsAttr?.value?.type === "Literal" && typeof clsAttr.value.value === "string" && text.slice(clsAttr.value.start + 1, clsAttr.value.end - 1) === clsAttr.value.value) {
          at = clsAttr.value.end - 1;
          end = at;
          replacement = clsAttr.value.value.trim() ? " tabular" : "tabular";
        } else if (!clsAttr) {
          at = open.name.end;
          end = at;
          replacement = ' className="tabular"';
        }
        pushAt("number/tabular", open.start, open.end, `바뀌는 숫자를 보여 주는 <${tag}> 가 고정폭 숫자(tabular-nums)가 아니에요`, "`tabular` 클래스를 더해요", replacement);
        if (replacement !== undefined) {
          const last = hits[hits.length - 1];
          last.start = at;
          last.end = end;
        }
      }
    }
    return { tabular, button: isButton };
  };

  // ---- 트리 순회 ----
  const SKIP = new Set(["TSTypeAnnotation", "TSTypeAliasDeclaration", "TSInterfaceDeclaration", "TSTypeParameterInstantiation", "TSLiteralType", "ImportDeclaration", "TSTypeParameterDeclaration"]);

  const walk = (n: N, ctx: Ctx, tabular: boolean) => {
    if (!n || typeof n !== "object") return;
    if (Array.isArray(n)) {
      for (const c of n) walk(c, ctx, tabular);
      return;
    }
    if (typeof n.type !== "string" || SKIP.has(n.type)) return;

    switch (n.type) {
      case "JSXElement": {
        const r = checkElement(n, ctx, tabular);
        walk(n.openingElement, { ...ctx, button: false }, r.tabular);
        for (const c of n.children) walk(c, { ...ctx, inLabel: ctx.inLabel || nameOf(n.openingElement.name) === "label", button: r.button || ctx.button, cls: false, attr: undefined, key: undefined }, r.tabular);
        return;
      }
      case "JSXAttribute": {
        const name = nameOf(n.name) ?? "";
        const isCls = name === "className" || name === "class";
        walk(n.value, { ...ctx, cls: isCls, attr: name, inStyle: name === "style", key: name === "fontSize" ? "fontSize" : undefined }, tabular);
        return;
      }
      case "JSXText": {
        const raw = text.slice(n.start, n.end);
        onText(raw, n.start, true, { ...ctx, cls: false, key: undefined }, "jsx");
        return;
      }
      case "Literal":
        onLiteral(n, ctx);
        return;
      case "TemplateLiteral": {
        for (const q of n.quasis) onText(String(q.value.raw), q.start + 1, true, ctx, "string");
        for (const e of n.expressions) walk(e, ctx, tabular);
        return;
      }
      case "Property": {
        if (n.computed) walk(n.key, ctx, tabular);
        const key = keyName(n);
        walk(n.value, { ...ctx, key: key ?? undefined }, tabular);
        return;
      }
      case "CallExpression": {
        const callee = n.callee?.type === "Identifier" ? n.callee.name : null;
        walk(n.callee, ctx, tabular);
        walk(n.arguments, callee && CLASS_CALLEE.test(callee) ? { ...ctx, cls: true } : ctx, tabular);
        return;
      }
      case "JSXExpressionContainer":
        walk(n.expression, ctx, tabular);
        return;
      case "BinaryExpression":
        // fontSize: cell * 0.5 의 0.5 는 크기가 아니라 곱하는 수예요. 스타일 키를 이어 가지 않는다
        walk(n.left, { ...ctx, key: undefined }, tabular);
        walk(n.right, { ...ctx, key: undefined }, tabular);
        return;
      default:
        for (const k of Object.keys(n)) {
          if (k === "start" || k === "end" || k === "type") continue;
          walk(n[k], ctx, tabular);
        }
    }
  };

  walk(res.program.body, { cls: false, button: false, tabular: false }, false);
  void RULE_BY_ID;
  return { hits, sup };
}
