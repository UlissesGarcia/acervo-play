import { describe, expect, it } from "vitest";
import { normalizeHighlightRects, parseHighlightRects } from "@/lib/book-highlights";

describe("saved text highlight positions", () => {
  it("keeps the same position when the page is zoomed", () => {
    const original = normalizeHighlightRects([{ left: 30, top: 50, width: 40, height: 20 }], { left: 10, top: 10, width: 200, height: 400 });
    const zoomed = normalizeHighlightRects([{ left: 60, top: 100, width: 80, height: 40 }], { left: 20, top: 20, width: 400, height: 800 });
    expect(original).toEqual([{ x: 0.1, y: 0.1, width: 0.2, height: 0.05 }]);
    expect(zoomed).toEqual(original);
  });
  it("clips selections to the PDF bounds and ignores empty rectangles", () => {
    expect(normalizeHighlightRects([{ left: -10, top: 10, width: 30, height: 10 }, { left: 150, top: 0, width: 20, height: 10 }], { left: 0, top: 0, width: 100, height: 100 })).toEqual([{ x: 0, y: 0.1, width: 0.2, height: 0.1 }]);
  });
  it("rejects invalid stored rectangles", () => {
    expect(parseHighlightRects([{ x: 0.9, y: 0, width: 1, height: 1 }, { x: 0, y: 0, width: 0.2, height: 0.1 }])).toEqual([{ x: 0, y: 0, width: 0.2, height: 0.1 }]);
  });
});