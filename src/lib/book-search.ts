export type BookSearchResult = { page: number; snippet: string; count: number };

export function normalizeBookSearch(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt-BR").replace(/\s+/g, " ").trim();
}

export function findBookPage(text: string, query: string, page: number): BookSearchResult | null {
  const needle = normalizeBookSearch(query);
  if (!needle) return null;
  const source = text.replace(/\s+/g, " ").trim().normalize("NFC");
  const normalized = normalizeBookSearch(source);
  const first = normalized.indexOf(needle);
  if (first < 0) return null;
  let count = 0;
  for (let at = first; at >= 0; at = normalized.indexOf(needle, at + needle.length)) count++;
  const start = Math.max(0, first - 65);
  const end = Math.min(source.length, first + needle.length + 100);
  return { page, count, snippet: `${start ? "…" : ""}${source.slice(start, end)}${end < source.length ? "…" : ""}` };
}