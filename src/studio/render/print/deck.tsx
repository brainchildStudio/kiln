import { t } from "../../../i18n";
// IR 덱 10장(16:9) 2안. A: 밝은 바탕, 왼쪽 제목 기둥과 가는 줄로 짠 판. B: 어두운 바탕, 둥근 판과 큰 숫자.
// 글은 프로필의 이야기(story)·사람·연락처에서 온다. 글자 크기는 64·40·24·18 네 단계뿐이다.
import type { ReactNode } from "react";
import { deckTitles, SLIDE, cleanDeck, soft, splitCells, splitLine, type Look, type PrintProfile } from "./units";
import { Badge, Glyph, Sheet } from "./parts";

/** 덱이 읽는 이야기 칸. 경쟁 표는 프로필에 줄로 저장되어 있어(칸은 「|」 로 가른다) 여기서 표로 바꾼다 */
type StoryMore = { market: string[]; businessModel: string[]; competition: string[][]; roadmap: string[]; ask: string[]; date: string };
export type DeckProps = { profile: PrintProfile; look: Look; date: string; n: number };
const moreOf = (p: PrintProfile, date: string): StoryMore => ({ ...p.story, competition: p.story.competition.map(splitCells), date });

const S = { hero: 64, title: 40, body: 24, meta: 18 };
const X = 80;
const no = (n: number) => String(n).padStart(2, "0");
const P = { w: SLIDE.w, h: SLIDE.h, bleed: 0, safe: 40 };
const tight = { lineHeight: 1.25, letterSpacing: "-0.02em" } as const;
/** 해결 세 줄이 짧으면(28자 이하) 글을 큰 단계로 올려 칸 가운데가 비지 않게 한다. 길면 본문 단계로 둔다 */
const bigSolution = (lines: string[]) => lines.slice(0, 3).every((l) => [...l].length <= 28);
const initial = (name: string) => [...name][0] ?? "";

// ---- A: 밝은 판 ---------------------------------------------------------------------------------------------------------
function ChromeA({ profile, look, n, color }: { profile: PrintProfile; look: Look; n: number; color: string }) {
  return (
    <div style={{ position: "absolute", left: X, right: X, top: 52, display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: S.meta, color }}>
      <span style={{ display: "flex", alignItems: "center", gap: 10, fontWeight: 700 }}><Glyph look={look} size={22} color={color} />{profile.brand.name}</span>
      <span style={{ fontVariantNumeric: "tabular-nums", opacity: 0.6 }}>{no(n)} / 10</span>
    </div>
  );
}

/** 왼쪽 제목 기둥 + 오른쪽 내용 */
function PageA({ profile, look, n, children }: { profile: PrintProfile; look: Look; n: number; children: ReactNode }) {
  return (
    <Sheet {...P} bg={look.paper} color={look.ink} font={look.body}>
      <ChromeA profile={profile} look={look} n={n} color={look.ink} />
      <div style={{ position: "absolute", left: X, top: 148, width: 280 }}>
        <p style={{ margin: 0, fontSize: S.meta, fontWeight: 700, color: look.color, fontVariantNumeric: "tabular-nums" }}>{no(n)}</p>
        <h2 style={{ margin: "12px 0 0", fontFamily: look.head, fontSize: S.title, fontWeight: 700, ...tight }}>{deckTitles()[n - 1]}</h2>
      </div>
      <div style={{ position: "absolute", left: 400, right: X, top: 148, bottom: 72 }}>{children}</div>
    </Sheet>
  );
}

const ruleA = (look: Look, strong = false) => `1px solid ${strong ? look.ink : soft(look.ink, 16)}`;

