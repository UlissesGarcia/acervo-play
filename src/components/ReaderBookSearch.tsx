import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Loader2, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { findBookPage, type BookSearchResult } from "@/lib/book-search";

export function ReaderBookSearch({ doc, onPage, onClose }: { doc: PDFDocumentProxy; onPage: (page: number) => void; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<BookSearchResult[]>([]);
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [scanned, setScanned] = useState(0);
  const [error, setError] = useState("");
  const cache = useRef(new Map<number, string>());
  const version = useRef(0);
  useEffect(() => () => { version.current++; }, [doc]);

  async function search() {
    if (!query.trim()) return;
    const token = ++version.current;
    const found: BookSearchResult[] = [];
    setResults([]); setBusy(true); setSearched(false); setScanned(0); setError("");
    try {
      for (let page = 1; page <= doc.numPages; page++) {
        if (version.current !== token) return;
        let text = cache.current.get(page);
        if (text === undefined) {
          const pdfPage = await doc.getPage(page);
          const content = await pdfPage.getTextContent();
          text = content.items.map((item) => "str" in item ? item.str : "").join(" ");
          cache.current.set(page, text);
        }
        if (version.current !== token) return;
        const result = findBookPage(text, query, page);
        if (result) found.push(result);
        setScanned(page);
        // Yield between pages so large books do not block typing or cancellation.
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
      if (version.current === token) { setResults(found); setSearched(true); }
    } catch {
      if (version.current === token) setError("Não foi possível pesquisar este livro. Tente novamente.");
    } finally {
      if (version.current === token) setBusy(false);
    }
  }

  return <section aria-label="Busca no livro" className="shrink-0 border-b bg-card px-3 py-2">
    <form className="flex items-center gap-2" onSubmit={(event) => { event.preventDefault(); void search(); }}>
      <Input autoFocus aria-label="Palavra ou frase" placeholder="Palavra ou frase" value={query} onChange={(event) => { version.current++; setBusy(false); setSearched(false); setResults([]); setError(""); setQuery(event.target.value); }} />
      <Button type="submit" variant="outline" size="icon" aria-label="Pesquisar no livro" title="Pesquisar no livro" disabled={!query.trim() || busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}</Button>
      <Button type="button" variant="ghost" size="icon" aria-label="Fechar busca" title="Fechar busca" onClick={onClose}><X className="h-4 w-4" /></Button>
    </form>
    <div aria-live="polite" className="text-sm text-muted-foreground">
      {busy && <p className="pt-2">Pesquisando… {scanned} de {doc.numPages} páginas</p>}
      {error && <p className="pt-2 text-destructive">{error}</p>}
      {searched && <p className="pt-2">{results.length ? `${results.reduce((sum, result) => sum + result.count, 0)} ocorrência(s) em ${results.length} página(s)` : "Nenhum resultado. Páginas digitalizadas como imagem não têm texto pesquisável."}</p>}
    </div>
    {results.length > 0 && <div className="mt-2 max-h-[25dvh] overflow-y-auto divide-y">{results.map((result) => <Button key={result.page} variant="ghost" className="h-auto w-full flex-col items-start gap-1 whitespace-normal py-2 text-left" aria-label={`Ir à página ${result.page}`} onClick={() => { onPage(result.page); onClose(); }}>
      <span className="text-sm font-semibold text-primary">Página {result.page}</span>
      <span className="line-clamp-2 break-words text-xs text-muted-foreground">{result.snippet}</span>
    </Button>)}</div>}
  </section>;
}