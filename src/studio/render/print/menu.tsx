import { t } from "../../../i18n";
// 메뉴판 2안. A4 210 x 297 mm(A3 는 같은 판을 141% 로). 글만으로 짠 메뉴판 하나(사진이 이끄는 안은 사진 자산이 없어 옮기지 않았다).
// 메뉴 수에 따라 틀이 정해 둔 단계로만 바뀐다(한 단 -> 두 단 -> 두 쪽). 글자를 줄여서 욱여넣지 않는다.
import type { ReactNode } from "react";
import { PAPER, menuBPages, mm, pt, sheetPx, soft, stepOf, type Look, type PrintOffer, type PrintProfile, type Paper } from "./units";
import { Glyph, Sheet } from "./parts";

/** paper: A3 는 A4 판을 141% 로 키워 쓰니, 재단 여백이 3mm 가 되게 이 판의 여백만 줄여 받는다 */
type MenuProps = { profile: PrintProfile; look: Look; paper?: Paper };
const LABEL = pt(7);
const BODY = pt(8.5);

/** 주소·시간·전화 세 칸 */
function Info({ profile, look, color }: { profile: PrintProfile; look: Look; color: string }) {
  const rows: [string, string][] = [[t("sb.address"), profile.place.address], [t("sb.hours"), profile.place.hours], [t("sb.phone"), profile.place.phone]];
  return (
    <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1.3fr 1fr", columnGap: mm(8) }}>
      {rows.filter(([, v]) => v).map(([k, v]) => (
        <div key={k}>
          <p style={{ margin: 0, fontSize: LABEL, fontWeight: 700, letterSpacing: "0.08em", color: look.color }}>{k}</p>
          <p style={{ margin: `${mm(1)}px 0 0`, fontSize: BODY, lineHeight: 1.5, color, textWrap: "balance" }}>{v}</p>
        </div>
      ))}
    </div>
  );
}

const halves = <T,>(list: T[]): [T[], T[]] => {
  const k = Math.ceil(list.length / 2);
  return [list.slice(0, k), list.slice(k)];
};

/** 쪽 머리: 왼쪽 작은 이름, 오른쪽 쪽 번호 */
function PageHead({ left, right, look }: { left: ReactNode; right: string; look: Look }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: LABEL, fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase" }}>
      <span style={{ display: "flex", alignItems: "center", gap: mm(2.4) }}>{left}</span>
      <span style={{ color: look.color }}>{right}</span>
    </div>
  );
}

// ---- B: 글만으로 짠 메뉴판 ---------------------------------------------------------------------------------------------
const B_SIDE = mm(18);

function ItemB({ o, n, look, dense }: { o: PrintOffer; n: number; look: Look; dense: boolean }) {
  const size = dense ? pt(11) : pt(14);
  return (
    <li style={{ display: "grid", gridTemplateColumns: `${mm(dense ? 7 : 10)}px 1fr`, alignItems: "baseline", padding: `${mm(dense ? 2.6 : 3.6)}px 0` }}>
      <span style={{ fontSize: LABEL, fontWeight: 700, color: look.color, fontVariantNumeric: "tabular-nums" }}>{String(n).padStart(2, "0")}</span>
      <div>
        <div style={{ display: "flex", alignItems: "baseline", gap: mm(2) }}>
          <span style={{ fontFamily: look.head, fontSize: size, fontWeight: 700, lineHeight: 1.3, minWidth: 0 }}>{o.name}</span>
          <span aria-hidden style={{ flex: 1, minWidth: mm(6), borderBottom: `1px dotted ${soft(look.ink, 40)}`, transform: `translateY(-${mm(1)}px)` }} />
          <span style={{ fontFamily: look.head, fontSize: size, lineHeight: 1.3, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap", flexShrink: 0 }}>{o.price}</span>
        </div>
        {o.desc && <p style={{ margin: `${mm(0.6)}px 0 0`, fontSize: BODY, color: soft(look.ink, 62) }}>{o.desc}</p>}
      </div>
    </li>
  );
}

export function MenuB({ profile, look, paper = PAPER.a4, page = 1 }: MenuProps & { page?: 1 | 2 }) {
  const P = sheetPx(paper);
  const all = profile.offers;
  const two = menuBPages(all.length) === 2;
  const cut = two ? Math.ceil(all.length / 2) : all.length;
  const offers = page === 1 ? all.slice(0, cut) : all.slice(cut);
  const base = page === 1 ? 0 : cut;
  const dense = all.length > 9;
  const cols = dense ? halves(offers) : [offers];
  const name = profile.brand.name;
  return (
    <Sheet {...P} bg={look.paper} color={look.ink} font={look.body}>
      <div style={{ position: "absolute", left: B_SIDE, right: B_SIDE, top: mm(18), bottom: mm(16), display: "flex", flexDirection: "column", justifyContent: "space-between", gap: mm(8) }}>
        <div>
          <PageHead look={look} left={<><Glyph look={look} size={mm(4.4)} color={look.color} />{profile.brand.nameEn || "Menu"}</>} right={two ? `${page} / 2` : "Menu"} />
          {page === 1 && (
            <div style={{ marginTop: mm(dense ? 12 : 20) }}>
              <h1 style={{ margin: 0, fontFamily: look.head, fontSize: stepOf(name, [[8, pt(44)]], pt(30)), fontWeight: 700, lineHeight: 1.15, letterSpacing: "-0.03em", textWrap: "balance" }}>{name}</h1>
              <p style={{ margin: `${mm(4)}px 0 0`, fontSize: BODY, color: soft(look.ink, 62) }}>{profile.brand.tagline}</p>
            </div>
          )}
          <div style={{ marginTop: mm(page === 1 ? (dense ? 9 : 14) : 10), borderTop: `${mm(0.6)}px solid ${look.ink}`, paddingTop: mm(dense ? 3 : 4), display: "grid", gridTemplateColumns: cols.length === 2 ? "1fr 1fr" : "1fr", columnGap: mm(12), alignItems: "start" }}>
            {cols.map((col, c) => (
              <ul key={c} style={{ margin: 0, padding: 0, listStyle: "none" }}>
                {col.map((o, i) => <ItemB key={i} o={o} n={base + (c === 0 ? 0 : cols[0].length) + i + 1} look={look} dense={dense} />)}
              </ul>
            ))}
          </div>
        </div>
        <div style={{ borderTop: `1px solid ${soft(look.ink, 22)}`, paddingTop: mm(5) }}>
          <Info profile={profile} look={look} color={look.ink} />
        </div>
      </div>
    </Sheet>
  );
}
