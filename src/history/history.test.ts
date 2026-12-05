import { describe, expect, it } from "vitest";
import { canRedo, canUndo, endGroup, initHistory, pushHistory, redo, undo } from "./history.ts";

describe("history", () => {
  it("push, undo, redo", () => {
    let h = initHistory(1);
    h = pushHistory(h, 2);
    h = pushHistory(h, 3);
    expect(h.present).toBe(3);
    h = undo(h);
    expect(h.present).toBe(2);
    expect(canRedo(h)).toBe(true);
    h = redo(h);
    expect(h.present).toBe(3);
    expect(canRedo(h)).toBe(false);
  });
  it("처음에서 되돌리기는 그대로", () => {
    const h = initHistory(1);
    expect(undo(h)).toBe(h);
    expect(canUndo(h)).toBe(false);
  });
  it("새 변경은 다시하기 목록을 비움", () => {
    let h = pushHistory(initHistory(1), 2);
    h = undo(h);
    h = pushHistory(h, 9);
    expect(h.future).toEqual([]);
    expect(h.present).toBe(9);
  });
  it("같은 값은 기록하지 않음", () => {
    const h = pushHistory(initHistory({ a: 1 }), { a: 1 });
    expect(h.past).toHaveLength(0);
  });
  it("같은 묶음은 한 단계, 묶음을 끝내면 새 단계", () => {
    let h = initHistory(0);
    for (const v of [1, 2, 3]) h = pushHistory(h, v, "rotation");
    expect(h.past).toEqual([0]);
    h = endGroup(h);
    h = pushHistory(h, 4, "rotation");
    expect(h.past).toEqual([0, 3]);
    expect(undo(h).present).toBe(3);
    expect(undo(undo(h)).present).toBe(0);
  });
  it("다른 묶음 이름이면 새 단계", () => {
    let h = pushHistory(initHistory(0), 1, "rotation");
    h = pushHistory(h, 2, "distance");
    expect(h.past).toEqual([0, 1]);
  });
  it("묶음 이름 없으면 매번 새 단계", () => {
    let h = pushHistory(initHistory(0), 1);
    h = pushHistory(h, 2);
    expect(h.past).toEqual([0, 1]);
  });
  it("100단계까지만 남김", () => {
    let h = initHistory(0);
    for (let i = 1; i <= 150; i++) h = pushHistory(h, i);
    expect(h.past).toHaveLength(100);
  });
  it("문서마다 기록이 따로", () => {
    let a = pushHistory(initHistory("a0"), "a1");
    const b = initHistory("b0");
    a = undo(a);
    expect(a.present).toBe("a0");
    expect(b.present).toBe("b0");
    expect(canUndo(b)).toBe(false);
  });
  it("글 입력처럼 같은 칸은 한 단계, 다른 칸이나 묶음 없는 변경은 새 단계", () => {
    let h = initHistory({ t: "", c: "w" });
    for (const t of ["a", "ab", "abc"]) h = pushHistory(h, { ...h.present, t }, "line:c1:0");
    h = pushHistory(h, { ...h.present, c: "k" });
    h = pushHistory(h, { ...h.present, t: "abcd" }, "line:c1:0");
    expect(h.past).toHaveLength(3);
    h = undo(undo(undo(h)));
    expect(h.present).toEqual({ t: "", c: "w" });
  });
});
