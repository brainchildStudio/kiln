import { getLang, t } from "../../i18n";
// SNS 카드 그림(4:5, 1080x1350). 팀 스튜디오(d13e689)의 render/sns-cards.tsx 를 옮겼다. 시작 카드·크기 값은 ../apply.ts.
// 글·바탕은 카드 값(SnsCardData)이 정하고, 이름·색·사람들만 프로필에서 읽는다. 로고 자리는 이름 글자로 두었다(로고 자산은 추후 직접 제작).
import type { CSSProperties, ReactNode } from "react";
import type { PersonInfo, TeamInfo } from "./types";
import type { SnsBg, SnsCardData, SnsCardKind } from "../model";
import { FONT, RED, onAccent, tint } from "./color";

export const SNS_W = 1080;
export const SNS_H = 1350;

/** 빈 칸. 미리보기에서만 빨간 점선으로 두르고 이 글자를 보인다(내보낸 그림에는 없다) */
export const emptyHint = () => t("sc.empty");

/** 글 한 줄. 비어 있어 자리표시를 보이는 줄은 미리보기에서만 빨간 점선 */
function Line({ text, preview, style, as: Tag = "p" }: { text: string; preview: boolean; style?: CSSProperties; as?: "p" | "span" | "div" | "h1" | "h2" | "h3" }) {
  const mark = preview && text === emptyHint() ? { outline: `2px dashed ${RED}`, outlineOffset: 3, color: RED } : undefined;
  return <Tag style={{ ...style, ...mark }}>{text}</Tag>;
}

/** 로고 자리: 이름 글자. 로고 자산이 생기면 여기를 바꾼다 */
function Wordmark({ team, color }: { team: TeamInfo; color: string }) {
  return <span style={{ fontSize: 34, fontWeight: 800, letterSpacing: "-0.03em", lineHeight: 1, color }}>{(team.nameEn || team.name).trim()}</span>;
}

/** 이름 뒤 은/는. 받침이 있으면 「은」(영문·숫자는 「는」) */
const eunNeun = (name: string) => {
  const c = name.trim().slice(-1).charCodeAt(0) - 0xac00;
  return c >= 0 && c <= 11171 && c % 28 ? "은" : "는";
};

const big: CSSProperties = { fontSize: 66, fontWeight: 800, lineHeight: 1.28, letterSpacing: "-0.035em", wordBreak: "keep-all" };
const body: CSSProperties = { fontSize: 34, lineHeight: 1.6, wordBreak: "keep-all" };

/** 바탕 값 → 바탕색·글자색·로고를 어두운 쪽으로 볼지 */
function paint(bg: SnsBg, accent: string) {
  if (bg === "accent") {
    const fg = onAccent(accent);
    return { bg: accent, color: fg, dark: fg === "#fff" };
  }
  if (bg === "tint") return { bg: tint(accent, 0.08), color: "#0a0a0a", dark: false };
  if (bg === "dark") return { bg: "#0a0a0a", color: "#fff", dark: true };
  return { bg: "#fff", color: "#0a0a0a", dark: false };
}

