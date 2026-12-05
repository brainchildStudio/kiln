// 인쇄물 공용 조각: 종이 한 장(재단 여백, 재단선, 안전 영역), 마크 변형 둘. 팀 스튜디오(d13e689)에서 옮겨 Tailwind 클래스를 인라인 스타일로, 로고 샘플을 도형 마크로 바꿨다.
import { useContext, type CSSProperties, type ReactNode } from "react";
import { Badge as ShapeBadge, Glyph as ShapeGlyph } from "../shapes";
import type { Look } from "./units";
import { useGuides } from "./fit";
import { SheetMode } from "./sheet-mode";

/** 종이 한 장. 크기는 px(96dpi 실제 크기). 자식은 재단선 안쪽(0,0 = 재단 모서리) 좌표로 놓고, 재단 여백까지 채울 것은 -bleed 로 뺀다.
 *  평소에는 재단한 모습으로 보이고, 가이드를 켜면 재단 여백까지 펴서 재단선·안전 영역 선을 그린다 */
export function Sheet({ w, h, bleed, safe, bg, color, font, children }: { w: number; h: number; bleed: number; safe: number; bg: string; color: string; font: string; children: ReactNode }) {
  const mode = useContext(SheetMode);
  const guides = useGuides();
  const crop = mode === "crop";
  const flat = mode === "bleed" || crop;
  const outerW = crop ? w : w + bleed * 2;
  const outerH = crop ? h : h + bleed * 2;
  // 인쇄·PNG 에서는 재단 여백 바깥을 자르지 않고(bleed) 또는 재단한 크기로 자른다(crop)
  const shift = crop ? -bleed : 0;
  return (
    <div data-sheet style={{ position: "relative", width: outerW, height: outerH, flexShrink: 0, overflow: crop ? "hidden" : undefined }}>
      {!guides && !flat && <div style={{ position: "absolute", inset: bleed, boxShadow: "0 1px 2px rgb(0 0 0 / 8%), 0 12px 32px rgb(0 0 0 / 10%)" }} />}
      <div style={{ position: "absolute", left: shift, top: shift, width: w + bleed * 2, height: h + bleed * 2, overflow: "hidden", background: bg, clipPath: guides || flat ? undefined : `inset(${bleed}px)` }}>
        <div style={{ position: "absolute", left: bleed, top: bleed, width: w, height: h, color, fontFamily: font, wordBreak: "keep-all", overflowWrap: "anywhere", lineHeight: 1.4, textAlign: "left" }}>{children}</div>
      </div>
      {guides && !flat && <div style={{ position: "absolute", pointerEvents: "none", border: "1px solid #e5484d", inset: bleed }} />}
      <div data-safe style={{ position: "absolute", pointerEvents: "none", inset: (crop ? 0 : bleed) + safe, ...(guides && !flat ? { border: "1px dashed #3b82f6" } : {}) }} />
    </div>
  );
}

/** 마크 변형 1: 심볼만, 아무 색으로 */
export function Glyph({ look, size, color, style }: { look: Look; size: number; color: string; style?: CSSProperties }) {
  return <ShapeGlyph mark={look.mark} size={size} color={color} style={style} />;
}

/** 마크 변형 2: 둥근 바탕 위 심볼 */
export function Badge({ look, size, bg, fg }: { look: Look; size: number; bg?: string; fg?: string }) {
  return <ShapeBadge mark={look.mark} size={size} bg={bg ?? look.color} fg={fg ?? look.onColor} />;
}
