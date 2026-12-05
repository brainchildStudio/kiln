// 명함 2안. 90 x 50 mm(작업 92 x 52). A: 글자만으로 짠 조용한 명함, B: 색면과 큰 심볼.
// 글은 프로필(이름·주소·전화·웹)과 사람 한 명에서 온다. 글자 크기는 13pt·6.5pt 와 큰 이름 한 단계뿐이다.
import { PAPER, mm, pt, sheetPx, soft, stepOf, type Look, type PrintMember, type PrintProfile } from "./units";
import { Badge, Glyph, Sheet } from "./parts";

type CardProps = { profile: PrintProfile; look: Look; person: PrintMember };
const P = sheetPx(PAPER.card);
const M = mm(6);
const SMALL = pt(6.5);
const NAME = pt(13);

/** 가게면 주소, 팀이면 웹 주소를 먼저 */
const placeLines = (p: PrintProfile) => (p.kind === "shop" ? [p.place.address, p.place.phone] : [p.brand.web, p.place.address]).filter(Boolean);
const personLines = (m: PrintMember, p: PrintProfile) => [m.phone, m.email || p.brand.email].filter(Boolean);
const wordSize = (name: string) => stepOf(name, [[7, pt(22)], [12, pt(17)]], pt(13));

function Lines({ lines, color }: { lines: string[]; color: string }) {
  return (
    <p style={{ margin: 0, fontSize: SMALL, lineHeight: 1.55, color }}>
      {lines.map((l) => <span key={l} style={{ display: "block", textWrap: "balance" }}>{l}</span>)}
    </p>
  );
}

function Person({ person, look, color }: { person: PrintMember; look: Look; color: string }) {
  return (
    <div>
      <p style={{ margin: 0, fontFamily: look.head, fontSize: NAME, fontWeight: 700, lineHeight: 1.2, letterSpacing: "-0.01em" }}>{person.name}</p>
      <p style={{ margin: `${mm(1.2)}px 0 0`, fontSize: SMALL, color }}>{person.role}</p>
    </div>
  );
}

// ---- A: 타이포 -------------------------------------------------------------------------------------------------------
export function CardAFront({ profile, look, person }: CardProps) {
  return (
    <Sheet {...P} bg={look.paper} color={look.ink} font={look.body}>
      <div style={{ position: "absolute", inset: M, display: "grid", gridTemplateColumns: `minmax(${mm(42)}px, max-content) 1fr`, gridTemplateRows: "1fr auto", columnGap: mm(4) }}>
        <Person person={person} look={look} color={soft(look.ink, 62)} />
        <Glyph look={look} size={mm(5.5)} color={look.color} style={{ justifySelf: "end" }} />
        <div style={{ alignSelf: "end" }}><Lines lines={personLines(person, profile)} color={look.ink} /></div>
        <div style={{ alignSelf: "end" }}>
          <p style={{ margin: 0, fontSize: SMALL, fontWeight: 700, lineHeight: 1.55, textWrap: "balance" }}>{profile.brand.name}</p>
          <Lines lines={placeLines(profile)} color={soft(look.ink, 62)} />
        </div>
      </div>
    </Sheet>
  );
}

export function CardABack({ profile, look }: CardProps) {
  const name = profile.brand.name;
  return (
    <Sheet {...P} bg={look.ink} color={look.paper} font={look.body}>
      <div style={{ position: "absolute", inset: M, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: mm(4) }}>
          <p style={{ margin: 0, fontSize: SMALL, lineHeight: 1.55, color: soft(look.paper, 70), maxWidth: mm(46) }}>{profile.brand.tagline}</p>
          <Glyph look={look} size={mm(5.5)} color={look.color} />
        </div>
        <div>
          <p style={{ margin: 0, fontFamily: look.head, fontSize: wordSize(name), fontWeight: 700, lineHeight: 1.2, letterSpacing: "-0.02em", textWrap: "balance" }}>{name}</p>
          <p style={{ margin: `${mm(1.6)}px 0 0`, fontSize: SMALL, letterSpacing: "0.14em", textTransform: "uppercase", color: soft(look.paper, 70) }}>{profile.brand.nameEn}</p>
        </div>
      </div>
    </Sheet>
  );
}

// ---- B: 색면과 심볼 ---------------------------------------------------------------------------------------------------
export function CardBFront({ profile, look }: CardProps) {
  const name = profile.brand.name;
  return (
    <Sheet {...P} bg={look.color} color={look.onColor} font={look.body}>
      <div data-free style={{ position: "absolute", right: -mm(13), top: -mm(9), opacity: 0.9 }}>
        <Glyph look={look} size={mm(58)} color={look.secondary} />
      </div>
      <div style={{ position: "absolute", left: M, bottom: M, width: mm(50) }}>
        <p style={{ margin: 0, fontFamily: look.head, fontSize: wordSize(name), fontWeight: 700, lineHeight: 1.2, letterSpacing: "-0.02em", textWrap: "balance" }}>{name}</p>
        <p style={{ margin: `${mm(1.6)}px 0 0`, fontSize: SMALL, letterSpacing: "0.14em", textTransform: "uppercase" }}>{profile.brand.nameEn}</p>
      </div>
    </Sheet>
  );
}

export function CardBBack({ profile, look, person }: CardProps) {
  const band = mm(26);
  return (
    <Sheet {...P} bg={look.paper} color={look.ink} font={look.body}>
      <div style={{ position: "absolute", right: -P.bleed, top: -P.bleed, bottom: -P.bleed, width: band + P.bleed, background: look.color, display: "flex", alignItems: "center", justifyContent: "center", paddingRight: P.bleed }}>
        <Badge look={look} size={mm(14)} bg={look.paper} fg={look.color} />
      </div>
      <div style={{ position: "absolute", left: M, top: M, bottom: M, width: P.w - band - M - mm(5), display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
        <Person person={person} look={look} color={soft(look.ink, 62)} />
        <div>
          <Lines lines={personLines(person, profile)} color={look.ink} />
          <div style={{ height: mm(1.6) }} />
          <Lines lines={placeLines(profile)} color={soft(look.ink, 62)} />
        </div>
      </div>
    </Sheet>
  );
}