function Frame({ team, n, total, p, label, children }: { team: TeamInfo; n: number; total: number; p: ReturnType<typeof paint>; label?: string; children: ReactNode }) {
  const onAcc = p.bg === team.accent;
  return (
    <div data-sheet style={{ position: "relative", width: SNS_W, height: SNS_H }}>
    <div data-safe style={{ position: "absolute", inset: 56, pointerEvents: "none" }} />
    <div style={{ width: SNS_W, height: SNS_H, background: p.bg, color: p.color, fontFamily: FONT, padding: "88px 96px", display: "flex", flexDirection: "column", position: "relative", overflow: "hidden" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <Wordmark team={team} color={p.color} />
        <span style={{ fontSize: 26, fontWeight: 600, opacity: 0.55 }}>
          {n} / {total}
        </span>
      </div>
      {label && (
        <div style={{ marginTop: 96, display: "inline-flex", alignItems: "center", gap: 14, fontSize: 30, fontWeight: 700, color: p.dark || onAcc ? p.color : team.accent }}>
          <span style={{ width: 12, height: 36, background: onAcc ? p.color : team.accent }} />
          {label}
        </div>
      )}
      {children}
    </div>
    </div>
  );
}

const nonEmpty = (lines: string[]) => lines.map((l) => l.trim()).filter(Boolean);

/** 카드 한 장. preview 면 「확인 필요」 줄에 빨간 점선(저장 이미지에는 없다) */
const AVATAR_COLORS = ["#6d28d9", "#2563eb", "#0d9488", "#12a150", "#f5b800", "#ff6a00", "#ff1715", "#18181b"];

/** 둥근 아바타. 그림이 없으면 이름 첫 글자를 이름마다 정해진 색 원에 */
function PersonAvatar({ name, size }: { name: string; size: number }) {
  let h = 0;
  for (const ch of name.trim().toLowerCase()) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return (
    <span aria-hidden style={{ display: "flex", flexShrink: 0, alignItems: "center", justifyContent: "center", width: size, height: size, borderRadius: "50%", fontSize: size * 0.35, fontWeight: 600, color: "#fff", backgroundColor: AVATAR_COLORS[h % AVATAR_COLORS.length] }}>
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

type Examples = Partial<Record<SnsCardKind, string[]>>;

/** 비어 있는 줄. 예시 글(examples)이 있으면 그 줄은 화면에서만 예시로 보이고(흐리게), 없으면 미리보기는 빨간 자리표시, 저장 이미지(preview=false)는 비워 둔다. 예시는 저장 값에 들어가지 않는다 */
function resolveLines(card: SnsCardData, preview: boolean, examples?: Examples): { lines: string[]; ghost: Set<number> } {
  const ghost = new Set<number>();
  const sample = examples?.[card.kind];
  const lines = card.lines.map((l, i) => {
    if (l.trim()) return l;
    if (sample?.[i]) {
      ghost.add(i);
      return sample[i];
    }
    return preview ? emptyHint() : "";
  });
  return { lines, ghost };
}

export function SnsCard({ card: raw, n, total, team, people, preview, examples }: { card: SnsCardData; n: number; total: number; team: TeamInfo; people: [string, PersonInfo][]; preview: boolean; examples?: Examples }) {
  const { lines: resolved, ghost } = resolveLines(raw, preview, examples);
  const card = { ...raw, lines: resolved };
  const hole = preview ? emptyHint() : "";
  const dim = (i: number): CSSProperties => (ghost.has(i) ? { opacity: 0.55 } : {});
  const p = paint(card.bg, team.accent);
  const onAcc = card.bg === "accent";
  const fg = onAccent(team.accent);
  const first = (card.lines[0] ?? "").trim() || hole;
  const frame = { team, n, total, p };
  if (card.kind === "cover") {
    return (
      <Frame {...frame}>
        <Line text={first} preview={preview} as="h1" style={{ ...big, fontSize: 78, marginTop: "auto", ...dim(0) }} />
        <div style={{ marginTop: 72, display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 30, fontWeight: 700 }}>
          <span>{team.name}</span>
          <span style={{ opacity: 0.75 }}>{t("sc.swipe")}</span>
        </div>
      </Frame>
    );
  }
  if (card.kind === "problem") {
    const rest = card.lines.slice(1).map((l, j) => [l.trim(), j + 1] as const).filter(([l]) => l).slice(0, 2);
    return (
      <Frame {...frame} label={t("sc.problem")}>
        <Line text={first} preview={preview} as="h2" style={{ ...big, marginTop: 40, ...dim(0) }} />
        <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 28 }}>
          {rest.map(([l, at]) => (
            <div key={at} style={{ borderTop: `2px solid ${p.dark ? "rgba(255,255,255,0.2)" : "#e4e4e7"}`, paddingTop: 28 }}>
              <Line text={l} preview={preview} style={{ ...body, color: p.dark ? "rgba(255,255,255,0.78)" : "#3f3f46", ...dim(at) }} />
            </div>
          ))}
        </div>
      </Frame>
    );
  }
  if (card.kind === "solve") {
    const items = card.lines.slice(0, 3).map((l) => l.trim() || hole);
    while (items.length < 3) items.push(hole);
    return (
      <Frame {...frame} label={t("sc.solve", { team: team.name, p: getLang() === "ko" ? eunNeun(team.name) : "" })}>
        <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 28 }}>
          {items.map((l, j) => (
            <div key={j} style={{ display: "flex", gap: 28, alignItems: "flex-start", background: "#fff", borderRadius: 32, padding: "40px 44px", color: "#0a0a0a" }}>
              <span style={{ flexShrink: 0, width: 64, height: 64, borderRadius: 20, background: onAcc ? "#0a0a0a" : team.accent, color: onAcc ? "#fff" : fg, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 32, fontWeight: 800 }}>{j + 1}</span>
              <Line text={l} preview={preview} style={{ ...body, fontSize: 32, fontWeight: 600, ...dim(j) }} />
            </div>
          ))}
        </div>
      </Frame>
    );
  }
  if (card.kind === "done") {
    const lines = card.lines.map((l, i) => [l.trim(), i] as const).filter(([l]) => l).slice(0, 3);
    if (!lines.length) lines.push([hole, -1]);
    return (
      <Frame {...frame} label={t("smk.done")}>
        <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 44 }}>
          {lines.map(([l, at], j) => (
            <div key={j} style={{ display: "flex", gap: 24 }}>
              <span style={{ marginTop: 22, width: 14, height: 14, borderRadius: 999, background: onAcc ? p.color : team.accent, flexShrink: 0 }} />
              <Line text={l} preview={preview} style={{ ...body, fontSize: 38, fontWeight: 600, ...dim(at) }} />
            </div>
          ))}
        </div>
      </Frame>
    );
  }
  if (card.kind === "people") {
    // 사람이 없으면 브랜드 이름 하나를 사람 자리에 보여 준다
    const shown: [string, PersonInfo][] = people.length ? people.slice(0, 6) : [["brand", { name: team.name }]];
    return (
      <Frame {...frame} label={t("ex.people")}>
        <Line text={first} preview={preview} as="h2" style={{ ...big, marginTop: 40, ...dim(0) }} />
        <div style={{ marginTop: "auto", display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "56px 32px" }}>
          {shown.map(([k, person]) => (
            <div key={k} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18, textAlign: "center" }}>
              <PersonAvatar name={person.name} size={160} />
              <div style={{ fontSize: 34, fontWeight: 800 }}>{person.name}</div>
              <div style={{ marginTop: -8, fontSize: 26, opacity: 0.6 }}>{person.role || t("sc.member")}</div>
            </div>
          ))}
        </div>
      </Frame>
    );
  }
  const contact = nonEmpty(card.lines);
  const pill = onAcc ? { background: fg, color: team.accent } : { background: team.accent, color: fg };
  return (
    <Frame {...frame}>
      <h2 style={{ ...big, fontSize: 84, marginTop: "auto" }}>{t("sc.more")}</h2>
      <div style={{ marginTop: 56, display: "flex", flexDirection: "column", gap: 18 }}>
        {contact.length ? contact.map((c) => <span key={c} style={{ fontSize: 44, fontWeight: 700 }}>{c}</span>) : preview ? <Line text={emptyHint()} preview style={{ fontSize: 44, fontWeight: 700 }} /> : null}
      </div>
      <div style={{ marginTop: 72, display: "inline-flex", alignSelf: "flex-start", padding: "24px 40px", borderRadius: 999, fontSize: 32, fontWeight: 800, ...pill }}>{t("sc.follow")}</div>
    </Frame>
  );
}
