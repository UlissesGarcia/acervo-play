import { describe, expect, it } from "vitest";
import { makeChunks, narrationTarget } from "@/lib/reader-narration";

describe("choose narration by word", () => {
  const chunks = [{ start: 0, text: "Olá mundo", cum: [4, 10], total: 10 }, { start: 2, text: "Outra página", cum: [6, 13], total: 13 }];
  it("starts at the clicked word, not the beginning of its chunk", () => {
    expect(narrationTarget(chunks, 1)).toEqual({ chunk: 0, fraction: 0.4 });
  });
  it("can seek forward and back across chunks", () => {
    expect(narrationTarget(chunks, 3)).toEqual({ chunk: 1, fraction: 6 / 13 });
    expect(narrationTarget(chunks, 0)).toEqual({ chunk: 0, fraction: 0 });
  });
  it("ignores missing word targets", () => {
    expect(narrationTarget(chunks, 4)).toBeNull();
    expect(narrationTarget(chunks, -1)).toBeNull();
  });
  it("retains complete chunk text for offline audio reuse", () => {
    const result = makeChunks(["Olá", "mundo"].map((text) => ({ text, x: 0, y: 0, w: 1, h: 1 })));
    expect(result).toEqual([{ start: 0, text: "Olá mundo", cum: [4, 10], total: 10 }]);
    expect(narrationTarget(result, 1)).toEqual({ chunk: 0, fraction: 0.4 });
  });
});