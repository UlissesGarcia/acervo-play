
import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ArrowLeft,
  Trash2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Sun,
  Moon,
  Eye,
  Maximize,
  Minimize,
} from 'lucide-react';
import { NarrationBar } from './NarrationBar';
import { useNativeNarration } from '../lib/use-native-narration';
import { Button } from '@/components/ui/button';
import { immersiveMode } from '../lib/immersive-mode';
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
type ReadingTheme = 'light' | 'sepia' | 'dark';

type ReaderPreferences = {
  zoom: number;
  brightness: number;
  warmth: number;
  theme: ReadingTheme;
};

function getPreferences(userId: string): ReaderPreferences {
  const defaults: ReaderPreferences = {
    zoom: 1,
    brightness: 1,
    warmth: 0,
    theme: 'light',
  };

  try {
    const saved = localStorage.getItem(
      `acervo-reader-preferences-${userId}`,
    );

    if (!saved) return defaults;

    const parsed = JSON.parse(saved) as Partial<ReaderPreferences>;

    return {
      zoom:
        typeof parsed.zoom === 'number'
          ? Math.min(2, Math.max(0.7, parsed.zoom))
          : defaults.zoom,
      brightness:
        typeof parsed.brightness === 'number'
          ? Math.min(1.2, Math.max(0.7, parsed.brightness))
          : defaults.brightness,
      warmth:
        typeof parsed.warmth === 'number'
          ? Math.min(0.35, Math.max(0, parsed.warmth))
          : defaults.warmth,
      theme:
        parsed.theme === 'light' ||
        parsed.theme === 'sepia' ||
        parsed.theme === 'dark'
          ? parsed.theme
          : defaults.theme,
    };
  } catch {
    return defaults;
  }
}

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
  const readerRoot = useRef<HTMLElement>(null);

  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [page, setPage] = useState(data.progress?.page ?? 1);
  const [size, setSize] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [highlights, setHighlights] = useState(data.highlights);

  const [selection, setSelection] = useState<{
    text: string;
    rects: HighlightRect[];
    page: number;
  } | null>(null);

  const [readyPage, setReadyPage] = useState(0);
  const [renderScale, setRenderScale] = useState(0);
  const pointerStart = useRef<{ x: number; y: number; time: number } | null>(null);
  const pinchPointers = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStart = useRef<{ distance: number; zoom: number } | null>(null);
  const pinchGesture = useRef(false);
  const panStart = useRef<{
    x: number;
    y: number;
    scrollLeft: number;
    scrollTop: number;
  } | null>(null);
  const spokenRef = useRef<HTMLDivElement>(null);

  function handlePinchPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'touch') return;

    const pointers = pinchPointers.current;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointers.size === 1 && zoom > 1 && wrap.current) {
      panStart.current = {
        x: event.clientX,
        y: event.clientY,
        scrollLeft: wrap.current.scrollLeft,
        scrollTop: wrap.current.scrollTop,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
    }

    if (pointers.size === 2) {
      panStart.current = null;
      pinchGesture.current = true;
      pointerStart.current = null;
      const points = Array.from(pointers.values());
      const first = points[0];
      const second = points[1];
      if (!first || !second) return;
      pinchStart.current = {
        distance: Math.hypot(second.x - first.x, second.y - first.y),
        zoom,
      };
    }
  }

  function handlePinchPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'touch') return;

    const pointers = pinchPointers.current;
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    const pan = panStart.current;
    if (pan && pointers.size === 1 && wrap.current) {
      const deltaX = event.clientX - pan.x;
      const deltaY = event.clientY - pan.y;
      if (Math.abs(deltaX) + Math.abs(deltaY) > 4) {
        pinchGesture.current = true;
        wrap.current.scrollLeft = pan.scrollLeft - deltaX;
        wrap.current.scrollTop = pan.scrollTop - deltaY;
      }
      return;
    }

    const start = pinchStart.current;
    if (!start || pointers.size < 2) return;

    const points = Array.from(pointers.values());
    const first = points[0];
    const second = points[1];
    if (!first || !second || start.distance <= 0) return;

    const distance = Math.hypot(second.x - first.x, second.y - first.y);
    const nextZoom = Math.min(2, Math.max(0.7, start.zoom * distance / start.distance));
    setZoom(Math.round(nextZoom * 10) / 10);
  }

  function handlePinchPointerEnd(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'touch') return;
    pinchPointers.current.delete(event.pointerId);
    panStart.current = null;
    if (pinchPointers.current.size < 2) pinchStart.current = null;
  }

  // Leitura em voz alta com as vozes do próprio aparelho, inclusive com a tela bloqueada
  const narration = useNativeNarration({
    doc,
    page,
    userId: data.access.userId,
    title: data.book.title,
    savedAudio:
      data.progress?.audio_page
        ? { page: data.progress.audio_page, chunk: data.progress.audio_chunk ?? 0 }
        : null,
    onFollowPage: setPage,
    onSaveAudio: (audioPage, audioChunk) => {
      void saveProgress({
        user_id: data.access.userId,
        book_id: data.book.id,
        page: audioPage,
        total_pages: doc?.numPages ?? data.progress?.total_pages ?? audioPage,
        audio_page: audioPage,
        audio_chunk: audioChunk,
        updated_at: new Date().toISOString(),
      }).catch(() => {});
    },
  });

  const [spoken, setSpoken] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  useEffect(() => {
  return () => {
    void immersiveMode.setEnabled(false).catch(() => {});
  };
}, []);

  async function toggleFullscreen() {
  try {
    const nextFullscreen = !fullscreen;

    await immersiveMode.setEnabled(nextFullscreen);
    setFullscreen(nextFullscreen);
  } catch {
    setError('Não foi possível ativar a tela cheia neste aparelho.');
  }
  }
  
  useEffect(() => {
    const target = narration.active;
    if (!target || target.page !== page || target.word < 0 || narration.status === 'idle') {
      setSpoken(null);
      return;
    }
    let current = true;
    void narration.wordBox(target.page, target.word).then(box => {
      if (current) setSpoken(box ?? null);
    }).catch(() => {});
    return () => {
      current = false;
    };
  }, [narration.active, narration.status, narration.wordBox, page]);

  useEffect(() => {
    spokenRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [spoken]);

  // Navegação manual: durante a narração, recomeça na página escolhida
  function goToPage(target: number) {
    const total = doc?.numPages ?? target;
    const next = Math.min(Math.max(1, target), total);
    setPage(next);
    narration.restartAt(next);
  }

  // Toque curto numa palavra inicia a leitura dali; seleção arrastada continua marcando texto
  function playFromTap(event: React.MouseEvent<HTMLDivElement>) {
    if (pinchGesture.current) {
      pinchGesture.current = false;
      pointerStart.current = null;
      return;
    }
    const start = pointerStart.current;
    pointerStart.current = null;
    if (
      !narration.available ||
      !start ||
      event.detail > 1 ||
      Date.now() - start.time > 450 ||
      Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6 ||
      window.getSelection()?.toString().trim()
    ) {
      return;
    }
    const container = textLayer.current;
    if (!container || !(event.target instanceof HTMLElement)) return;
    const target = event.target.closest('span[role="presentation"]');
    if (!target) return;
    let index = 0;
    for (const span of container.querySelectorAll('span[role="presentation"]')) {
      const node = span.firstChild;
      const matches = Array.from((span.textContent ?? '').matchAll(/\S+/g));
      if (span === target && node?.nodeType === Node.TEXT_NODE) {
        for (let i = 0; i < matches.length; i++) {
          const match = matches[i];
          if (!match) continue;
          const range = document.createRange();
          range.setStart(node, match.index);
          range.setEnd(node, match.index + match[0].length);
          if (
            Array.from(range.getClientRects()).some(
              rect =>
                event.clientX >= rect.left &&
                event.clientX <= rect.right &&
                event.clientY >= rect.top &&
                event.clientY <= rect.bottom,
            )
          ) {
            void narration.playFromWord(index + i);
            return;
          }
        }
        return;
      }
      index += matches.length;
    }
  }

  // Preferências recuperadas do aparelho
  const [preferences] = useState(() =>
    getPreferences(data.access.userId),
  );

  const [zoom, setZoom] = useState(preferences.zoom);
  const [brightness, setBrightness] = useState(
    preferences.brightness,
  );
  const [warmth, setWarmth] = useState(preferences.warmth);
  const [readingTheme, setReadingTheme] = useState<ReadingTheme>(
    preferences.theme,
  );

  // Salva as preferências automaticamente
  useEffect(() => {
    try {
      const saved: ReaderPreferences = {
        zoom,
        brightness,
        warmth,
        theme: readingTheme,
      };

      localStorage.setItem(
        `acervo-reader-preferences-${data.access.userId}`,
        JSON.stringify(saved),
      );
    } catch {
      console.warn('Não foi possível salvar as preferências de leitura.');
    }
  }, [
    data.access.userId,
    zoom,
    brightness,
    warmth,
    readingTheme,
  ]);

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

  // Renderização do PDF e controle do zoom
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
      setRenderScale(scale);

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
    setReadingTheme('light');
  }

  const pageFilter =
    readingTheme === 'dark'
      ? `invert(0.88) hue-rotate(180deg) brightness(${brightness})`
      : readingTheme === 'sepia'
        ? `sepia(0.45) brightness(${brightness})`
        : `brightness(${brightness})`;

  const colors = {
    light: {
      background: '#F9F5ED',
      panel: '#F5EDE1',
      text: '#5B3A2E',
      muted: '#8B7464',
      border: '#E8DCCB',
    },
    sepia: {
      background: '#F0E2C8',
      panel: '#E9D9BA',
      text: '#59432F',
      muted: '#80694F',
      border: '#D8C4A2',
    },
    dark: {
      background: '#202020',
      panel: '#292929',
      text: '#F1E8DC',
      muted: '#B7AA9B',
      border: '#44403B',
    },
  }[readingTheme];

  return (
    <main
      ref={readerRoot}
      className={fullscreen
        ? "fixed inset-0 z-50 overflow-y-auto pb-28"
        : "min-h-dvh pb-28"}
      style={{
        backgroundColor: colors.background,
        color: colors.text,
      }}
    >
      {/* Cabeçalho */}
      <header
        className="sticky top-0 z-20 flex items-center gap-3 border-b px-3 py-3 backdrop-blur"
        style={{
          backgroundColor: colors.background,
          borderColor: colors.border,
        }}
      >
        <Button
          variant="ghost"
          size="icon"
          aria-label="Voltar à biblioteca"
          title="Voltar"
          onClick={back}
          style={{ color: '#B55234' }}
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
                <Button
          variant="ghost"
          size="icon"
          aria-label={fullscreen ? 'Sair da tela cheia' : 'Ativar tela cheia'}
          title={fullscreen ? 'Sair da tela cheia' : 'Tela cheia'}
          onClick={toggleFullscreen}
          style={{ color: '#B55234' }}
        >
          {fullscreen ? <Minimize /> : <Maximize />}
        </Button>
      </header>
      
      {/* Aparência e conforto recolhível */}
      <section
        className="border-b"
        style={{
          backgroundColor: colors.background,
          borderColor: colors.border,
        }}
      >
        <Button
          variant="ghost"
          onClick={() => setAppearanceOpen(value => !value)}
          aria-expanded={appearanceOpen}
          className="flex h-auto w-full items-center justify-between rounded-none px-4 py-3"
          style={{ color: colors.text }}
        >
          <span className="flex items-center gap-2 text-sm font-semibold">
            <Eye className="size-4 text-[#B55234]" />
            APARÊNCIA E CONFORTO
          </span>
          <span className="text-[#B55234]">
            {appearanceOpen ? '−' : '+'}
          </span>
        </Button>

        {appearanceOpen && (
          <div className="px-4 pb-4 pt-1">
            <div className="mb-3 flex items-center justify-end">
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

            {/* Tema */}
            <div className="mb-4 grid grid-cols-3 gap-2">
              <Button
                variant={readingTheme === 'light' ? 'default' : 'outline'}
                size="sm"
                aria-pressed={readingTheme === 'light'}
                onClick={() => setReadingTheme('light')}
                className={
                  readingTheme === 'light'
                    ? 'bg-[#B55234] text-white'
                    : 'border-[#B55234] text-[#B55234]'
                }
              >
                <Sun className="size-4" />
                Claro
              </Button>

              <Button
                variant={readingTheme === 'sepia' ? 'default' : 'outline'}
                size="sm"
                aria-pressed={readingTheme === 'sepia'}
                onClick={() => setReadingTheme('sepia')}
                className={
                  readingTheme === 'sepia'
                    ? 'bg-[#B55234] text-white'
                    : 'border-[#B55234] text-[#B55234]'
                }
              >
                Sépia
              </Button>

              <Button
                variant={readingTheme === 'dark' ? 'default' : 'outline'}
                size="sm"
                aria-pressed={readingTheme === 'dark'}
                onClick={() => setReadingTheme('dark')}
                className={
                  readingTheme === 'dark'
                    ? 'bg-[#B55234] text-white'
                    : 'border-[#B55234] text-[#B55234]'
                }
              >
                <Moon className="size-4" />
                Noturno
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
                  className="size-9 border-[#B55234] text-[#B55234]"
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
                  className="size-9 border-[#B55234] text-[#B55234]"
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
                  Luminosidade da página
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
                aria-label="Ajustar luminosidade da página"
                className="w-full accent-[#B55234]"
              />
            </div>

            {/* Filtro âmbar */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-medium">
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
                aria-label="Ajustar filtro âmbar"
                className="w-full accent-[#B55234]"
              />

              <p
                className="mt-1 text-[10px]"
                style={{ color: colors.muted }}
              >
                Ajuste a tonalidade do papel conforme sua preferência.
              </p>
            </div>
          </div>
        )}
      </section>

      {error && (
        <p role="alert" className="px-5 py-3 text-sm text-destructive">
          {error}
        </p>
      )}

      {/* Página do livro */}
      <div
        ref={wrap}
        className="max-h-[calc(100dvh-220px)] overflow-auto overscroll-contain px-3 py-5"
        style={{ touchAction: 'pan-x pan-y' }}
      >
        <div
          ref={surface}
          className="relative mx-auto shadow-lg"
          onPointerDown={handlePinchPointerDown}
          onPointerMove={handlePinchPointerMove}
          onPointerUp={handlePinchPointerEnd}
          onPointerCancel={handlePinchPointerEnd}
          style={{
            touchAction: 'none',
            backgroundColor:
              readingTheme === 'dark'
                ? '#292929'
                : readingTheme === 'sepia'
                  ? '#F0E2C8'
                  : '#FFFFFF',
          }}
        >
          <canvas
            ref={canvas}
            aria-label={`Página ${page} de ${data.book.title}`}
            style={{ filter: pageFilter }}
          />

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

          {spoken && renderScale > 0 && (
            <div
              ref={spokenRef}
              aria-hidden
              className="pointer-events-none absolute rounded-sm bg-primary/35 ring-1 ring-primary transition-all duration-100"
              style={{
                left: spoken.x * renderScale - 2,
                top: spoken.y * renderScale - 1,
                width: spoken.w * renderScale + 4,
                height: spoken.h * renderScale * 1.15 + 2,
              }}
            />
          )}

          <div
            ref={textLayer}
            className="reader-text-layer"
            aria-label="Texto do livro"
            onPointerDown={event => {
              pointerStart.current = { x: event.clientX, y: event.clientY, time: Date.now() };
            }}
            onPointerCancel={() => {
              pointerStart.current = null;
            }}
            onClick={playFromTap}
          />
        </div>
      </div>

      <p
        role="status"
        className="px-5 py-2 text-center text-xs"
        style={{ color: colors.muted }}
      >
        {status}
      </p>

{doc && (
  <NarrationBar
    narration={narration}
    page={page}
    totalPages={doc.numPages}
    hasSelection={Boolean(selection && selection.page === page)}
    highlights={highlights}
    onPageChange={goToPage}
    onMark={mark}
    onRemoveHighlight={remove}
  />
)}
    </main>
  );
}
