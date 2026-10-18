import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Highlighter, List, Trash2, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { normalizeHighlightRects, parseHighlightRects, type HighlightRect } from "@/lib/book-highlights";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { toast } from "sonner";

export function useBookHighlights({ doc, page, scale, userId, bookId, onPage, onWordClick }: { doc: PDFDocumentProxy | null; page: number; scale: number; userId: string; bookId: string; onPage: (page: number) => void; onWordClick?: (word: number) => void }) {
  const layerRef = useRef<HTMLDivElement>(null);
  const pointerStart = useRef<{ x: number; y: number; time: number } | null>(null);
  const [selection, setSelection] = useState<{ page: number; text: string; rects: HighlightRect[] } | null>(null);
  const [hasText, setHasText] = useState(true);
  const client = useQueryClient();
  const key = ["book-highlights", userId, bookId];
  const query = useQuery({ queryKey: key, enabled: Boolean(doc), queryFn: async () => {
    const { data, error } = await supabase.from("book_highlights").select("*").eq("user_id", userId).eq("book_id", bookId).order("page").order("created_at");
    if (error) throw error;
    return data;
  } });

  useEffect(() => {
    const container = layerRef.current;
    if (!doc || !container) return;
    let cancelled = false;
    let layer: { cancel: () => void } | undefined;
    setSelection(null);
    container.replaceChildren();
    (async () => {
      const pdfjs = await import("pdfjs-dist");
      const pdfPage = await doc.getPage(page);
      const text = await pdfPage.getTextContent();
      if (cancelled) return;
      setHasText(text.items.some((item) => "str" in item && item.str.trim().length > 0));
      container.style.setProperty("--scale-factor", String(scale));
      const task = new pdfjs.TextLayer({ textContentSource: text, container, viewport: pdfPage.getViewport({ scale }) });
      layer = task;
      await task.render();
    })().catch(() => { if (!cancelled) toast.error("Não foi possível carregar o texto para marcar."); });
    return () => { cancelled = true; layer?.cancel(); };
  }, [doc, page, scale]);

  useEffect(() => {
    const capture = () => {
      const container = layerRef.current;
      const selected = window.getSelection();
      if (!container || !selected || selected.isCollapsed || !selected.rangeCount) { setSelection(null); return; }
      const range = selected.getRangeAt(0);
      if (!container.contains(range.startContainer) || !container.contains(range.endContainer)) { setSelection(null); return; }
      const text = selected.toString().trim();
      const rects = normalizeHighlightRects(Array.from(range.getClientRects()), container.getBoundingClientRect());
      setSelection(text && rects.length ? { page, text, rects } : null);
    };
    document.addEventListener("selectionchange", capture);
    return () => document.removeEventListener("selectionchange", capture);
  }, [page]);

  const save = useMutation({ mutationFn: async () => {
    if (!selection || selection.page !== page) throw new Error("Selecione um trecho desta página.");
    if (!navigator.onLine) throw new Error("Conecte-se à internet para salvar a marcação.");
    if (selection.text.length > 20000) throw new Error("Selecione um trecho menor.");
    const { error } = await supabase.from("book_highlights").insert({ user_id: userId, book_id: bookId, page: selection.page, text: selection.text, rects: selection.rects });
    if (error) throw error;
  }, onSuccess: async () => { window.getSelection()?.removeAllRanges(); setSelection(null); await client.invalidateQueries({ queryKey: key }); toast.success("Marcação salva"); }, onError: (error) => toast.error(error.message) });
  const remove = useMutation({ mutationFn: async (id: string) => {
    const { error } = await supabase.from("book_highlights").delete().eq("id", id).eq("user_id", userId).select("id").single();
    if (error) throw error;
  }, onSuccess: () => { void client.invalidateQueries({ queryKey: key }); toast.success("Marcação removida"); }, onError: () => toast.error("Não foi possível remover a marcação.") });

  return {
    layer: <>
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {query.data?.filter((item) => item.page === page).flatMap((item) => parseHighlightRects(item.rects).map((rect, i) => <div key={`${item.id}-${i}`} className="reader-saved-highlight absolute" style={{ left: `${rect.x * 100}%`, top: `${rect.y * 100}%`, width: `${rect.width * 100}%`, height: `${rect.height * 100}%` }} />))}
      </div>
      <div ref={layerRef} className="reader-text-layer" aria-label="Texto do livro"
        onPointerDown={(event) => { pointerStart.current = { x: event.clientX, y: event.clientY, time: Date.now() }; }}
        onPointerCancel={() => { pointerStart.current = null; }}
        onClick={(event) => {
          const start = pointerStart.current; pointerStart.current = null;
          if (!start || event.detail > 1 || Date.now() - start.time > 450 || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6 || window.getSelection()?.toString().trim()) return;
          const container = layerRef.current;
          if (!container || !(event.target instanceof HTMLElement)) return;
          const target = event.target.closest('span[role="presentation"]');
          if (!target) return;
          let index = 0;
          for (const span of container.querySelectorAll('span[role="presentation"]')) {
            const text = span.firstChild;
            const matches = Array.from((span.textContent ?? "").matchAll(/\S+/g));
            if (span === target && text?.nodeType === Node.TEXT_NODE) {
              for (let i = 0; i < matches.length; i++) {
                const match = matches[i]; if (!match) continue;
                const range = document.createRange();
                range.setStart(text, match.index); range.setEnd(text, match.index + match[0].length);
                if (Array.from(range.getClientRects()).some((r) => event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom)) { onWordClick?.(index + i); return; }
              }
              return;
            }
            index += matches.length;
          }
        }} />
    </>,
    controls: <>
      {selection && <Button size="sm" variant="outline" onPointerDown={(event) => event.preventDefault()} onClick={() => save.mutate()} disabled={save.isPending} aria-label="Marcar texto selecionado"><Highlighter className="h-4 w-4" />{save.isPending ? "Salvando…" : "Marcar"}</Button>}
      <Popover>
        <PopoverTrigger asChild><Button size="sm" variant="outline" aria-label="Marcações" title="Marcações"><List className="h-4 w-4" /><span>{query.data?.length ?? 0}</span></Button></PopoverTrigger>
        <PopoverContent className="w-80 max-w-[calc(100vw-2rem)] space-y-3" align="end">
          <h2 className="font-semibold">Marcações</h2>
          {!hasText && <p className="text-sm text-muted-foreground">Esta página não tem texto selecionável.</p>}
          {query.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : query.error ? <p className="text-sm text-destructive">Não foi possível carregar as marcações.</p> : !query.data?.length ? <p className="text-sm text-muted-foreground">Nenhuma marcação salva.</p> : <div className="max-h-72 space-y-2 overflow-y-auto">{query.data.map((item) => <div key={item.id} className="flex items-start gap-1 border-b pb-2">
            <Button variant="ghost" className="h-auto min-w-0 flex-1 flex-col items-start whitespace-normal text-left" onClick={() => onPage(item.page)}><span className="text-xs text-muted-foreground">Página {item.page}</span><span className="line-clamp-3 break-words text-sm">{item.text}</span></Button>
            <Button size="icon" variant="ghost" aria-label={`Remover marcação da página ${item.page}`} title="Remover marcação" disabled={remove.isPending} onClick={() => remove.mutate(item.id)}><Trash2 className="h-4 w-4" /></Button>
          </div>)}</div>}
        </PopoverContent>
      </Popover>
    </>,
  };
}