export function DeckA(props: DeckProps) {
  const { look, n } = props;
  const profile = cleanDeck(props.profile);
  const more = moreOf(profile, props.date);
  const s = profile.story;
  const page = (children: ReactNode) => <PageA profile={profile} look={look} n={n}>{children}</PageA>;
  switch (n) {
    case 1:
      return (
        <Sheet {...P} bg={look.paper} color={look.ink} font={look.body}>
          <div style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: 420, background: look.color, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Glyph look={look} size={220} color={look.onColor} />
          </div>
          <div style={{ position: "absolute", left: X, top: 52, display: "flex", alignItems: "center", gap: 10, fontSize: S.meta, fontWeight: 700 }}><Glyph look={look} size={22} color={look.ink} />{profile.brand.name}</div>
          <div style={{ position: "absolute", left: X, width: 700, bottom: 72 }}>
            <h1 style={{ margin: 0, fontFamily: look.head, fontSize: S.hero, fontWeight: 700, ...tight, textWrap: "balance" }}>{s.oneLiner}</h1>
            <p style={{ margin: "40px 0 0", paddingTop: 20, borderTop: ruleA(look, true), fontSize: S.meta, display: "flex", justifyContent: "space-between" }}>
              <span>{t("dk.pitch", { date: more.date })}</span>
              <span style={{ color: soft(look.ink, 62) }}>{profile.brand.web}</span>
            </p>
          </div>
        </Sheet>
      );
    case 2:
      return page(
        <div style={{ height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
          <p style={{ margin: 0, fontFamily: look.head, fontSize: S.title, fontWeight: 700, ...tight, textWrap: "balance" }}>{s.problem[0]}</p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: 40 }}>
            {s.problem.slice(1, 3).map((l, i) => <p key={i} style={{ margin: 0, paddingTop: 20, borderTop: ruleA(look, true), fontSize: S.body, lineHeight: 1.45 }}>{l}</p>)}
          </div>
        </div>,
      );
    case 3: {
      // 세 줄을 가로 줄로 쌓는다(번호 + 글). 세로 칸이면 글이 좁은 칸 위쪽에 몰려 가운데가 비었다
      const big = s.solution.slice(0, 3).every((l) => [...l].length <= 44);
      return page(
        <div style={{ height: "100%", display: "grid", gridTemplateRows: "repeat(3, 1fr)", rowGap: 0 }}>
          {s.solution.slice(0, 3).map((l, i) => (
            <div key={i} style={{ borderTop: ruleA(look, i === 0), display: "grid", gridTemplateColumns: "120px 1fr", alignItems: "center", columnGap: 24 }}>
              <p style={{ margin: 0, fontFamily: look.head, fontSize: S.hero, fontWeight: 700, lineHeight: 1, color: look.color }}>{i + 1}</p>
              <p style={{ margin: 0, fontFamily: big ? look.head : undefined, fontWeight: big ? 700 : 400, fontSize: big ? S.title : S.body, lineHeight: big ? 1.3 : 1.45, letterSpacing: big ? "-0.02em" : undefined, textWrap: "pretty" }}>{l}</p>
            </div>
          ))}
        </div>,
      );
    }
    case 4:
    case 7: {
      const rows = (n === 4 ? more.market : s.traction).map(splitLine);
      return page(
        <div style={{ height: "100%", display: "grid", gridTemplateColumns: rows.length > 3 ? "1fr 1fr" : "1fr", columnGap: 40, alignContent: "space-between" }}>
          {rows.map(([v, label], i) => (
            <div key={i} style={{ borderTop: ruleA(look, true), paddingTop: 14, display: "flex", flexDirection: rows.length > 3 ? "column" : "row", alignItems: "baseline", gap: rows.length > 3 ? 6 : 32 }}>
              <span style={{ fontFamily: look.head, fontSize: S.hero, fontWeight: 700, lineHeight: 1.15, letterSpacing: "-0.03em", color: i === 0 ? look.color : look.ink, fontVariantNumeric: "tabular-nums", minWidth: rows.length > 3 ? 0 : 330 }}>{v}</span>
              <span style={{ fontSize: S.body, lineHeight: 1.4 }}>{label}</span>
            </div>
          ))}
        </div>,
      );
    }
    case 5:
      return page(
        <div style={{ height: "100%", display: "grid", gridTemplateRows: "repeat(3, 1fr)" }}>
          {more.businessModel.map(splitLine).map(([name, price, note], i) => (
            <div key={i} style={{ borderTop: ruleA(look, true), paddingTop: 20, display: "grid", gridTemplateColumns: "190px 1fr auto", alignItems: "baseline", columnGap: 24 }}>
              <span style={{ fontSize: S.body, fontWeight: 700 }}>{name}</span>
              <span style={{ fontFamily: look.head, fontSize: S.title, fontWeight: 700, ...tight, color: i === 0 ? look.color : look.ink }}>{price}</span>
              <span style={{ fontSize: S.meta, color: soft(look.ink, 62) }}>{note}</span>
            </div>
          ))}
        </div>,
      );
    case 6: {
      const [head = [], ...rows] = more.competition;
      const cols = "200px 1fr 1fr 1fr";
      return page(
        <div style={{ position: "relative", height: "100%" }}>
          <div style={{ position: "absolute", right: 0, top: 0, width: 200, height: 64 + rows.length * 76, background: soft(look.color, 10), borderTop: `3px solid ${look.color}` }} />
          <div style={{ position: "relative", display: "grid", gridTemplateColumns: cols, alignItems: "center", height: 64, fontSize: S.meta, fontWeight: 700 }}>
            {head.map((h, i) => <span key={i} style={{ paddingLeft: i ? 20 : 0, color: i === 3 ? look.color : look.ink }}>{h}</span>)}
          </div>
          {rows.map((r, i) => (
            <div key={i} style={{ position: "relative", display: "grid", gridTemplateColumns: cols, alignItems: "center", height: 76, borderTop: ruleA(look), fontSize: S.body }}>
              {r.map((c, i) => <span key={i} style={{ paddingLeft: i ? 20 : 0, fontWeight: i === 3 ? 700 : 400, color: i === 0 ? soft(look.ink, 62) : look.ink }}>{c}</span>)}
            </div>
          ))}
        </div>,
      );
    }
    case 8:
      return page(
        <div style={{ height: "100%", display: "grid", gridTemplateColumns: "repeat(4, 1fr)", alignContent: "center" }}>
          {more.roadmap.map(splitLine).map(([when, what], i) => (
            <div key={i} style={{ borderTop: `3px solid ${i === 0 ? look.color : look.ink}`, paddingTop: 24, paddingRight: 24, position: "relative" }}>
              <span style={{ position: "absolute", left: 0, top: -9, width: 15, height: 15, borderRadius: "50%", background: i === 0 ? look.color : look.ink }} />
              <p style={{ margin: 0, fontSize: S.meta, fontWeight: 700, color: i === 0 ? look.color : look.ink }}>{when}</p>
              <p style={{ margin: "12px 0 0", fontSize: S.body, lineHeight: 1.4 }}>{what}</p>
            </div>
          ))}
        </div>,
      );
    case 9:
      return page(
        <div style={{ height: "100%", display: "grid", gridTemplateColumns: "repeat(3, 1fr)", columnGap: 32 }}>
          {profile.members.slice(0, 3).map((m, i) => (
            <div key={i} style={{ borderTop: ruleA(look, true), paddingTop: 20, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <div>
                <p style={{ margin: 0, fontFamily: look.head, fontSize: S.title, fontWeight: 700, ...tight }}>{m.name}</p>
                <p style={{ margin: "8px 0 0", fontSize: S.body }}>{m.role}</p>
                <p style={{ margin: "8px 0 0", fontSize: S.meta, color: soft(look.ink, 62) }}>{m.email}</p>
              </div>
              <span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 112, height: 112, borderRadius: "50%", background: i === 0 ? look.color : soft(look.ink, 8), color: i === 0 ? look.onColor : look.ink, fontFamily: look.head, fontSize: S.title, fontWeight: 700 }}>{initial(m.name)}</span>
            </div>
          ))}
        </div>,
      );
    default:
      return (
        <Sheet {...P} bg={look.color} color={look.onColor} font={look.body}>
          <ChromeA profile={profile} look={look} n={n} color={look.onColor} />
          <div style={{ position: "absolute", left: X, right: X, top: 148, bottom: 72, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
            <div>
              <p style={{ margin: 0, fontSize: S.meta, fontWeight: 700 }}>{deckTitles()[n - 1]}</p>
              <h2 style={{ margin: "16px 0 0", fontFamily: look.head, fontSize: S.hero, fontWeight: 700, ...tight }}>{more.ask[0]}</h2>
              <div style={{ marginTop: 28, display: "flex", flexDirection: "column", gap: 6 }}>
                {more.ask.slice(1).map((l, i) => <p key={i} style={{ margin: 0, fontSize: S.body }}>{l}</p>)}
              </div>
            </div>
            <p style={{ margin: 0, paddingTop: 20, borderTop: `1px solid ${look.onColor}`, fontSize: S.meta, display: "flex", gap: 40 }}>
              <span style={{ fontWeight: 700 }}>{profile.members[0]?.name} {profile.members[0]?.role}</span>
              <span>{profile.members[0]?.email || profile.brand.email}</span>
              <span style={{ marginLeft: "auto" }}>{profile.brand.web}</span>
            </p>
          </div>
        </Sheet>
      );
  }
}

// ---- B: 어두운 판 -------------------------------------------------------------------------------------------------------
const R = 28;

function PageB({ profile, look, n, children }: { profile: PrintProfile; look: Look; n: number; children: ReactNode }) {
  return (
    <Sheet {...P} bg={look.ink} color={look.paper} font={look.body}>
      <div style={{ position: "absolute", left: X, right: X, top: 60, display: "flex", alignItems: "center", gap: 16 }}>
        <span style={{ fontSize: S.meta, fontWeight: 700, color: look.ink, background: look.secondary, borderRadius: 99, padding: "4px 14px", fontVariantNumeric: "tabular-nums" }}>{no(n)}</span>
        <h2 style={{ margin: 0, fontFamily: look.head, fontSize: S.title, fontWeight: 700, ...tight }}>{deckTitles()[n - 1]}</h2>
      </div>
      <div style={{ position: "absolute", left: X, right: X, top: 152, bottom: 108 }}>{children}</div>
      <div style={{ position: "absolute", left: X, right: X, bottom: 48, display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: S.meta, color: soft(look.paper, 60) }}>
        <span style={{ display: "flex", alignItems: "center", gap: 10 }}><Glyph look={look} size={20} color={soft(look.paper, 60)} />{profile.brand.name}</span>
        <span>{profile.brand.web}</span>
      </div>
    </Sheet>
  );
}

const cardB = (look: Look, on = false) => ({ borderRadius: R, padding: 32, background: on ? look.color : soft(look.paper, 7), color: on ? look.onColor : look.paper }) as const;

export function DeckB(props: DeckProps) {
  const { look, n } = props;
  const profile = cleanDeck(props.profile);
  const more = moreOf(profile, props.date);
  const s = profile.story;
  const page = (children: ReactNode) => <PageB profile={profile} look={look} n={n}>{children}</PageB>;
  switch (n) {
    case 1:
      return (
        <Sheet {...P} bg={look.ink} color={look.paper} font={look.body}>
          <div data-free style={{ position: "absolute", right: -170, top: -40 }}><Glyph look={look} size={800} color={look.color} /></div>
          <div style={{ position: "absolute", left: X, top: 60, display: "flex", alignItems: "center", gap: 14, fontSize: S.body, fontWeight: 700 }}><Badge look={look} size={48} bg={look.paper} fg={look.color} />{profile.brand.name}</div>
          <div style={{ position: "absolute", left: X, width: 640, bottom: 60 }}>
            <h1 style={{ margin: 0, fontFamily: look.head, fontSize: S.hero, fontWeight: 700, ...tight, textWrap: "balance" }}>{s.oneLiner}</h1>
            <p style={{ margin: "32px 0 0", fontSize: S.meta, color: look.secondary, fontWeight: 700 }}>{t("dk.pitch", { date: more.date })}</p>
          </div>
        </Sheet>
      );
    case 2:
      return page(
        <div style={{ height: "100%", display: "grid", gridTemplateColumns: "1.1fr 1fr", gridTemplateRows: "1fr 1fr", gap: 20 }}>
          <div style={{ ...cardB(look, true), gridRow: "1 / 3", display: "flex", alignItems: "flex-end" }}>
            <p style={{ margin: 0, fontFamily: look.head, fontSize: S.title, fontWeight: 700, ...tight, textWrap: "balance" }}>{s.problem[0]}</p>
          </div>
          {s.problem.slice(1, 3).map((l, i) => <div key={i} style={{ ...cardB(look), display: "flex", alignItems: "center" }}><p style={{ margin: 0, fontSize: S.body, lineHeight: 1.45 }}>{l}</p></div>)}
        </div>,
      );
    case 3: {
      const big3 = bigSolution(s.solution);
      return page(
        <div style={{ height: "100%", display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 20 }}>
          {s.solution.slice(0, 3).map((l, i) => (
            // 숫자·줄·글을 한 덩어리로 카드 세로 가운데에 둔다(숫자 위, 글 맨 아래로 벌리면 가운데가 빈다)
            <div key={i} style={{ ...cardB(look), display: "flex", flexDirection: "column", justifyContent: "center", gap: 28 }}>
              <p style={{ margin: 0, fontFamily: look.head, fontSize: S.hero, fontWeight: 700, lineHeight: 1, color: look.secondary }}>{i + 1}</p>
              <span aria-hidden style={{ width: 48, height: 2, background: look.secondary, opacity: 0.6 }} />
              <p style={{ margin: 0, fontFamily: big3 ? look.head : undefined, fontWeight: big3 ? 700 : 400, fontSize: big3 ? S.title : S.body, lineHeight: big3 ? 1.35 : 1.45, ...(big3 ? { letterSpacing: "-0.02em" } : {}), textWrap: "pretty" }}>{l}</p>
            </div>
          ))}
        </div>,
      );
    }
    case 4: {
      const rows = more.market.map(splitLine);
      const fills = [soft(look.color, 30), look.color, look.secondary];
      return page(
        <div style={{ height: "100%", display: "grid", gridTemplateColumns: "460px 1fr", columnGap: 60, alignItems: "center" }}>
          <div aria-hidden style={{ position: "relative", width: 460, height: 460 }}>
            {[460, 300, 150].map((d, i) => <span key={i} style={{ position: "absolute", left: (460 - d) / 2, bottom: 0, width: d, height: d, borderRadius: "50%", background: fills[i] }} />)}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
            {rows.map(([v, label], i) => (
              <div key={i} style={{ display: "grid", gridTemplateColumns: "20px 1fr", columnGap: 16, alignItems: "baseline" }}>
                <span style={{ width: 16, height: 16, borderRadius: "50%", background: fills[i] }} />
                <div>
                  <p style={{ margin: 0, fontFamily: look.head, fontSize: S.title, fontWeight: 700, ...tight, fontVariantNumeric: "tabular-nums" }}>{v}</p>
                  <p style={{ margin: "4px 0 0", fontSize: S.body, color: soft(look.paper, 76) }}>{label}</p>
                </div>
              </div>
            ))}
          </div>
        </div>,
      );
    }
    case 5:
      return page(
        <div style={{ height: "100%", display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 20 }}>
          {more.businessModel.map(splitLine).map(([name, price, note], i) => (
            <div key={i} style={{ ...cardB(look, i === 0), display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <p style={{ margin: 0, fontSize: S.body, fontWeight: 700 }}>{name}</p>
              <div>
                <p style={{ margin: 0, fontFamily: look.head, fontSize: S.title, fontWeight: 700, ...tight }}>{price}</p>
                <p style={{ margin: "10px 0 0", fontSize: S.meta, opacity: 0.76 }}>{note}</p>
              </div>
            </div>
          ))}
        </div>,
      );
    case 6: {
      const [head = [], ...rows] = more.competition;
      const cols = "220px 1fr 1fr 1fr";
      const rowH = rows.length ? (460 - 72) / rows.length : 0;
      return page(
        <div style={{ position: "relative", height: "100%", borderRadius: R, background: soft(look.paper, 7), overflow: "hidden" }}>
          <div style={{ position: "absolute", right: 0, top: 0, bottom: 0, width: 336, background: look.color }} />
          <div style={{ position: "relative", display: "grid", gridTemplateColumns: cols, alignItems: "center", height: 72, padding: "0 32px", fontSize: S.meta, fontWeight: 700 }}>
            {head.map((h, i) => <span key={i} style={{ color: i === 3 ? look.onColor : soft(look.paper, 76) }}>{h}</span>)}
          </div>
          {rows.map((r, i) => (
            <div key={i} style={{ position: "relative", display: "grid", gridTemplateColumns: cols, alignItems: "center", height: rowH, padding: "0 32px", borderTop: `1px solid ${soft(look.paper, 12)}` }}>
              {r.map((c, i) => <span key={i} style={{ fontSize: S.body, fontWeight: i === 3 ? 700 : 400, color: i === 3 ? look.onColor : i === 0 ? soft(look.paper, 76) : look.paper }}>{c}</span>)}
            </div>
          ))}
        </div>,
      );
    }
    case 7:
      return page(
        <div style={{ height: "100%", display: "grid", gridTemplateColumns: "1fr 1fr", gridTemplateRows: "1fr 1fr", gap: 20 }}>
          {s.traction.map(splitLine).map(([v, label], i) => (
            <div key={i} style={{ ...cardB(look, i === 0), display: "flex", alignItems: "center", justifyContent: "space-between", gap: 24 }}>
              <span style={{ fontFamily: look.head, fontSize: S.hero, fontWeight: 700, lineHeight: 1.1, letterSpacing: "-0.03em", color: i === 0 ? look.onColor : look.secondary, fontVariantNumeric: "tabular-nums" }}>{v}</span>
              <span style={{ fontSize: S.body, lineHeight: 1.4, textAlign: "right", maxWidth: 190 }}>{label}</span>
            </div>
          ))}
        </div>,
      );
    case 8:
      return page(
        <div style={{ height: "100%", display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 20, alignItems: "stretch" }}>
          {more.roadmap.map(splitLine).map(([when, what], i) => (
            <div key={i} style={{ ...cardB(look, i === 0), display: "flex", flexDirection: "column", justifyContent: "space-between", marginTop: i * 36, marginBottom: (3 - i) * 36 }}>
              <p style={{ margin: 0, fontSize: S.meta, fontWeight: 700, color: i === 0 ? look.onColor : look.secondary }}>{when}</p>
              <p style={{ margin: 0, fontSize: S.body, lineHeight: 1.4 }}>{what}</p>
            </div>
          ))}
        </div>,
      );
    case 9:
      return page(
        <div style={{ height: "100%", display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 20 }}>
          {profile.members.slice(0, 3).map((m, i) => (
            <div key={i} style={{ ...cardB(look), display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
              <span style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 112, height: 112, borderRadius: "50%", background: i === 0 ? look.color : look.secondary, color: i === 0 ? look.onColor : look.ink, fontFamily: look.head, fontSize: S.title, fontWeight: 700 }}>{initial(m.name)}</span>
              <div>
                <p style={{ margin: 0, fontFamily: look.head, fontSize: S.title, fontWeight: 700, ...tight }}>{m.name}</p>
                <p style={{ margin: "6px 0 0", fontSize: S.body }}>{m.role}</p>
                <p style={{ margin: "6px 0 0", fontSize: S.meta, color: soft(look.paper, 60) }}>{m.email}</p>
              </div>
            </div>
          ))}
        </div>,
      );
    default:
      return (
        <Sheet {...P} bg={look.ink} color={look.paper} font={look.body}>
          <div data-free style={{ position: "absolute", left: -220, bottom: -300 }}><Glyph look={look} size={700} color={soft(look.color, 45)} /></div>
          <div style={{ position: "absolute", left: X, right: X, top: 60, bottom: 60, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center" }}>
            <span style={{ fontSize: S.meta, fontWeight: 700, color: look.ink, background: look.secondary, borderRadius: 99, padding: "4px 14px" }}>{deckTitles()[n - 1]}</span>
            <h2 style={{ margin: "28px 0 0", fontFamily: look.head, fontSize: S.hero, fontWeight: 700, ...tight }}>{more.ask[0]}</h2>
            <div style={{ marginTop: 24, display: "flex", flexDirection: "column", gap: 6 }}>
              {more.ask.slice(1).map((l, i) => <p key={i} style={{ margin: 0, fontSize: S.body, color: soft(look.paper, 76) }}>{l}</p>)}
            </div>
            <p style={{ margin: "48px 0 0", fontSize: S.meta, display: "flex", gap: 12, alignItems: "center", background: look.color, color: look.onColor, borderRadius: 99, padding: "12px 24px", fontWeight: 700 }}>
              {profile.members[0]?.name} {profile.members[0]?.role} · {profile.members[0]?.email || profile.brand.email}
            </p>
          </div>
        </Sheet>
      );
  }
}
