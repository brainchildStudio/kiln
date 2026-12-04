// 출처: ai-design-harness @ df625bef91edb5059adabf0d29ec2574118b6d94. scripts/sync-lint.mjs 로 복사한 파일이에요. 직접 고치지 말고 하네스에서 고친 뒤 다시 복사해요.
// 주석으로 규칙을 끄는 표시를 읽는다.
//   // ds-allow color/token-only: 사유     같은 줄과 다음 줄
//   // ds-decor: 사유                       장식 색(color/token-only 만)
//   /* ds-allow-file type/scale: 사유 */   파일 전체
export interface Suppressions {
  file: Set<string>;
  lines: Map<number, Set<string>>;
}

export function newSuppressions(): Suppressions {
  return { file: new Set(), lines: new Map() };
}

export function addComment(s: Suppressions, text: string, startLine: number, endLine: number) {
  const add = (ids: string[], lines: number[]) => {
    for (const ln of lines) {
      const set = s.lines.get(ln) ?? new Set<string>();
      ids.forEach((i) => set.add(i));
      s.lines.set(ln, set);
    }
  };
  const lines = [] as number[];
  for (let l = startLine; l <= endLine + 1; l++) lines.push(l);
  const fileM = text.match(/ds-allow-file\s+([\w/,\s-]+?)(?::|$)/);
  if (fileM) fileM[1].split(/[,\s]+/).filter(Boolean).forEach((i) => s.file.add(i));
  const m = text.match(/ds-allow\s+([\w/,\s-]+?)(?::|$)/);
  if (m && !fileM) add(m[1].split(/[,\s]+/).filter(Boolean), lines);
  if (/ds-decor\b/.test(text)) add(["color/token-only"], lines);
}

export const isSuppressed = (s: Suppressions, ruleId: string, line: number) => s.file.has(ruleId) || s.file.has("*") || s.lines.get(line)?.has(ruleId) === true || s.lines.get(line)?.has("*") === true;
