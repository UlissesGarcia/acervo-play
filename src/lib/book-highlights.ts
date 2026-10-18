export type HighlightRect = { x: number; y: number; width: number; height: number };

export function normalizeHighlightRects(rects: Iterable<{ left: number; top: number; width: number; height: number }>, bounds: { left: number; top: number; width: number; height: number }): HighlightRect[] {
  if (bounds.width <= 0 || bounds.height <= 0) return [];
  return Array.from(rects).flatMap((rect) => {
    const left = Math.max(bounds.left, rect.left);
    const top = Math.max(bounds.top, rect.top);
    const right = Math.min(bounds.left + bounds.width, rect.left + rect.width);
    const bottom = Math.min(bounds.top + bounds.height, rect.top + rect.height);
    if (right <= left || bottom <= top) return [];
    return [{ x: (left - bounds.left) / bounds.width, y: (top - bounds.top) / bounds.height, width: (right - left) / bounds.width, height: (bottom - top) / bounds.height }];
  });
}

export function parseHighlightRects(value: unknown): HighlightRect[] {
  if (!Array.isArray(value)) return [];
  return value.filter((r): r is HighlightRect => r && [r.x, r.y, r.width, r.height].every((n) => typeof n === "number" && Number.isFinite(n)) && r.x >= 0 && r.y >= 0 && r.width > 0 && r.height > 0 && r.x + r.width <= 1.000001 && r.y + r.height <= 1.000001);
}