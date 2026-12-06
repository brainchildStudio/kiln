import { t } from "../../../i18n";
import type { Key } from "../../../i18n";
// 인쇄물(명함·메뉴판·전단·포스터·덱) 공용 값: 단위, 종이 규격, 프로필이 뽑는 색(Look), 글자 수로 크기를 고르는 도우미. 팀 스튜디오(d13e689)에서 옮겼다.
// React·DOM 을 쓰지 않는다. 프로필 모양은 PrintProfile 로 구조만 받는다. 글꼴은 Pretendard 하나.
import { FONT, HEX, onColor, suggestColors } from "../color";
import { COLOR_PAIRS } from "../../../profile/pairs";

/** 프로필에 이름이 없을 때 그림이 대신 쓰는 이름 */
export const noName = () => t("pr.noName");

// ---- 단위: 96dpi 기준 실제 크기. 1mm = 3.78px, 1pt = 1.33px. 화면에서 줄여 보일 때는 통째로 transform 으로만 줄인다 -------------
export const mm = (n: number) => (n * 96) / 25.4;
export const pt = (n: number) => (n * 96) / 72;
/** 인쇄했을 때 읽히는 가장 작은 글자 */
export const MIN_PT = 6;

export type Paper = { id: string; label: string; w: number; h: number; bleed: number; safe: number };
/** 국내 인쇄 규격(mm). 명함은 재단 90x50 에 작업 92x52, 낱장은 사방 3mm 재단 여백 */
export const PAPER = {
  card: { id: "card", get label() { return t("pk.card"); }, w: 90, h: 50, bleed: 1, safe: 3 },
  a4: { id: "a4", label: "A4", w: 210, h: 297, bleed: 3, safe: 7 },
  a3: { id: "a3", label: "A3", w: 297, h: 420, bleed: 3, safe: 10 },
  a2: { id: "a2", label: "A2", w: 420, h: 594, bleed: 3, safe: 14 },
} as const satisfies Record<string, Paper>;
export type PaperId = keyof typeof PAPER;
export const paperSpec = (p: Paper) => t("pr.spec", { label: p.label, w: p.w, h: p.h, bleed: p.bleed, safe: p.safe });

/** 화면용 16:9 한 장(px). 인쇄 PDF 로는 338.7 x 190.5 mm */
export const SLIDE = { w: 1280, h: 720 };

/** 프로필에서 그림이 읽는 값. 프로필(BrandProfile)이 그대로 들어맞는다 */
export type PrintProfile = {
  /** 메뉴가 있으면 shop(주소를 먼저), 없으면 team(웹을 먼저) */
  kind: "shop" | "team";
  industry: string;
  brand: { name: string; nameEn: string; tagline: string; web: string; email: string; accent: string };
  place: { address: string; hours: string; phone: string };
  offers: { name: string; price: string; desc: string }[];
  members: { name: string; role: string; phone: string; email: string; showOnCard?: boolean }[];
  story: { oneLiner: string; problem: string[]; solution: string[]; traction: string[]; market: string[]; businessModel: string[]; competition: string[]; roadmap: string[]; ask: string[] };
};
export type PrintMember = PrintProfile["members"][number];
export type PrintOffer = PrintProfile["offers"][number];

// ---- 브랜드 킷 값 ------------------------------------------------------------------------------------------------
export type Look = {
  /** 색 넷 */
  color: string;
  secondary: string;
  ink: string;
  paper: string;
  /** 주색 위에 올리는 글자색(색 넷 중 글자색이나 바탕색) */
  onColor: string;
  head: string;
  body: string;
  /** 심볼 샘플 id */
  mark: string;
};

/** 프로필 값에서 색 넷을 뽑는다. 강조색이 색 짝 중 하나면 그 짝의 보조색을 쓴다(추천 식의 보조색은 주색과 안 어울리는 분홍이 나오기도 한다) */
export function lookOf(p: PrintProfile, mark: string): Look {
  const accent = p.brand.accent.toLowerCase();
  const color = HEX.test(accent) ? accent : "#00a061";
  const sug = suggestColors(color);
  const pair = COLOR_PAIRS.find((c) => c.accent === color);
  const secondary = pair?.secondary || sug.secondary;
  return { color, secondary, ink: sug.ink, paper: sug.paper, onColor: onColor(color) === "#ffffff" ? sug.paper : sug.ink, head: FONT, body: FONT, mark };
}

/** 글자 수로 크기 단계를 고른다. 틀은 글자를 자유롭게 줄이지 않고 정해 둔 단계 안에서만 고른다 */
export function stepOf<T>(text: string, steps: [number, T][], last: T): T {
  const n = [...text].length;
  return steps.find(([max]) => n <= max)?.[1] ?? last;
}

/** 「값 · 설명」 꼴의 한 줄을 가른다. 가운뎃점이 없으면 값만 */
export const splitLine = (line: string): string[] => line.split(" · ").map((s) => s.trim());
/** 경쟁 표 한 줄의 칸(세로선 「|」 로 가른다) */
export const splitCells = (line: string): string[] => line.split("|").map((s) => s.trim());

/** 종이 규격을 px 로. outer 는 재단 여백까지 더한 작업 크기 */
export const sheetPx = (p: Paper) => ({ w: mm(p.w), h: mm(p.h), bleed: mm(p.bleed), safe: mm(p.safe) });
export const outerPx = (p: Paper) => ({ w: mm(p.w + p.bleed * 2), h: mm(p.h + p.bleed * 2) });
/** 글자색을 옅게(보조 글). 색 넷 밖의 색을 만들지 않고 글자색의 농도만 낮춘다 */
export const soft = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

/** 전단·포스터에만 있는 칸(프로필에 없다): 작은 머리말, 큰 글, 기간, 덧붙임 */
export type News = { kicker: string; headline: string; period: string; note: string };

/** IR 덱 10장의 차례 */
export const DECK_COUNT_FIXED = 10;
export const deckTitles = () => ["dt.cover", "dt.problem", "dt.solution", "dt.market", "dt.model", "dt.competition", "dt.traction", "dt.roadmap", "dt.team", "dt.ask"].map((k) => t(k as Key));

/** 메뉴판: 22개까지 한 쪽(9개까지 한 단, 그보다 많으면 두 단), 그보다 많으면 두 쪽(쪽마다 두 단) */
export const menuBPages = (n: number) => (n > 22 ? 2 : 1);

/** 덱에 그리기 전에 빈 줄과 이름 없는 사람을 걷어 낸다(빈 줄이 칸을 차지하거나 NaN 높이를 만들지 않게). 이야기 칸은 목록이라 줄 단위로 거른다 */
export function cleanDeck(p: PrintProfile): PrintProfile {
  const lines = (l: string[]) => l.filter((x) => x.trim());
  const s = p.story;
  return {
    ...p,
    story: { ...s, oneLiner: s.oneLiner.trim(), problem: lines(s.problem), solution: lines(s.solution), market: lines(s.market), businessModel: lines(s.businessModel), competition: lines(s.competition), traction: lines(s.traction), roadmap: lines(s.roadmap), ask: lines(s.ask) },
    members: p.members.filter((m) => m.name.trim()),
  };
}
