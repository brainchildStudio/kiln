// 전단(A4)·포스터(A3, A2 는 같은 판을 141% 로) 2안. 주색 색면과 큰 글자 하나(사진 쪽 안은 사진 자산이 없어 옮기지 않았다).
// 큰 글·기간·덧붙임은 이 작업물만의 칸(news)이고, 나머지(이름·메뉴·주소·시간·전화)는 프로필에서 온다.
import { PAPER, mm, pt, sheetPx, soft, type Look, type News, type Paper, type PrintProfile } from "./units";
import { Glyph, Sheet } from "./parts";

type FlyerProps = { profile: PrintProfile; look: Look; news: News };

const headlineOf = (news: News) => news.headline.split("\n");
const placeLine = (p: PrintProfile) => [p.place.address, p.place.hours, p.place.phone].filter(Boolean);

/** 전단 아래의 메뉴 셋 */
function Picks({ profile, look, line }: { profile: PrintProfile; look: Look; line: string }) {
  return (
    <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gridTemplateColumns: "repeat(3, 1fr)", columnGap: mm(7) }}>
      {profile.offers.slice(1, 4).map((o, i) => (
        <li key={i} style={{ borderTop: `1px solid ${line}`, paddingTop: mm(3) }}>
          <p style={{ margin: 0, fontFamily: look.head, fontSize: pt(11), fontWeight: 700, lineHeight: 1.3 }}>{o.name}</p>
          <p style={{ margin: `${mm(1)}px 0 0`, fontSize: pt(8), opacity: 0.7 }}>{o.desc}</p>
          <p style={{ margin: `${mm(2)}px 0 0`, fontSize: pt(11), fontVariantNumeric: "tabular-nums" }}>{o.price}</p>
        </li>
      ))}
    </ul>
  );
}

// ---- B: 색면과 큰 글자 ---------------------------------------------------------------------------------------------------
export function FlyerB({ profile, look, news }: FlyerProps) {
  const P = sheetPx(PAPER.a4);
  const side = mm(16);
  const panel = mm(92);
  return (
    <Sheet {...P} bg={look.color} color={look.onColor} font={look.body}>
      <div data-free style={{ position: "absolute", right: -mm(58), top: -mm(40) }}><Glyph look={look} size={mm(200)} color={look.secondary} /></div>
      <div style={{ position: "absolute", left: side, right: side, top: mm(16), display: "flex", alignItems: "center", gap: mm(3), fontSize: pt(8), fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase" }}>
        <Glyph look={look} size={mm(6)} color={look.onColor} />{profile.brand.nameEn || profile.brand.name}
      </div>
      <div style={{ position: "absolute", left: side, right: side, bottom: panel + mm(14) }}>
        <p style={{ margin: 0, fontSize: pt(11), fontWeight: 700, letterSpacing: "0.04em" }}>{news.kicker}</p>
        <h1 style={{ margin: `${mm(5)}px 0 0`, fontFamily: look.head, fontSize: pt(46), fontWeight: 700, lineHeight: 1.18, letterSpacing: "-0.03em" }}>
          {headlineOf(news).map((l, i) => <span key={i} style={{ display: "block" }}>{l}</span>)}
        </h1>
      </div>
      <div style={{ position: "absolute", left: -P.bleed, right: -P.bleed, bottom: -P.bleed, height: panel + P.bleed, background: look.paper, color: look.ink }}>
        <div style={{ position: "absolute", left: P.bleed + side, right: P.bleed + side, top: mm(11), bottom: P.bleed + mm(14), display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: mm(6) }}>
            <span style={{ fontFamily: look.head, fontSize: pt(11), fontWeight: 700 }}>{news.period}</span>
            <span style={{ fontSize: pt(8), color: soft(look.ink, 70) }}>{news.note}</span>
          </div>
          <Picks profile={profile} look={look} line={look.ink} />
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: mm(6), fontSize: pt(8) }}>
            <span style={{ fontFamily: look.head, fontSize: pt(11), fontWeight: 700 }}>{profile.brand.name}</span>
            <span style={{ color: soft(look.ink, 70), textAlign: "right" }}>{placeLine(profile).join("  ·  ")}</span>
          </div>
        </div>
      </div>
    </Sheet>
  );
}

export function PosterB({ profile, look, news, paper = PAPER.a3 }: FlyerProps & { paper?: Paper }) {
  const P = sheetPx(paper);
  const u = paper.w / PAPER.a3.w;
  const side = mm(22 * u);
  const ring = mm(250 * u);
  return (
    <Sheet {...P} bg={look.color} color={look.onColor} font={look.body}>
      <div data-free style={{ position: "absolute", left: (P.w - ring) / 2, top: mm(46 * u) }}><Glyph look={look} size={ring} color={look.secondary} /></div>
      <div style={{ position: "absolute", left: side, right: side, top: mm(20 * u), display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: pt(13 * u), fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase" }}>
        <span>{profile.brand.nameEn || profile.brand.name}</span>
        <span style={{ letterSpacing: "0.04em" }}>{news.kicker}</span>
      </div>
      <div style={{ position: "absolute", left: side, right: side, bottom: mm(20 * u) }}>
        <h1 style={{ margin: 0, fontFamily: look.head, fontSize: pt(64 * u), fontWeight: 700, lineHeight: 1.2, letterSpacing: "-0.03em" }}>
          {headlineOf(news).map((l, i) => <span key={i} style={{ display: "block" }}>{l}</span>)}
        </h1>
        <div style={{ marginTop: mm(12 * u), display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: mm(10 * u), borderTop: `${mm(0.6 * u)}px solid ${look.onColor}`, paddingTop: mm(7 * u) }}>
          <div>
            <p style={{ margin: 0, fontFamily: look.head, fontSize: pt(22 * u), fontWeight: 700, lineHeight: 1.3 }}>{news.period}</p>
            <p style={{ margin: `${mm(2 * u)}px 0 0`, fontSize: pt(13 * u) }}>{[profile.brand.name, profile.place.address].filter(Boolean).join(" · ")}</p>
          </div>
          <p style={{ margin: 0, fontSize: pt(13 * u), textAlign: "right" }}>{[profile.place.hours, profile.place.phone].filter(Boolean).map((l) => <span key={l} style={{ display: "block" }}>{l}</span>)}</p>
        </div>
      </div>
    </Sheet>
  );
}
