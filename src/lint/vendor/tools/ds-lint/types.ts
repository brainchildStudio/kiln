// 출처: ai-design-harness @ df625bef91edb5059adabf0d29ec2574118b6d94. scripts/sync-lint.mjs 로 복사한 파일이에요. 직접 고치지 말고 하네스에서 고친 뒤 다시 복사해요.
import type { Severity } from "../../rules/rules.ts";

/** 원본 글자 위치(UTF-16 오프셋)를 바꿔 쓰는 자동 수정 한 건 */
export interface Edit {
  start: number;
  end: number;
  text: string;
}

export interface Violation {
  file: string;
  line: number;
  col: number;
  ruleId: string;
  severity: Severity;
  /** 무엇이 문제인지 */
  message: string;
  /** 고칠 방법 (고칠 값을 알면 그 값까지) */
  how: string;
  /** --fix 가 적용할 수정. 없으면 직접 고쳐야 해요. */
  fix?: Edit;
  /** 잘린 원문 */
  snippet?: string;
  /** 주석 예외(ds-allow, ds-decor)로 건너뛴 위반. reportSuppressed 일 때만 나와요 */
  suppressed?: boolean;
}

export interface LintConfig {
  include: string[];
  ignore: string[];
  /** 훅이 건너뛸 경로 (일부러 규칙을 어긴 파일) */
  hookIgnore: string[];
  /** 컴포넌트의 눈에 보이는 높이(px). import 경로에 /ui/ 가 들어간 것만 */
  compHeights: Record<string, Record<string, number>>;
  /** 이 거리(OKLab)를 넘으면 hex 를 토큰으로 자동 수정하지 않아요 */
  maxColorDistance: number;
  /** 아래는 앱마다 다른 기준(M4). 하나도 안 적으면 하네스 자기 토큰으로 검사해요. 경로는 검사 루트(--root) 기준 */
  /** 토큰이 적힌 CSS 파일. :root 의 커스텀 속성을 읽어요 */
  tokensCss?: string[];
  /** 토큰 한 벌이 어느 테마인지 (한 테마짜리 앱). 기본 light */
  tokenTheme?: "light" | "dark";
  /** token/exists 가 통과시킬 도구 변수 이름. 끝에 * 를 붙이면 앞부분 일치(예: "--radix-*"). --tw-* 는 기본 포함 */
  tokenAllow?: string[];
  /** 토큰 CSS 의 :root 커스텀 속성을 값으로 직접 받는다(브라우저처럼 파일을 못 읽는 곳). 있으면 tokensCss 파일은 읽지 않아요 */
  tokenVars?: Record<string, string>;
  /** 색 역할별 토큰 이름 정규식 (글자, 바탕, 선). 안 맞는 토큰은 「아무 쓰임」 후보로만 써요 */
  colorRoles?: { text?: string; bg?: string; line?: string };
  /** 알파 색을 rgb(var(--이름-rgb) / 알파) 로 옮길 때 붙는 이름 꼬리, 예: "-rgb" */
  channelSuffix?: string;
  /** 글자 크기 단계(px) */
  typeScale?: number[];
  /** 글자 크기 단계 -> 토큰 변수 이름, 예: { "12": "--fs-12" } */
  typeTokens?: Record<string, string>;
  /** 이 크기 미만은 늘 위반 */
  minTextPx?: number;
  /** 간격 단위(px). 기본 4 */
  spaceStep?: number;
  /** 단위에 안 맞아도 통과하는 간격 값 (헤어라인 1px 등) */
  spaceAllow?: number[];
  touchMinPx?: number;
  /** 문구 어조: haeyo(기본) 또는 hapsyo(합쇼체 앱) */
  copyTone?: "haeyo" | "hapsyo";
  /** 규칙 끄기·세기 바꾸기 */
  rules?: Record<string, "off" | "error" | "warn">;
  /** 규칙을 적용할 파일 범위(glob). 없으면 모든 파일 */
  ruleScopes?: Record<string, string[]>;
  /** 검사할 확장자. 기본 .ts .tsx .css (+ 명시한 .md) */
  extensions?: string[];
  /** 검사 루트. loadConfig 가 채워요 */
  root?: string;
  /** 주석 예외로 건너뛴 위반도 suppressed 표시를 달아 함께 돌려줘요 (예외 건수 세기) */
  reportSuppressed?: boolean;
}

export const DEFAULT_CONFIG: LintConfig = {
  include: ["src"],
  ignore: ["**/node_modules/**", "src/tokens/**", "**/*.test.ts", "**/*.test.tsx", "**/*.generated.ts"],
  hookIgnore: ["fixtures/**"],
  compHeights: {},
  maxColorDistance: 0.14,
};
