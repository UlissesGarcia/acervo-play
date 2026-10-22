import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ArrowLeft, ChevronLeft, ChevronRight, Loader2, Pause, Search, Sun, Volume2, ZoomIn, ZoomOut, Maximize, Minimize } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { NarrationSettings } from "@/components/DeviceNarration";
import { DEFAULT_PREFS, PREF_KEY, selectDeviceVoice, wordAtCharacter, characterAtWord, deviceRate, type NarrationPrefs } from "@/lib/device-narration";
import { readBook, writeBook, readProgress, writeProgress, type ReaderProgress } from "@/lib/reader-cache";
import { getSubscriptionNotice } from "@/lib/notifications.functions";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useBookHighlights } from "@/components/ReaderHighlights";
import { makeChunks, narrationTarget, type Word } from "@/lib/reader-narration";
import { useReadingActivity } from "@/hooks/use-reading-activity";
import { ReaderBookSearch } from "@/components/ReaderBookSearch";

export const Route = createFileRoute("/_authenticated/livro/$id")({
  head: () => ({ meta: [{ title: "Lendo — Acervo Digital" }, { name: "description", content: "Leitor de livros." }, { property: "og:title", content: "Lendo — Acervo Digital" }, { property: "og:description", content: "Leitor de livros." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Reader,
});

function Reader() {
  const { id } = Route.useParams();
  const { user } = Route.useRouteContext();
  const getSubscription = useServerFn(getSubscriptionNotice);
  const q = useQuery({
    queryKey: ["book", user.id, id],
    queryFn: async () => {
      if (!navigator.onLine) {
        const cached = await readBook(user.id, id);
        if (!cached || cached.validUntil <= Date.now()) throw new Error("Conecte-se para validar o acesso e salvar este livro.");
        const progress = await readProgress(user.id, id) ?? cached.progress;
        return { book: cached.book, pdf: cached.pdf, startPage: progress.page, userId: user.id, audioPage: progress.audioPage, audioChunk: progress.audioChunk, audioTime: progress.audioTime, audioChar: progress.audioChar ?? 0, validUntil: cached.validUntil };
      }
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("Entre novamente para ler.");
      const userId = u.user.id;
      const { data: book, error } = await supabase.from("books").select("*").eq("id", id).single();
      if (error) throw error;
      const [{ data: s }, { data: prog }] = await Promise.all([
        supabase.storage.from("books").createSignedUrl(book.file_path, 60 * 60),
        supabase.from("reading_progress").select("page, audio_page, audio_chunk, updated_at").eq("book_id", id).eq("user_id", userId).maybeSingle(),
      ]);
      if (!s?.signedUrl) throw new Error("Não foi possível abrir o arquivo.");
      const response = await fetch(s.signedUrl);
      if (!response.ok) throw new Error("Não foi possível baixar o livro.");
      const pdf = await response.blob();
      const subscription = await getSubscription();
      const validUntil = Math.min(Date.now() + 7 * 86400000, subscription.expiresAt ? new Date(subscription.expiresAt).getTime() : Infinity);
      const local = await readProgress(userId, id).catch(() => undefined);
      const progress = local && local.updatedAt > (prog?.updated_at ?? "") ? local : { page: prog?.page ?? 1, audioPage: prog?.audio_page ?? null, audioChunk: prog?.audio_chunk ?? 0, audioTime: 0, audioChar: 0, updatedAt: prog?.updated_at ?? new Date().toISOString() };
      await writeBook({ book, pdf, userId, validUntil, progress }).catch(() => {});
      return { book, pdf, startPage: progress.page, userId, audioPage: progress.audioPage, audioChunk: progress.audioChunk, audioTime: progress.audioTime, audioChar: progress.audioChar ?? 0, validUntil };
    },
    staleTime: Infinity,
  });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const readerRef = useRef<HTMLDivElement>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [offline, setOffline] = useState(false);
  const [layoutVersion, setLayoutVersion] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const docRef = useRef<any>(null);
  const renderRef = useRef<any>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [brightness, setBrightness] = useState(100);
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  // Load document
  useEffect(() => {
    if (!q.data?.pdf) return;
    const data = q.data;
    let cancelled = false;
    (async () => {
      const pdfjs = await import("pdfjs-dist");
      const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
      pdfjs.GlobalWorkerOptions.workerSrc = worker;
      const doc = await pdfjs.getDocument({ data: new Uint8Array(await data.pdf.arrayBuffer()) }).promise;
      if (cancelled) return;
      docRef.current = doc;
      setTotal(doc.numPages);
      setPage(Math.min(Math.max(1, data.startPage), doc.numPages));
      setReady(true);
    })().catch(() => toast.error("Não foi possível abrir o PDF."));
    return () => { cancelled = true; };
  }, [q.data?.pdf]);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update(); window.addEventListener("online", update); window.addEventListener("offline", update);
    const resize = () => setLayoutVersion((v) => v + 1);
    const observer = new ResizeObserver(resize);
    if (wrapRef.current) observer.observe(wrapRef.current);
    const full = () => { setFullscreen(document.fullscreenElement === readerRef.current); resize(); };
    document.addEventListener("fullscreenchange", full);
    return () => { observer.disconnect(); window.removeEventListener("online", update); window.removeEventListener("offline", update); document.removeEventListener("fullscreenchange", full); };
  }, []);

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (readerRef.current?.requestFullscreen) await readerRef.current.requestFullscreen();
      else setFullscreen((value) => !value);
    } catch { setFullscreen((value) => !value); }
  }

  // Render page
  useEffect(() => {
    if (!ready || !docRef.current || !canvasRef.current) return;
    (async () => {
      const p = await docRef.current.getPage(page);
      const width = (wrapRef.current?.clientWidth ?? 800) - 16;
      const base = p.getViewport({ scale: 1 });
      const scale = (Math.min(width, 900) / base.width) * zoom;
      const dpr = window.devicePixelRatio || 1;
      const vp = p.getViewport({ scale: scale * dpr });
      const c = canvasRef.current;
      if (!c) return;
      c.width = vp.width; c.height = vp.height;
      c.style.width = `${vp.width / dpr}px`; c.style.height = `${vp.height / dpr}px`;
      renderRef.current?.cancel();
      const context = c.getContext("2d");
      if (!context) return;
      renderRef.current = p.render({ canvasContext: context, viewport: vp });
      try { await renderRef.current.promise; } catch { /* cancelled */ }
      wrapRef.current?.scrollTo({ top: 0 });
    })();
  }, [page, ready, zoom, layoutVersion]);

  // Auto-save progress
  useEffect(() => {
    if (!ready || !q.data) return;
    const t = setTimeout(async () => {
      const data = q.data;
      if (!data) return;
      const previous = await readProgress(data.userId, id).catch(() => undefined);
      const progress: ReaderProgress = { page, audioPage: previous?.audioPage ?? data.audioPage, audioChunk: previous?.audioChunk ?? data.audioChunk, audioTime: previous?.audioTime ?? data.audioTime, audioChar: previous?.audioChar ?? data.audioChar, updatedAt: new Date().toISOString() };
      await writeProgress(data.userId, id, progress).catch(() => {});
      if (navigator.onLine) await supabase.from("reading_progress").upsert({ user_id: data.userId, book_id: id, page, total_pages: total, audio_page: progress.audioPage, audio_chunk: progress.audioChunk, updated_at: progress.updatedAt });
      setSaved(true); setTimeout(() => setSaved(false), 1200);
    }, 600);
    return () => clearTimeout(t);
  }, [page, ready, offline]);

  // Keyboard
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest('input, select, textarea, [role="slider"]')) return;
      if (e.key === "ArrowRight") setPage((p) => Math.min(total, p + 1));
      if (e.key === "ArrowLeft") setPage((p) => Math.max(1, p - 1));
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [total]);

  // Device voice reading with word highlighting
  const [playing, setPlaying] = useState(false);
  const [playbackVersion, setPlaybackVersion] = useState(0);
  const seekToken = useRef(0);
  const [rate, setRate] = useState(1);
  const [noText, setNoText] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);
  useReadingActivity(user.id, id, page, ready, playing && !loadingAudio);
  const [audioError, setAudioError] = useState("");
  const [prefs, setPrefs] = useState<NarrationPrefs>(DEFAULT_PREFS);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [words, setWords] = useState<Word[]>([]);
  const [active, setActive] = useState(-1);
  const [cssScale, setCssScale] = useState(1);
  const playingRef = useRef(false);
  const tokenRef = useRef(0);
  const chunkRef = useRef(0);
  const resumeRef = useRef<{ page: number; chunk: number; char?: number; word?: number } | null>(null);
  const savedAudioRef = useRef<{ page: number; chunk: number; char?: number } | null>(null);
  const charRef = useRef(0);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const hlRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try { setPrefs({ ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(`${PREF_KEY}:${user.id}`) ?? "{}") }); } catch {}
  }, [user.id]);
  useEffect(() => { try { localStorage.setItem(`${PREF_KEY}:${user.id}`, JSON.stringify(prefs)); } catch {} }, [prefs, user.id]);
  useEffect(() => {
    if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) return;
    setSpeechSupported(true);
    const update = () => setVoices(window.speechSynthesis.getVoices());
    update(); window.speechSynthesis.addEventListener("voiceschanged", update);
    return () => window.speechSynthesis.removeEventListener("voiceschanged", update);
  }, []);
  useEffect(() => { setActive(-1); }, [page]);
  useEffect(() => { hlRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [active]);

  // Track CSS scale of rendered page for highlight placement
  useEffect(() => {
    if (!ready || !docRef.current) return;
    docRef.current.getPage(page).then((p: any) => {
      const width = (wrapRef.current?.clientWidth ?? 800) - 16;
      setCssScale((Math.min(width, 900) / p.getViewport({ scale: 1 }).width) * zoom);
    });
  }, [page, ready, zoom, layoutVersion]);

  const getWords = async (pg: number): Promise<Word[]> => {
    const pdfjs = await import("pdfjs-dist");
    const p = await docRef.current.getPage(pg);
    const vp = p.getViewport({ scale: 1 });
    const tc = await p.getTextContent();
    const out: Word[] = [];
    for (const it of tc.items as any[]) {
      const str: string = it.str ?? "";
      if (!str.trim()) continue;
      const tx = pdfjs.Util.transform(vp.transform, it.transform);
      const h = Math.hypot(tx[2], tx[3]);
      const len = str.length || 1;
      const re = /\S+/g; let m: RegExpExecArray | null;
      while ((m = re.exec(str))) {
        out.push({ text: m[0], x: tx[4] + (it.width * m.index) / len, y: tx[5] - h, w: (it.width * m[0].length) / len, h });
      }
    }
    return out;
  };

  const lastAudioWrite = useRef(0);
  const saveAudioPos = (pg: number, ck: number, char = 0, force = true) => {
    if (!q.data) return;
    savedAudioRef.current = { page: pg, chunk: ck, char };
    if (!force && Date.now() - lastAudioWrite.current < 3000) return;
    lastAudioWrite.current = Date.now();
    void writeProgress(q.data.userId, id, { page, audioPage: pg, audioChunk: ck, audioTime: 0, audioChar: char, updatedAt: new Date().toISOString() }).catch(() => {});
    if (navigator.onLine) supabase.from("reading_progress").upsert({
      user_id: q.data.userId, book_id: id, page, total_pages: total,
      audio_page: pg, audio_chunk: ck, updated_at: new Date().toISOString(),
    }).then(() => {});
  };

  const stop = () => {
    tokenRef.current++;
    window.speechSynthesis?.cancel();
    utteranceRef.current = null;
    playingRef.current = false; setPlaying(false); setLoadingAudio(false); setActive(-1);
  };

  // Unlock the platform speech engine directly from the user's tap (not after PDF awaits).
  const activateSpeech = () => {
    if (!speechSupported) return;
    window.speechSynthesis.cancel();
    const warmup = new SpeechSynthesisUtterance(" ");
    warmup.volume = 0;
    window.speechSynthesis.speak(warmup);
  };

  useEffect(() => {
    if (!playing || !ready || !docRef.current || !speechSupported) return;
    const token = ++tokenRef.current;
    const alive = () => token === tokenRef.current && playingRef.current;
    let timer: ReturnType<typeof setInterval> | undefined;
    let settle: (() => void) | undefined;
    const advance = () => {
      if (!alive()) return;
      if (page < total) setPage(page + 1);
      else { stop(); saveAudioPos(page, 0); }
    };
    (async () => {
      setLoadingAudio(true);
      const ws = await getWords(page);
      if (!alive()) return;
      setWords(ws); setLoadingAudio(false);
      if (!ws.length) { setNoText(true); advance(); return; }
      setNoText(false);
      const chunks = makeChunks(ws);
      const resume = resumeRef.current?.page === page ? resumeRef.current : null;
      resumeRef.current = null;
      const startAt = Math.max(0, Math.min(resume?.chunk ?? 0, chunks.length - 1));
      for (let i = startAt; i < chunks.length; i++) {
        const chunk = chunks[i];
        if (!chunk || !alive()) return;
        if (!q.data || q.data.validUntil <= Date.now()) throw new Error("Conecte-se para validar sua assinatura.");
        const installed = window.speechSynthesis.getVoices();
        const voice = selectDeviceVoice(installed, prefs.voice, !navigator.onLine);
        if (!navigator.onLine && !voice) throw new Error("Nenhuma voz local disponível. Instale uma voz no aparelho ou conecte-se à internet.");
        const offset = i === startAt ? Math.min(chunk.text.length - 1, Math.max(0, resume?.word !== undefined ? characterAtWord(chunk.text, resume.word) : resume?.char ?? 0)) : 0;
        chunkRef.current = i; charRef.current = offset;
        saveAudioPos(page, i, offset);
        setActive(chunk.start + wordAtCharacter(chunk.text, offset));
        await new Promise<void>((resolve, reject) => {
          settle = resolve;
          const utterance = new SpeechSynthesisUtterance(chunk.text.slice(offset));
          utteranceRef.current = utterance;
          if (voice) utterance.voice = voice;
          utterance.lang = voice?.lang ?? "pt-BR";
          utterance.rate = deviceRate(rate, prefs.pace);
          let hasBoundary = false;
          const mark = (character: number) => {
            if (!alive()) return;
            charRef.current = Math.min(chunk.text.length - 1, character);
            setActive(chunk.start + wordAtCharacter(chunk.text, charRef.current));
            saveAudioPos(page, i, charRef.current, false);
          };
          const clean = () => { clearInterval(timer); timer = undefined; utterance.onstart = utterance.onboundary = utterance.onend = utterance.onerror = null; };
          utterance.onboundary = (event) => { hasBoundary = true; mark(offset + event.charIndex); };
          utterance.onstart = () => {
            const started = Date.now();
            // Some device voices omit boundary events; use approximate progress only for those.
            timer = setInterval(() => {
              if (!hasBoundary) mark(offset + Math.floor((Date.now() - started) / 1000 * 13 * utterance.rate));
            }, 100);
          };
          utterance.onend = () => { clean(); resolve(); };
          utterance.onerror = (event) => { clean(); if (!alive() || event.error === "canceled" || event.error === "interrupted") resolve(); else reject(new Error("Não foi possível usar esta voz. Escolha outra voz do aparelho.")); };
          window.speechSynthesis.speak(utterance);
        });
        if (!alive()) return;
        saveAudioPos(page, i + 1 < chunks.length ? i + 1 : 0, 0);
      }
      advance();
    })().catch((error) => { if (alive()) { setAudioError(error instanceof Error ? error.message : "Não foi possível narrar."); stop(); } });
    return () => {
      if (playingRef.current && token === tokenRef.current) resumeRef.current = { page, chunk: chunkRef.current, char: charRef.current };
      tokenRef.current++; clearInterval(timer); settle?.();
      window.speechSynthesis.cancel(); utteranceRef.current = null;
    };
  }, [playing, page, ready, playbackVersion, rate, prefs, speechSupported, offline]);

  useEffect(() => () => { tokenRef.current++; window.speechSynthesis?.cancel(); }, []);

  const togglePlay = () => {
    seekToken.current++;
    if (playing) { saveAudioPos(page, chunkRef.current, charRef.current); stop(); return; }
    activateSpeech();
    setAudioError("");
    const saved = savedAudioRef.current ?? (q.data?.audioPage ? { page: q.data.audioPage, chunk: q.data.audioChunk ?? 0, char: q.data.audioChar } : null);
    if (saved && saved.page !== page) { setPage(Math.min(saved.page, total)); resumeRef.current = saved; }
    else if (saved) resumeRef.current = saved;
    playingRef.current = true; setPlaying(true);
  };
  const speeds = [0.75, 1, 1.25, 1.5, 2];
  const cycleRate = () => setRate((r) => speeds[(speeds.indexOf(r) + 1) % speeds.length] ?? 1);
  const hw = playing && active >= 0 ? words[active] : undefined;
  const playFromWord = async (word: number) => {
    if (!ready || !speechSupported) return;
    activateSpeech();
    const token = ++seekToken.current;
    const selectedPage = page;
    try {
      const ws = await getWords(selectedPage);
      if (token !== seekToken.current) return;
      const target = narrationTarget(makeChunks(ws), word);
      if (!target) return;
      tokenRef.current++;
      window.speechSynthesis.cancel();
      const chunk = makeChunks(ws)[target.chunk];
      if (!chunk) return;
      resumeRef.current = { page: selectedPage, chunk: target.chunk, word: word - chunk.start };
      setWords(ws); setActive(word); setAudioError("");
      playingRef.current = true; setPlaying(true);
      setPlaybackVersion((value) => value + 1);
    } catch { toast.error("Não foi possível iniciar a leitura neste trecho."); }
  };
  useEffect(() => { seekToken.current++; }, [page]);
  const highlights = useBookHighlights({ doc: ready ? docRef.current : null, page, scale: cssScale, userId: user.id, bookId: id, onPage: setPage, onWordClick: playFromWord });

  return (
    <div ref={readerRef} className={`flex h-[100dvh] flex-col bg-background ${fullscreen ? "fixed inset-0 z-50" : ""}`}>
      <div className="flex items-center justify-between gap-2 border-b bg-card px-2 py-2">
        <Button asChild variant="ghost" size="sm"><Link to="/biblioteca"><ArrowLeft className="h-4 w-4" /></Link></Button>
        <p className="min-w-0 truncate font-serif font-semibold">{q.data?.book.title}</p>
        <div className="flex shrink-0">
          <Button variant="ghost" size="sm" disabled={!ready} aria-label="Buscar no livro" title="Buscar no livro" aria-expanded={searchOpen} onClick={() => setSearchOpen((value) => !value)}><Search className="h-4 w-4" /></Button>
          <Button variant="ghost" size="sm" onClick={toggleFullscreen} aria-label={fullscreen ? "Sair da tela cheia" : "Tela cheia"} title={fullscreen ? "Sair da tela cheia" : "Tela cheia"}>{fullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}</Button>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="sm" aria-label="Ajustar claridade" title="Ajustar claridade"><Sun className="h-4 w-4" /></Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-64 space-y-4">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span id="reader-brightness-label" className="font-semibold">Claridade</span>
                <output aria-live="polite">{brightness}%</output>
              </div>
              <Slider aria-labelledby="reader-brightness-label" aria-valuetext={`${brightness}%`} min={30} max={100} step={5} value={[brightness]} onValueChange={([value]) => { if (value !== undefined) setBrightness(value); }} />
              <Button variant="outline" size="sm" className="w-full" disabled={brightness === 100} onClick={() => setBrightness(100)}>Restaurar claridade</Button>
            </PopoverContent>
          </Popover>
          <Button variant="ghost" size="sm" onClick={() => setZoom((z) => Math.max(0.6, z - 0.2))}><ZoomOut className="h-4 w-4" /></Button>
          <Button variant="ghost" size="sm" onClick={() => setZoom((z) => Math.min(3, z + 0.2))}><ZoomIn className="h-4 w-4" /></Button>
        </div>
      </div>
      {searchOpen && ready && docRef.current && <ReaderBookSearch doc={docRef.current} onPage={(target) => { if (playing) { saveAudioPos(page, chunkRef.current, charRef.current); stop(); } setPage(target); }} onClose={() => setSearchOpen(false)} />}
      {q.error && <p className="p-10 text-center text-muted-foreground">{q.error.message}</p>}
      <div ref={wrapRef} className="flex-1 overflow-auto bg-muted p-2">
        {!ready && !q.error && <p className="p-10 text-center text-muted-foreground">Abrindo livro...</p>}
        <div className="relative mx-auto w-fit">
          <canvas ref={canvasRef} className="block bg-card shadow-md" style={{ filter: `brightness(${brightness / 100})` }} />
          {highlights.layer}
          {hw && (
            <div ref={hlRef} className="pointer-events-none absolute rounded-sm bg-primary/35 ring-1 ring-primary transition-all duration-100"
              style={{ left: hw.x * cssScale - 2, top: hw.y * cssScale - 1, width: hw.w * cssScale + 4, height: hw.h * cssScale * 1.15 + 2 }} />
          )}
        </div>
      </div>
      {ready && (
        <div className="flex flex-wrap items-center justify-center gap-2 border-t bg-card px-3 py-2">
          <Button size="sm" onClick={togglePlay} disabled={!speechSupported} className="rounded-full">
            {playing && loadingAudio ? <Loader2 className="h-4 w-4 animate-spin" /> : playing ? <Pause className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            <span className="ml-1">{playing ? "Pausar" : "Ouvir"}</span>
          </Button>
          <Button size="sm" variant="outline" onClick={cycleRate} className="w-16 rounded-full">{rate}x</Button>
          <NarrationSettings prefs={prefs} voices={voices} offline={offline} onChange={setPrefs} />
          {highlights.controls}
          {offline && <span className="text-xs text-muted-foreground">Sem internet</span>}
          {!speechSupported && <span className="text-xs text-muted-foreground">Narração indisponível neste navegador</span>}
          {playing && noText && <span className="text-xs text-muted-foreground">Página sem texto</span>}
          {audioError && <span className="w-full text-center text-xs text-destructive">{audioError}</span>}
        </div>
      )}
      {ready && (
        <div className="flex items-center justify-between gap-2 border-t bg-card px-3 py-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)}><ChevronLeft className="h-4 w-4" /></Button>
          <div className="flex items-center gap-2 text-sm">
            <input type="number" min={1} max={total} value={page}
              onChange={(e) => { const n = Number(e.target.value); if (n >= 1 && n <= total) setPage(n); }}
              className="w-14 rounded-md border bg-background px-1 py-0.5 text-center" />
            <span className="text-muted-foreground">de {total}</span>
            <span className={`text-xs text-success transition-opacity ${saved ? "opacity-100" : "opacity-0"}`}>✓ salvo</span>
          </div>
          <Button variant="outline" size="sm" disabled={page >= total} onClick={() => setPage(page + 1)}><ChevronRight className="h-4 w-4" /></Button>
        </div>
      )}
    </div>
  );
}

