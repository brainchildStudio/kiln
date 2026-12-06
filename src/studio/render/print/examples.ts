// 소개서 덱에서 프로필이 비어 있는 장을 화면에 옅게 보여 주는 안내 문구. 화면에서만 쓰고 저장, 내보내기에는 들어가지 않는다.
// 팀 스튜디오(d13e689)의 예시를 읽어 보고, 어느 팀의 글도 아닌 자리표시라 가져왔다. 문구는 명사형으로 다듬었다(숫자는 00 으로 둔다).
import { t } from "../../../i18n";
import type { PrintMember, PrintProfile } from "./units.ts";

type Story = PrintProfile["story"];

const members = (): PrintMember[] => [
  { name: t("c.name"), role: t("exm.ceo"), phone: "", email: "name@example.com", showOnCard: true },
  { name: t("c.name"), role: t("exm.dev"), phone: "", email: "name@example.com", showOnCard: true },
  { name: t("c.name"), role: t("exm.design"), phone: "", email: "name@example.com", showOnCard: true },
];

export const deckExample = (): Story => ({
  oneLiner: t("exm.oneLiner"),
  problem: [t("exm.p1"), t("exm.p2"), t("exm.p3")],
  solution: [t("exm.s1"), t("exm.s2"), t("exm.s3")],
  market: [t("exm.m1"), t("exm.m2"), t("exm.m3")],
  businessModel: [t("exm.b1"), t("exm.b2"), t("exm.b3")],
  competition: [t("exm.c0"), t("exm.c1"), t("exm.c2"), t("exm.c3"), t("exm.c4")],
  traction: [t("exm.t1"), t("exm.t2"), t("exm.t3"), t("exm.t4")],
  roadmap: [t("exm.r1"), t("exm.r2"), t("exm.r3"), t("exm.r4")],
  ask: [t("exm.a1"), t("exm.a2"), t("exm.a3")],
});

/** 장(n, 1부터)에 대응하는 프로필 칸에 예시를 채운 프로필 */
export function withExample(p: PrintProfile, n: number): PrintProfile {
  const e = deckExample();
  const story = { ...p.story };
  switch (n) {
    case 1: story.oneLiner = e.oneLiner; break;
    case 2: story.problem = e.problem; break;
    case 3: story.solution = e.solution; break;
    case 4: story.market = e.market; break;
    case 5: story.businessModel = e.businessModel; break;
    case 6: story.competition = e.competition; break;
    case 7: story.traction = e.traction; break;
    case 8: story.roadmap = e.roadmap; break;
    case 10: story.ask = e.ask; break;
  }
  return { ...p, story, members: n === 9 ? members() : p.members };
}
