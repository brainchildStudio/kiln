// 출처: ai-design-harness @ df625bef91edb5059adabf0d29ec2574118b6d94. scripts/sync-lint.mjs 로 복사한 파일이에요. 직접 고치지 말고 하네스에서 고친 뒤 다시 복사해요.
// HTML 검사. <style> 블록과 style="" 는 기존 CSS 검사로, class="" 는 Tailwind 클래스 검사로 넘기고 위치를 원문 기준으로 되돌려요.
// 긴 줄표는 core 가 글 전체에서 찾으니 여기서 다시 보지 않아요. 파서 없이 정규식으로 훑어서 브라우저에서도 돌아요.
import { scanCss } from "./css.ts";
import { classFindings } from "./detect.ts";
import { addComment, newSuppressions, type Suppressions } from "./suppress.ts";
import type { RawHit } from "./ts.ts";
import type { LintConfig } from "./types.ts";

type Shifted = RawHit & { editStart?: number; editEnd?: number };

const COMMENT = /<!--([\s\S]*?)-->/g;
const RAW_BLOCK = /<(script|style)\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi;
const TAG = /<([a-zA-Z][\w:-]*)((?:\s+[^\s"'<>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'<>=`]+))?)*)\s*\/?>/g;
const ATTR = /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>=`]+)))?/g;

export function scanHtml(file: string, text: string, cfg: LintConfig): { hits: RawHit[]; sup: Suppressions } {
  const hits: RawHit[] = [];
  const sup = newSuppressions();
  const lineAt = (off: number) => {
    let n = 1;
    for (let i = text.indexOf("\n"); i >= 0 && i < off; i = text.indexOf("\n", i + 1)) n++;
    return n;
  };
  const blank = (s: string) => s.replace(/[^\n]/g, " ");

  for (const m of text.matchAll(COMMENT)) addComment(sup, m[1], lineAt(m.index!), lineAt(m.index! + m[0].length));

  // 주석과 script 안은 위치를 지키며 공백으로 가려요(그 안의 style="" 같은 글자를 태그로 읽지 않으려고)
  let masked = text.replace(COMMENT, blank);
  const styles: { css: string; start: number }[] = [];
  masked = masked.replace(RAW_BLOCK, (all, name: string, attrs: string, body: string, at: number) => {
    const start = at + 1 + name.length + attrs.length + 1;
    if (name.toLowerCase() === "style") styles.push({ css: text.slice(start, start + body.length), start });
    return all.slice(0, start - at) + blank(body) + all.slice(start - at + body.length);
  });

  const shift = (sub: { hits: RawHit[]; sup: Suppressions }, base: number, wrap: number) => {
    for (const h of sub.hits as Shifted[]) {
      const d = base - wrap;
      hits.push({ ...h, start: h.start + d, end: h.end + d, ...(h.editStart !== undefined ? { editStart: h.editStart + d, editEnd: h.editEnd! + d } : {}) } as Shifted);
    }
    const lines = lineAt(base) - 1;
    sub.sup.file.forEach((i) => sup.file.add(i));
    sub.sup.lines.forEach((ids, ln) => {
      const set = sup.lines.get(ln + lines) ?? new Set<string>();
      ids.forEach((i) => set.add(i));
      sup.lines.set(ln + lines, set);
    });
  };

  for (const s of styles) shift(scanCss(file, s.css, cfg), s.start, 0);

  for (const t of masked.matchAll(TAG)) {
    const attrsAt = t.index! + 1 + t[1].length;
    for (const a of t[2].matchAll(ATTR)) {
      const value = a[2] ?? a[3] ?? a[4];
      if (value === undefined) continue;
      const name = a[1].toLowerCase();
      // 값이 시작하는 자리: 속성 글자 끝 이후 첫 따옴표 뒤(따옴표가 없으면 값 그대로)
      const raw = a[0];
      const valueAt = attrsAt + a.index! + raw.lastIndexOf(value);
      if (name === "style") shift(scanCss(file, `_{${value}}`, cfg), valueAt, 2);
      else if (name === "class" && value.length > 3) for (const f of classFindings(value, true, cfg.maxColorDistance)) hits.push({ ...f, start: f.start + valueAt, end: f.end + valueAt });
    }
  }
  return { hits, sup };
}
