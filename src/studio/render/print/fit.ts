// 글자 넘침을 DOM 으로 잰다. 시안 한 장(data-sheet) 안의 모든 글자 조각이 안전 영역(data-safe) 안에 있는지,
// 잘린 칸(overflow 로 가려진 글)이 있는지, 가장 작은 글자가 몇 pt 인지 본다. 큰 장식 글자(data-free)는 재지 않는다.
import { createContext, useContext, useEffect, useState, type RefObject } from "react";
import { MIN_PT } from "./units";

export type Fit = { out: number; cut: number; minPt: number; sheets: number };

export function measureFit(root: HTMLElement): Fit {
  const fit: Fit = { out: 0, cut: 0, minPt: Infinity, sheets: 0 };
  for (const sheet of root.querySelectorAll<HTMLElement>("[data-sheet]")) {
    const safeEl = sheet.querySelector<HTMLElement>(":scope > [data-safe]");
    if (!safeEl) continue;
    fit.sheets += 1;
    const s = safeEl.getBoundingClientRect();
    const k = s.width / Math.max(1, safeEl.offsetWidth);
    const tol = 0.75 * k;
    const walker = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      if (!el || !n.textContent?.trim() || el.closest("[data-free]")) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || cs.display === "none") continue;
      fit.minPt = Math.min(fit.minPt, (parseFloat(cs.fontSize) * 72) / 96);
      const range = document.createRange();
      range.selectNodeContents(n);
      const bad = [...range.getClientRects()].some((r) => r.width > 0 && (r.left < s.left - tol || r.top < s.top - tol || r.right > s.right + tol || r.bottom > s.bottom + tol));
      if (bad) {
        fit.out += 1;
        el.dataset.fitOut = "1";
      }
    }
    for (const el of sheet.querySelectorAll<HTMLElement>("*")) {
      if (el.parentElement === sheet || el.closest("[data-free]") || !el.textContent?.trim()) continue;
      const cs = getComputedStyle(el);
      const clips = (v: string) => v === "hidden" || v === "clip";
      if ((clips(cs.overflowX) && el.scrollWidth > el.clientWidth + 1) || (clips(cs.overflowY) && el.scrollHeight > el.clientHeight + 1)) {
        fit.cut += 1;
        el.dataset.fitCut = "1";
      }
    }
  }
  if (!Number.isFinite(fit.minPt)) fit.minPt = 0;
  fit.minPt = Math.round(fit.minPt * 10) / 10;
  return fit;
}

export const fitOk = (f: Fit) => f.out === 0 && f.cut === 0 && f.minPt >= MIN_PT;

/** 글꼴이 다 내려온 뒤에 한 번 잰다 */
export function useFit(ref: RefObject<HTMLElement | null>, ready: boolean, key: string): Fit | undefined {
  const [fit, setFit] = useState<{ key: string; fit: Fit }>();
  useEffect(() => {
    if (!ready) return;
    let live = true;
    void document.fonts.ready.then(() =>
      requestAnimationFrame(() => {
        if (live && ref.current) setFit({ key, fit: measureFit(ref.current) });
      }),
    );
    return () => {
      live = false;
    };
  }, [ref, ready, key]);
  return fit?.key === key ? fit.fit : undefined;
}

/** 재단선·안전 영역 선을 보일까 */
export const Guides = createContext(false);
export const useGuides = () => useContext(Guides);
