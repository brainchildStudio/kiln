// 소개서 덱에서 프로필이 비어 있는 장을 화면에 옅게 보여 주는 안내 문구. 화면에서만 쓰고 저장, 내보내기에는 들어가지 않는다.
// 팀 스튜디오(d13e689)의 예시를 읽어 보고, 어느 팀의 글도 아닌 자리표시라 가져왔다. 문구는 명사형으로 다듬었다(숫자는 00 으로 둔다).
import type { PrintMember, PrintProfile } from "./units.ts";

type Story = PrintProfile["story"];

const MEMBERS: PrintMember[] = [
  { name: "이름", role: "대표", phone: "", email: "name@example.com", showOnCard: true },
  { name: "이름", role: "개발", phone: "", email: "name@example.com", showOnCard: true },
  { name: "이름", role: "디자인", phone: "", email: "name@example.com", showOnCard: true },
];

export const DECK_EXAMPLE: Story = {
  oneLiner: "하는 일을 한 문장으로 적는 자리",
  problem: ["고객이 겪는 어려움 한 줄", "그 어려움이 얼마나 자주 생기는지", "지금은 어떻게 견디는지"],
  solution: ["해결하는 방법 첫째", "해결하는 방법 둘째", "해결하는 방법 셋째"],
  market: ["00만 곳 · 전체 시장의 크기", "00만 곳 · 닿을 수 있는 시장", "000억 원 · 그 시장이 쓰는 돈"],
  businessModel: ["상품 하나 · 월 00,000원 · 설명", "상품 둘 · 건당 00원 · 설명", "상품 셋 · 월 00,000원 · 설명"],
  competition: ["|비교 대상 하나|비교 대상 둘|우리", "비교 기준 하나|값|값|값", "비교 기준 둘|값|값|값", "비교 기준 셋|값|값|값", "비교 기준 넷|값|값|값"],
  traction: ["00곳 · 쓰고 있는 곳", "0,000명 · 쌓인 사용자", "00% · 다시 찾는 비율", "00% · 계속 쓰는 비율"],
  roadmap: ["올해 · 할 일", "내년 상반기 · 할 일", "내년 하반기 · 할 일", "그다음 해 · 할 일"],
  ask: ["000억 원 투자 요청", "얼마 동안 무엇을 이루는지", "누구를 더 모시는지"],
};

/** 장(n, 1부터)에 대응하는 프로필 칸에 예시를 채운 프로필 */
export function withExample(p: PrintProfile, n: number): PrintProfile {
  const e = DECK_EXAMPLE;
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
  return { ...p, story, members: n === 9 ? MEMBERS : p.members };
}
