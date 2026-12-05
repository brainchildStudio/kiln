import { describe, expect, it } from "vitest";
import { groupKeyOf } from "./groups.ts";

describe("groups", () => {
  it("groupKeyOf: 연속값만 묶음", () => {
    expect(groupKeyOf({ rotation: {} })).toBe("rotation");
    expect(groupKeyOf({ pan: {} })).toBe("pan");
    expect(groupKeyOf({ assetId: "a" })).toBeNull();
    expect(groupKeyOf({ rotation: {}, light: "soft" })).toBeNull();
  });
});
