import { describe, expect, it } from "vitest";
import { activeSeconds, activityTotals } from "@/lib/reading-activity";

describe("reading activity", () => {
  it("records active foreground time", () => expect(activeSeconds(1000, true, 0, false)).toBe(1));
  it("does not count hidden time", () => expect(activeSeconds(1000, false, 0, true)).toBe(0));
  it("stops counting after two minutes idle", () => expect(activeSeconds(1000, true, 120000, false)).toBe(0));
  it("keeps counting ongoing narration", () => expect(activeSeconds(1000, true, 120000, true)).toBe(1));
  it("does not count device sleep as reading", () => expect(activeSeconds(600000, true, 0, true)).toBe(5));
  it("counts each viewed page once and sums time across sessions", () => {
    expect(activityTotals([{ pages: [1, 2], seconds: 30 }, { pages: [2, 4], seconds: 60 }])).toEqual({ pages: 3, seconds: 90 });
  });
});