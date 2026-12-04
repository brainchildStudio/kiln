// 출처: ai-design-harness @ df625bef91edb5059adabf0d29ec2574118b6d94. scripts/sync-lint.mjs 로 복사한 파일이에요. 직접 고치지 말고 하네스에서 고친 뒤 다시 복사해요.
// 앱 설정(ds-lint.config.json)에서 검사 기준(Profile)을 만든다. 하네스 자기 토큰 대신 그 앱의 토큰 CSS 를 기준으로 삼는다.
import postcss from "postcss";
import { host } from "./host.ts";
import { DEFAULT_PROFILE, isHex, type Profile } from "./palette.ts";
import type { LintConfig } from "./types.ts";

const cache = new WeakMap<LintConfig, Profile>();

/** CSS 글에서 :root 에 적힌 커스텀 속성을 모은다. 뒤에 나온 값이 앞을 덮어요 */
export function rootVarsFromCss(css: string, into: Record<string, string> = {}, from?: string): Record<string, string> {
  postcss.parse(css, { from }).walkRules((r) => {
    if (!r.selector.split(",").some((s) => s.trim() === ":root")) return;
    r.walkDecls((d) => {
      if (d.prop.startsWith("--")) into[d.prop] = d.value.trim();
    });
  });
  return into;
}

const OPAQUE_HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

function opaqueColorNames(vars: Record<string, string>, suffix?: string): string[] {
  const names: string[] = [];
  for (const [name, raw] of Object.entries(vars)) {
    if (suffix && name.endsWith(suffix)) continue;
    let cur: string | undefined = raw;
    for (let i = 0; i < 8 && cur !== undefined; i++) {
      const m: RegExpMatchArray | null = cur.match(/^var\((--[\w-]+)\)$/);
      if (!m) break;
      cur = vars[m[1]];
    }
    if (cur !== undefined && isHex(cur) && OPAQUE_HEX.test(cur.trim())) names.push(name);
  }
  return names;
}

export function profileFor(cfg: LintConfig): Profile {
  const hit = cache.get(cfg);
  if (hit) return hit;
  const p = build(cfg, cfg.tokenVars ?? (cfg.tokensCss ? host.readRootVars?.(cfg) : undefined));
  cache.set(cfg, p);
  return p;
}

function build(cfg: LintConfig, vars: Record<string, string> | undefined): Profile {
  const d = DEFAULT_PROFILE;
  const base: Profile = {
    ...d,
    minTextPx: cfg.minTextPx ?? d.minTextPx,
    touchMinPx: cfg.touchMinPx ?? d.touchMinPx,
    spaceStep: cfg.spaceStep ?? d.spaceStep,
    spaceAllow: cfg.spaceAllow ?? d.spaceAllow,
    scalePx: cfg.typeScale ? [...cfg.typeScale].sort((a, b) => a - b) : d.scalePx,
    typeToken: cfg.typeTokens ? Object.fromEntries(Object.entries(cfg.typeTokens).map(([px, name]) => [Number(px), `var(${name})`])) : cfg.typeScale ? {} : d.typeToken,
    channelSuffix: cfg.channelSuffix,
  };
  if (!vars) return base;

  const theme = cfg.tokenTheme ?? "light";
  const names = opaqueColorNames(vars, cfg.channelSuffix);
  const pick = (re?: string) => (re ? names.filter((n) => new RegExp(re).test(n)) : names);
  const nonEmpty = (xs: string[]) => (xs.length ? xs : names);
  return {
    ...base,
    vars: { [theme]: vars },
    themes: [theme],
    roleVars: { text: nonEmpty(pick(cfg.colorRoles?.text)), bg: nonEmpty(pick(cfg.colorRoles?.bg)), line: nonEmpty(pick(cfg.colorRoles?.line)) },
    custom: true,
  };
}
