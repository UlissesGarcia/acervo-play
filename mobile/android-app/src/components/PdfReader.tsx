 
import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Highlighter,
  Trash2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Sun,
  Eye,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  normalizeHighlightRects,
  parseHighlightRects,
  type HighlightRect,
} from '@/lib/book-highlights';
import {
  loadReader,
  readerCloud,
  requireReader,
  saveProgress,
} from '../lib/cloud';

type ReaderData = Awaited<ReturnType<typeof loadReader>>;

export function PdfReader({
  data,
  back,
}: {
  data: ReaderData;
  back: () => void;
}) {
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

  const [selection, setSelection] = useState<{
    text: string;
    rects: HighlightRect[];
    page: number;
  } | null>(null);

  const [readyPage, setReadyPage] = useState(0);

  // Controles de leitura
  const [zoom, setZoom] = useState(1);
  const [brightness, setBrightness] = useState(1);
  const [warmth, setWarmth] = useState(0);

  useEffect(() => {
    let disposed = false;
    let loaded: PDFDocumentProxy | undefined;
    let task:
      | ReturnType<typeof import('pdfjs-dist')['getDocument']>
      | undefined;

    void (async () => {
      const pdfjs = await import('pdfjs-dist');

      pdfjs.GlobalWorkerOptions.workerSrc = (
        await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
      ).default;

      if (disposed) return;

      task = pdfjs.getDocument({ data: data.bytes.slice() });
      loaded = await task.promise;

      if (disposed) {
        await loaded.destroy();
        return;
      }

      setPage(
        Math.min(
          Math.max(1, data.progress?.page ?? 1),
          loaded.numPages,
        ),
      );

      setDoc(loaded);
    })().catch(() => {
      if (!disposed) {
        setError('Não foi possível renderizar o PDF.');
      }
    });

    return () => {
      disposed = true;
      if (loaded) void loaded.destroy();
      else if (task) void task.destroy();
    };
  }, [data]);

  useEffect(() => {
    const observer = new ResizeObserver(() => {
      setSize(value => value + 1);
    });

    if (wrap.current) observer.observe(wrap.current);

    return () => observer.disconnect();
  }, []);

  // Renderização das páginas e aplicação do zoom
  useEffect(() => {
    if (!doc) return;

    let disposed = false;
    let rendering: { cancel(): void } | undefined;
    let layer: { cancel(): void } | undefined;

    setSelection(null);
    setReadyPage(0);

    void (async () => {
      const pdfjs = await import('pdfjs-dist');
      const pdfPage = await doc.getPage(page);

      if (
        disposed ||
        !canvas.current ||
        !textLayer.current ||
        !surface.current
      ) {
        return;
      }

      const baseScale =
        Math.max(
          240,
          Math.min(900, (wrap.current?.clientWidth ?? 360) - 24),
        ) /
        pdfPage.getViewport({ scale: 1 }).width;

      const scale = baseScale * zoom;
      const viewport = pdfPage.getViewport({ scale });
      const ratio = window.devicePixelRatio || 1;

      const node = canvas.current;
      const context = node.getContext('2d');

      if (!context) throw new Error('Canvas indisponível');

      node.width = Math.floor(viewport.width * ratio);
      node.height = Math.floor(viewport.height * ratio);

      node.style.width = `${viewport.width}px`;
      node.style.height = `${viewport.height}px`;

      surface.current.style.width = `${viewport.width}px`;
      surface.current.style.height = `${viewport.height}px`;

      const render = pdfPage.render({
        canvasContext: context,
        viewport,
        transform: [ratio, 0, 0, ratio, 0, 0],
      });

      rendering = render;
      await render.promise;

      if (disposed || !textLayer.current) return;

      textLayer.current.replaceChildren();
      textLayer.current.style.setProperty(
        '--scale-factor',
        String(scale),
      );

      const text = await pdfPage.getTextContent();

      if (disposed || !textLayer.current) return;

      const textTask = new pdfjs.TextLayer({
        textContentSource: text,
        container: textLayer.current,
        viewport,
      });

      layer = textTask;
      await textTask.render();

      if (!disposed) setReadyPage(page);
    })().catch(() => {
      if (!disposed) {
        setError('Não foi possível exibir esta página.');
      }
    });

    return () => {
      disposed = true;
      rendering?.cancel();
      layer?.cancel();
    };
  }, [doc, page, size, zoom]);

  // Captura de texto selecionado
  useEffect(() => {
    function capture() {
      const selected = window.getSelection();
      const container = textLayer.current;

      if (
        !selected ||
        !container ||
        selected.isCollapsed ||
        !selected.rangeCount
      ) {
        setSelection(null);
        return;
      }

      const range = selected.getRangeAt(0);

      if (
        !container.contains(range.startContainer) ||
        !container.contains(range.endContainer)
      ) {
        setSelection(null);
        return;
      }

      const text = selected.toString().trim();

      const rects = normalizeHighlightRects(
        range.getClientRects(),
        container.getBoundingClientRect(),
      );

      setSelection(
        text && rects.length
          ? { text, rects, page }
          : null,
      );
    }

    document.addEventListener('selectionchange', capture);

    return () => {
      document.removeEventListener('selectionchange', capture);
    };
  }, [page]);

  // Salvamento automático do progresso
  useEffect(() => {
    if (!doc || readyPage !== page) return;

    const timer = setTimeout(() => {
      void saveProgress({
        user_id: data.access.userId,
        book_id: data.book.id,
        page,
        total_pages: doc.numPages,
        updated_at: new Date().toISOString(),
      })
        .then(() => setStatus('Progresso salvo na sua biblioteca'))
        .catch(() =>
          setStatus('Progresso aguardando sincronização'),
        );
    }, 300);

    return () => clearTimeout(timer);
  }, [page, readyPage, doc, data]);

  async function mark() {
    if (
      !selection ||
      selection.page !== page ||
      selection.text.length > 20000
    ) {
      return;
    }

    try {
      await requireReader(data.access.userId);

      const result = await readerCloud()
        .from('book_highlights')
        .insert({
          user_id: data.access.userId,
          book_id: data.book.id,
          ...selection,
        })
        .select('*')
        .single();

      if (result.error) throw result.error;

      setHighlights(rows => [...rows, result.data]);
      setSelection(null);
      window.getSelection()?.removeAllRanges();
    } catch {
      setError(
        'Não foi possível salvar a marcação. Conecte-se e tente novamente.',
      );
    }
  }

  async function remove(id: string) {
    try {
      await requireReader(data.access.userId);

      const result = await readerCloud()
        .from('book_highlights')
        .delete()
        .eq('id', id)
        .eq('user_id', data.access.userId)
        .select('id')
        .single();

      if (result.error) throw result.error;

      setHighlights(rows => rows.filter(row => row.id !== id));
    } catch {
      setError('Não foi possível remover a marcação.');
    }
  }

  function resetReadingSettings() {
    setZoom(1);
    setBrightness(1);
    setWarmth(0);
  }

  return (
    <main className="min-h-dvh bg-[#F9F5ED] text-[#5B3A2E]">
      {/* Cabeçalho do livro */}
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-[#E8DCCB] bg-[#F9F5ED]/95 px-3 py-3 backdrop-blur">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Voltar à biblioteca"
          title="Voltar"
          onClick={back}
          className="text-[#B55234]"
        >
          <ArrowLeft />
        </Button>

        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#B55234]">
            Acervo Play
          </p>
          <h1 className="break-words text-sm font-semibold">
            {data.book.title}
          </h1>
        </div>
      </header>

      {/* Navegação entre páginas */}
      <div className="flex flex-wrap items-center justify-center gap-3 border-b border-[#E8DCCB] bg-[#F5EDE1] px-3 py-3">
        <Button
          variant="outline"
          size="icon"
          aria-label="Página anterior"
          title="Página anterior"
          disabled={!doc || page <= 1}
          onClick={() => setPage(value => value - 1)}
          className="border-[#D8BFA8] text-[#B55234]"
        >
          <ChevronLeft />
        </Button>

        <span className="min-w-24 text-center text-sm font-medium">
          {page} / {doc?.numPages ?? '…'}
        </span>

        <Button
          variant="outline"
          size="icon"
          aria-label="Próxima página"
          title="Próxima página"
          disabled={!doc || page >= doc.numPages}
          onClick={() => setPage(value => value + 1)}
          className="border-[#D8BFA8] text-[#B55234]"
        >
          <ChevronRight />
        </Button>

        {selection && (
          <Button
            variant="outline"
            size="sm"
            onPointerDown={event => event.preventDefault()}
            onClick={mark}
            className="border-[#B55234] text-[#B55234]"
          >
            <Highlighter className="size-4" />
            Marcar
          </Button>
        )}
      </div>

      {/* Painel de conforto visual */}
      <section className="border-b border-[#E8DCCB] bg-[#F9F5ED] px-4 py-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Eye className="size-4 text-[#B55234]" />
            Conforto de leitura
          </h2>

          <Button
            variant="ghost"
            size="sm"
            onClick={resetReadingSettings}
            className="h-8 text-xs text-[#B55234]"
          >
            <RotateCcw className="size-3" />
            Restaurar
          </Button>
        </div>

        {/* Zoom */}
        <div className="mb-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium">
              Tamanho da página
            </span>
            <span className="text-xs font-semibold text-[#B55234]">
              {Math.round(zoom * 100)}%
            </span>
          </div>

          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="icon"
              aria-label="Diminuir página"
              disabled={zoom <= 0.7}
              onClick={() =>
                setZoom(value => Math.max(0.7, value - 0.1))
              }
              className="size-9 border-[#D8BFA8] text-[#B55234]"
            >
              <ZoomOut className="size-4" />
            </Button>

            <input
              type="range"
              min="0.7"
              max="2"
              step="0.1"
              value={zoom}
              onChange={event =>
                setZoom(Number(event.target.value))
              }
              aria-label="Ajustar tamanho da página"
              className="min-w-0 flex-1 accent-[#B55234]"
            />

            <Button
              variant="outline"
              size="icon"
              aria-label="Aumentar página"
              disabled={zoom >= 2}
              onClick={() =>
                setZoom(value => Math.min(2, value + 0.1))
              }
              className="size-9 border-[#D8BFA8] text-[#B55234]"
            >
              <ZoomIn className="size-4" />
            </Button>
          </div>
        </div>

        {/* Luminosidade */}
        <div className="mb-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-medium">
              <Sun className="size-4 text-[#B55234]" />
              Luminosidade da leitura
            </span>
            <span className="text-xs font-semibold text-[#B55234]">
              {Math.round(brightness * 100)}%
            </span>
          </div>

          <input
            type="range"
            min="0.7"
            max="1.2"
            step="0.05"
            value={brightness}
            onChange={event =>
              setBrightness(Number(event.target.value))
            }
            aria-label="Ajustar luminosidade da leitura"
            className="w-full accent-[#B55234]"
          />
        </div>

        {/* Filtro de luz azul */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-medium">
              <Eye className="size-4 text-[#B55234]" />
              Filtro de luz azul
            </span>
            <span className="text-xs font-semibold text-[#B55234]">
              {warmth === 0
                ? 'Desligado'
                : `${Math.round((warmth / 0.35) * 100)}%`}
            </span>
          </div>

          <input
            type="range"
            min="0"
            max="0.35"
            step="0.01"
            value={warmth}
            onChange={event =>
              setWarmth(Number(event.target.value))
            }
            aria-label="Ajustar filtro de luz azul"
            className="w-full accent-[#B55234]"
          />

          <p className="mt-1 text-[10px] text-[#8B7464]">
            Aplique uma tonalidade mais quente para personalizar o papel.
          </p>
        </div>
      </section>

      {error && (
        <p
          role="alert"
          className="px-5 py-3 text-sm text-destructive"
        >
          {error}
        </p>
      )}

      {/* Página do livro */}
      <div
        ref={wrap}
        className="overflow-x-auto px-3 py-5"
      >
        <div
          ref={surface}
          className="relative mx-auto bg-white shadow-lg"
          style={{
            filter: `brightness(${brightness})`,
          }}
        >
          <canvas
            ref={canvas}
            aria-label={`Página ${page} de ${data.book.title}`}
          />

          {/* Filtro âmbar aplicado somente à página */}
          {warmth > 0 && (
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                backgroundColor: '#FFC47A',
                opacity: warmth,
                mixBlendMode: 'multiply',
              }}
              aria-hidden
            />
          )}

          {/* Marcações salvas */}
          <div
            className="pointer-events-none absolute inset-0"
            aria-hidden
          >
            {highlights
              .filter(row => row.page === page)
              .flatMap(row =>
                parseHighlightRects(row.rects).map(
                  (rect, index) => (
                    <div
                      key={`${row.id}-${index}`}
                      className="reader-saved-highlight absolute"
                      style={{
                        left: `${rect.x * 100}%`,
                        top: `${rect.y * 100}%`,
                        width: `${rect.width * 100}%`,
                        height: `${rect.height * 100}%`,
                      }}
                    />
                  ),
                ),
              )}
          </div>

          <div
            ref={textLayer}
            className="reader-text-layer"
            aria-label="Texto do livro"
          />
        </div>
      </div>

      {/* Estado da sincronização */}
      <p
        role="status"
        className="px-5 py-2 text-center text-xs text-[#8B7464]"
      >
        {status}
      </p>

      {/* Marcações */}
      <section className="mx-auto max-w-3xl px-5 py-6">
        <div className="mb-4 flex items-center justify-between border-b border-[#E8DCCB] pb-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#B55234]">
              Sua leitura
            </p>
            <h2 className="text-lg font-semibold">
              Marcações
            </h2>
          </div>

          <span className="rounded-full bg-[#EFE2D2] px-3 py-1 text-xs">
            {highlights.length}
          </span>
        </div>

        {highlights.length === 0 ? (
          <p className="py-5 text-center text-sm text-[#8B7464]">
            Suas marcações aparecerão aqui. Selecione um trecho do
            livro e toque em Marcar.
          </p>
        ) : (
          highlights.map(row => (
            <div
              key={row.id}
              className="flex gap-2 border-b border-[#E8DCCB] py-3"
            >
              <Button
                variant="ghost"
                className="h-auto min-w-0 flex-1 flex-col items-start whitespace-normal text-left"
                onClick={() => setPage(row.page)}
              >
                <span className="text-xs font-semibold text-[#B55234]">
                  Página {row.page}
                </span>
                <span className="break-words text-[#5B3A2E]">
                  {row.text}
                </span>
              </Button>

              <Button
                variant="ghost"
                size="icon"
                aria-label={`Remover marcação da página ${row.page}`}
                title="Remover marcação"
                onClick={() => remove(row.id)}
                className="text-[#B55234]"
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))
        )}
      </section>
    </main>
  );
        }
        
