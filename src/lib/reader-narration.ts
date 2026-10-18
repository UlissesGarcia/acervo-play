export type Word = { text: string; x: number; y: number; w: number; h: number };
export type Chunk = { start: number; text: string; cum: number[]; total: number };

export function makeChunks(ws: Word[]): Chunk[] {
  const chunks: Chunk[] = [];
  let cur: Chunk | null = null;
  ws.forEach((w, i) => {
    if (!cur) cur = { start: i, text: "", cum: [], total: 0 };
    cur.text += (cur.text ? " " : "") + w.text;
    cur.total += w.text.length + 1;
    cur.cum.push(cur.total);
    const endSentence = /[.!?…]["»”]?$/.test(w.text);
    if ((endSentence && cur.text.length > 250) || cur.text.length > 900) { chunks.push(cur); cur = null; }
  });
  if (cur) chunks.push(cur);
  return chunks;
}

// Use the same word weights as the narration highlight and reuse complete cached chunks.
export function narrationTarget(chunks: Chunk[], word: number): { chunk: number; fraction: number } | null {
  if (!Number.isInteger(word) || word < 0) return null;
  const index = chunks.findIndex((chunk) => word >= chunk.start && word < chunk.start + chunk.cum.length);
  const chunk = chunks[index];
  if (!chunk || chunk.total <= 0) return null;
  return { chunk: index, fraction: (chunk.cum[word - chunk.start - 1] ?? 0) / chunk.total };
}