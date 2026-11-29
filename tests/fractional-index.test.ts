import { describe, expect, it } from "vitest";
import { POSITION_STEP } from "@/lib/constants";
import { calculatePosition, insertAfter, needsRebalance, rebalance } from "@/lib/fractional-index";

describe("calculatePosition", () => {
  it("starts an empty column at one step", () => {
    expect(calculatePosition(null, null)).toBe(POSITION_STEP);
  });

  it("goes one step above the first card / below the last card", () => {
    expect(calculatePosition(null, 1000)).toBe(0);
    expect(calculatePosition(3000, null)).toBe(4000);
  });

  it("takes the midpoint between two neighbours", () => {
    expect(calculatePosition(1000, 2000)).toBe(1500);
    expect(calculatePosition(1000, 1500)).toBe(1250);
  });

  it("always lands strictly between its neighbours until precision runs out", () => {
    let lo = 1000;
    const hi = 2000;
    for (let i = 0; i < 40; i++) {
      const mid = calculatePosition(lo, hi);
      expect(mid).toBeGreaterThan(lo);
      expect(mid).toBeLessThan(hi);
      lo = mid; // keep squeezing toward `hi`
    }
  });
});

describe("needsRebalance", () => {
  it("is false at the edges and for healthy gaps", () => {
    expect(needsRebalance(null, 1000)).toBe(false);
    expect(needsRebalance(1000, null)).toBe(false);
    expect(needsRebalance(1000, 2000)).toBe(false);
  });

  it("is true for equal, inverted or vanishing gaps", () => {
    expect(needsRebalance(1000, 1000)).toBe(true);
    expect(needsRebalance(2000, 1000)).toBe(true);
    expect(needsRebalance(1000, 1000 + 1e-9)).toBe(true);
  });

  it("trips well before doubles lose the ability to bisect", () => {
    let lo = 1000;
    const hi = 2000;
    let steps = 0;
    while (!needsRebalance(lo, hi)) {
      const mid = calculatePosition(lo, hi);
      expect(mid).toBeGreaterThan(lo);
      expect(mid).toBeLessThan(hi);
      lo = mid;
      steps += 1;
      expect(steps).toBeLessThan(60);
    }
    expect(steps).toBeGreaterThan(15);
  });
});

describe("rebalance / insertAfter", () => {
  it("renumbers evenly, preserving order", () => {
    const positions = rebalance(["a", "b", "c"]);
    expect([...positions.entries()]).toEqual([
      ["a", POSITION_STEP],
      ["b", 2 * POSITION_STEP],
      ["c", 3 * POSITION_STEP],
    ]);
  });

  it("inserts after a given id, at the front for null, and at the end for an unknown id", () => {
    expect(insertAfter(["a", "b", "c"], "x", "a")).toEqual(["a", "x", "b", "c"]);
    expect(insertAfter(["a", "b", "c"], "x", null)).toEqual(["x", "a", "b", "c"]);
    expect(insertAfter(["a", "b", "c"], "x", "zzz")).toEqual(["a", "b", "c", "x"]);
  });

  it("moves an existing id instead of duplicating it", () => {
    expect(insertAfter(["a", "b", "c"], "a", "c")).toEqual(["b", "c", "a"]);
  });
});
