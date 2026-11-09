import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ArrowLeft, ChevronLeft, ChevronRight, Highlighter, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { normalizeHighlightRects, parseHighlightRects, type HighlightRect } from '@/lib/book-highlights';
import { loadReader, readerCloud, requireReader, saveProgress } from '../lib/cloud';

type ReaderData = Awaited<ReturnType<typeof loadReader>>;
export function PdfReader({ data, back }: { data: ReaderData; back: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const textLayer = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(data.progress?.page ?? 1);
  const [size, setSize] = useState(0);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [highlights, setHighlights] = useState(data.highlights);
  const [selection, setSelection] = useState<{ text: string; rects: HighlightRect[]; page: number } | null>(null);
  const [readyPage, setReadyPage] = useState(0);
  useEffect(() => {
    let disposed = false;
    let loaded: PDFDocumentProxy | undefined;
    let task: ReturnType<typeof import('pdfjs-dist')['getDocument']> | undefined;
    void (async () => {
      const pdfjs = await import('pdfjs-dist');
      pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
      if (disposed) return;
      task = pdfjs.getDocument({ data: data.bytes.slice() });
      loaded = await task.promise;
      if (disposed) { await loaded.destroy(); return; }
      setPage(Math.min(Math.max(1, data.progress?.page ?? 1), loaded.numPages));
      setDoc(loaded);
    })().catch(() => { if (!disposed) setError('Não foi possível renderizar o PDF.'); });
    return () => { disposed = true; if (loaded) void loaded.destroy(); else if (task) void task.destroy(); };
  }, [data]);
  useEffect(() => {
    const observer = new ResizeObserver(() => setSize(value => value + 1));
    if (wrap.current) observer.observe(wrap.current);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!doc) return;
    let disposed = false;
    let rendering: { cancel(): void } | undefined;
    let layer: { cancel(): void } | undefined;
    setSelection(null); setReadyPage(0);
    void (async () => {
      const pdfjs = await import('pdfjs-dist');
      const pdfPage = await doc.getPage(page);
      if (disposed || !canvas.current || !textLayer.current || !surface.current) return;
      const scale = Math.max(240, Math.min(900, (wrap.current?.clientWidth ?? 360) - 24)) / pdfPage.getViewport({ scale: 1 }).width;
      const viewport = pdfPage.getViewport({ scale });
      const ratio = window.devicePixelRatio || 1;
      const node = canvas.current;
      const context = node.getContext('2d');
      if (!context) throw new Error('Canvas indisponível');
      node.width = Math.floor(viewport.width * ratio); node.height = Math.floor(viewport.height * ratio);
      node.style.width = `${viewport.width}px`; node.style.height = `${viewport.height}px`;
      surface.current.style.width = `${viewport.width}px`; surface.current.style.height = `${viewport.height}px`;
      const render = pdfPage.render({ canvasContext: context, viewport, transform: [ratio, 0, 0, ratio, 0, 0] });
      rendering = render; await render.promise;
      if (disposed || !textLayer.current) return;
      textLayer.current.replaceChildren();
      textLayer.current.style.setProperty('--scale-factor', String(scale));
      const text = await pdfPage.getTextContent();
      if (disposed || !textLayer.current) return;
      const textTask = new pdfjs.TextLayer({ textContentSource: text, container: textLayer.current, viewport });
      layer = textTask; await textTask.render();
      if (!disposed) setReadyPage(page);
    })().catch(() => { if (!disposed) setError('Não foi possível exibir esta página.'); });
    return () => { disposed = true; rendering?.cancel(); layer?.cancel(); };
  }, [doc, page, size]);
  useEffect(() => {
    function capture() {
      const selected = window.getSelection();
      const container = textLayer.current;
      if (!selected || !container || selected.isCollapsed || !selected.rangeCount) { setSelection(null); return; }
      const range = selected.getRangeAt(0);
      if (!container.contains(range.startContainer) || !container.contains(range.endContainer)) { setSelection(null); return; }
      const text = selected.toString().trim();
      const rects = normalizeHighlightRects(range.getClientRects(), container.getBoundingClientRect());
      setSelection(text && rects.length ? { text, rects, page } : null);
    }
    document.addEventListener('selectionchange', capture);
    return () => document.removeEventListener('selectionchange', capture);
  }, [page]);
  useEffect(() => {
    if (!doc || readyPage !== page) return;
    const timer = setTimeout(() => {
      void saveProgress({ user_id: data.access.userId, book_id: data.book.id, page, total_pages: doc.numPages, updated_at: new Date().toISOString() })
        .then(() => setStatus('Progresso salvo')).catch(() => setStatus('Progresso aguardando sincronização'));
    }, 300);
    return () => clearTimeout(timer);
  }, [page, readyPage, doc, data]);
  async function mark() {
    if (!selection || selection.page !== page || selection.text.length > 20000) return;
    try {
      await requireReader(data.access.userId);
      const result = await readerCloud().from('book_highlights').insert({ user_id: data.access.userId, book_id: data.book.id, ...selection }).select('*').single();
      if (result.error) throw result.error;
      setHighlights(rows => [...rows, result.data]); setSelection(null); window.getSelection()?.removeAllRanges();
    } catch { setError('Não foi possível salvar a marcação. Conecte-se e tente novamente.'); }
  }
  async function remove(id: string) {
    try {
      await requireReader(data.access.userId);
      const result = await readerCloud().from('book_highlights').delete().eq('id', id).eq('user_id', data.access.userId).select('id').single();
      if (result.error) throw result.error;
      setHighlights(rows => rows.filter(row => row.id !== id));
    } catch { setError('Não foi possível remover a marcação.'); }
  }
  return <main className="min-h-dvh">
    <header className="sticky top-0 z-20 flex items-center gap-3 border-b bg-background px-3 py-3"><Button variant="ghost" size="icon" aria-label="Voltar à biblioteca" title="Voltar" onClick={back}><ArrowLeft /></Button><h1 className="min-w-0 flex-1 break-words text-base font-semibold">{data.book.title}</h1></header>
    <div className="flex flex-wrap items-center justify-center gap-3 border-b px-3 py-2">
      <Button variant="outline" size="icon" aria-label="Página anterior" title="Página anterior" disabled={!doc || page <= 1} onClick={() => setPage(value => value - 1)}><ChevronLeft /></Button>
      <span className="min-w-24 text-center text-sm">{page} / {doc?.numPages ?? '…'}</span>
      <Button variant="outline" size="icon" aria-label="Próxima página" title="Próxima página" disabled={!doc || page >= doc.numPages} onClick={() => setPage(value => value + 1)}><ChevronRight /></Button>
      {selection && <Button variant="outline" size="sm" onPointerDown={event => event.preventDefault()} onClick={mark}><Highlighter className="size-4" />Marcar</Button>}
    </div>
    {error && <p role="alert" className="px-5 py-3 text-sm text-destructive">{error}</p>}
    <div ref={wrap} className="overflow-x-auto px-3 py-5"><div ref={surface} className="relative mx-auto"><canvas ref={canvas} aria-label={`Página ${page} de ${data.book.title}`} />
      <div className="pointer-events-none absolute inset-0" aria-hidden>{highlights.filter(row => row.page === page).flatMap(row => parseHighlightRects(row.rects).map((rect, index) => <div key={`${row.id}-${index}`} className="reader-saved-highlight absolute" style={{ left: `${rect.x * 100}%`, top: `${rect.y * 100}%`, width: `${rect.width * 100}%`, height: `${rect.height * 100}%` }} />))}</div>
      <div ref={textLayer} className="reader-text-layer" aria-label="Texto do livro" />
    </div></div>
    <p role="status" className="px-5 text-center text-xs text-muted-foreground">{status}</p>
    <section className="mx-auto max-w-3xl px-5 py-6"><h2 className="text-lg">Marcações</h2>{highlights.map(row => <div key={row.id} className="flex gap-2 border-b py-3"><Button variant="ghost" className="h-auto min-w-0 flex-1 flex-col items-start whitespace-normal text-left" onClick={() => setPage(row.page)}><span className="text-xs">Página {row.page}</span><span className="break-words">{row.text}</span></Button><Button variant="ghost" size="icon" aria-label={`Remover marcação da página ${row.page}`} title="Remover marcação" onClick={() => remove(row.id)}><Trash2 className="size-4" /></Button></div>)}</section>
  </main>;
}