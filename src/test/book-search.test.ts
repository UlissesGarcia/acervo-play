import { describe, expect, it } from "vitest";
import { findBookPage } from "@/lib/book-search";

describe("search inside books", () => {
  it("returns the page of a phrase even across line breaks", () => {
    expect(findBookPage("Antes. O pequeno\npríncipe voltou. Depois.", "pequeno príncipe", 12)).toEqual({ page: 12, count: 1, snippet: "Antes. O pequeno príncipe voltou. Depois." });
  });
  it("finds words regardless of case or accents and counts occurrences", () => {
    expect(findBookPage("AÇÃO e ação", "acao", 3)).toEqual({ page: 3, count: 2, snippet: "AÇÃO e ação" });
  });
  it("does not return unrelated pages or blank queries", () => {
    expect(findBookPage("Outra página", "pequeno príncipe", 9)).toBeNull();
    expect(findBookPage("Outra página", "   ", 9)).toBeNull();
  });
  it("searches punctuation literally rather than as a regular expression", () => {
    expect(findBookPage("Valor (a+b).", "(a+b)", 5)?.page).toBe(5);
    expect(findBookPage("Valor aaab.", "(a+b)", 6)).toBeNull();
  });
});