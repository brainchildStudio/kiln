// 동결: Kiln 은 더 이상 새 규칙을 받지 않는다. 기본 경로 ../ai-design-harness 는 옛 레포 이름이라 지금은 없을 수 있고, 최신 규칙은 Fettle 쪽에 있다. 동작은 그대로 둔다.
// 하네스 ds-lint core 를 src/lint/vendor/ 로 복사한다. 하네스 레포는 읽기만 한다.
// 사용: node scripts/sync-lint.mjs [하네스 경로]   (기본 ../ai-design-harness)
// 폴더 구조를 하네스와 똑같이 두어 상대 import 를 고치지 않는다.
// 같이 만드는 것: 기본 토큰 CSS(src/lint/vendor/default-tokens.css), 예시 코드(src/lint/vendor/transfer-confirm.example.tsx)
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const kiln = resolve(here, "..");
const harness = resolve(process.argv[2] ?? join(kiln, "../ai-design-harness"));
const out = join(kiln, "src/lint/vendor");

const FILES = [
  ...["core", "css", "detect", "html", "palette", "token-exists", "profile", "suppress", "ts", "score", "types", "host", "browser"].map((n) => `tools/ds-lint/${n}.ts`),
  "rules/rules.ts",
  "src/tokens/color.ts",
  "src/tokens/engine.ts",
  "src/tokens/export.ts",
  "rules/render.ts",
];

const git = (...a) => execFileSync("git", ["-C", harness, ...a], { encoding: "utf8" }).trim();
const hash = git("rev-parse", "HEAD");
const dirty = git("status", "--short", "--", ...FILES, "fixtures/transfer-confirm.before.tsx", "src/tokens/export.ts") !== "";
const stamp = `// 출처: ai-design-harness @ ${hash}${dirty ? " (작업 중 변경 포함)" : ""}. scripts/sync-lint.mjs 로 복사한 파일이에요. 직접 고치지 말고 하네스에서 고친 뒤 다시 복사해요.\n`;

rmSync(out, { recursive: true, force: true });
for (const f of FILES) {
  const dest = join(out, f);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, stamp + readFileSync(join(harness, f), "utf8"));
}

// 기본 토큰 CSS: 하네스 토큰 엔진의 기본 프리셋을 CSS 로 내린 것. 미리보기 iframe 에 넣는다.
// (검사 기준 자체는 palette.ts 의 DEFAULT_PROFILE 이 같은 엔진 값을 쓴다)
const { toCss } = await import(join(harness, "src/tokens/export.ts"));
const { DEFAULT_PRESET, presetDials } = await import(join(harness, "src/tokens/engine.ts"));
writeFileSync(join(out, "default-tokens.css"), `/* 출처: ai-design-harness @ ${hash}. scripts/sync-lint.mjs 가 만든 파일 */\n${toCss(presetDials(DEFAULT_PRESET))}`);

const ex = join(out, "transfer-confirm.example.tsx");
copyFileSync(join(harness, "fixtures/transfer-confirm.before.tsx"), ex);
writeFileSync(ex, stamp + readFileSync(ex, "utf8"));

console.log(`복사 ${FILES.length}개 + 토큰 CSS + 예시, 출처 ${hash.slice(0, 9)}${dirty ? " (변경 포함)" : ""}`);
