import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ArrowLeft, ChevronLeft, ChevronRight, Loader2, Pause, Sun, Volume2, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { NarrationSettings, DEFAULT_PREFS, PREF_KEY, type NarrationPrefs } from "@/components/AiNarration";

export const Route = createFileRoute("/_authenticated/livro/$id")({
  head: () => ({ meta: [{ title: "Lendo — Estante" }, { name: "description", content: "Leitor de livros." }, { property: "og:title", content: "Lendo — Estante" }, { property: "og:description", content: "Leitor de livros." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: Reader,
});

function Reader() {
  const { id } = Route.useParams();
  const q = useQuery({
    queryKey: ["book", id],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const { data: book, error } = await supabase.from("books").select("*").eq("id", id).single();
      if (error) throw error;
      const [{ data: s }, { data: prog }] = await Promise.all([
        supabase.storage.from("books").createSignedUrl(book.file_path, 60 * 60),
        supabase.from("reading_progress").select("page, audio_page, audio_chunk").eq("book_id", id).eq("user_id", u.user!.id).maybeSingle(),
      ]);
      return { book, url: s?.signedUrl, startPage: prog?.page ?? 1, userId: u.user!.id, audioPage: prog?.audio_page ?? null, audioChunk: prog?.audio_chunk ?? 0 };
    },
    staleTime: Infinity,
  });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const docRef = useRef<any>(null);
  const renderRef = useRef<any>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [brightness, setBrightness] = useState(100);
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState(false);

  // Load document
  useEffect(() => {
    if (!q.data?.url) return;
    let cancelled = false;
    (async () => {
      const pdfjs = await import("pdfjs-dist");
      const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
      pdfjs.GlobalWorkerOptions.workerSrc = worker;
      const doc = await pdfjs.getDocument(q.data!.url!).promise;
      if (cancelled) return;
      docRef.current = doc;
      setTotal(doc.numPages);
      setPage(Math.min(Math.max(1, q.data!.startPage), doc.numPages));
      setReady(true);
    })();
    return () => { cancelled = true; };
  }, [q.data?.url]);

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
      const c = canvasRef.current!;
      c.width = vp.width; c.height = vp.height;
      c.style.width = `${vp.width / dpr}px`; c.style.height = `${vp.height / dpr}px`;
      renderRef.current?.cancel();
      renderRef.current = p.render({ canvasContext: c.getContext("2d")!, viewport: vp });
      try { await renderRef.current.promise; } catch { /* cancelled */ }
      wrapRef.current?.scrollTo({ top: 0 });
    })();
  }, [page, ready, zoom]);

  // Auto-save progress
  useEffect(() => {
    if (!ready || !q.data) return;
    const t = setTimeout(async () => {
      const { error } = await supabase.from("reading_progress").upsert({
        user_id: q.data!.userId, book_id: id, page, total_pages: total, updated_at: new Date().toISOString(),
      });
      if (!error) { setSaved(true); setTimeout(() => setSaved(false), 1200); }
    }, 600);
    return () => clearTimeout(t);
  }, [page, ready]);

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

  // AI voice reading with word highlighting
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const [noText, setNoText] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [audioError, setAudioError] = useState("");
  const [prefs, setPrefs] = useState<NarrationPrefs>(DEFAULT_PREFS);
  const prefsRef = useRef(prefs);
  const [words, setWords] = useState<Word[]>([]);
  const [active, setActive] = useState(-1);
  const [cssScale, setCssScale] = useState(1);
  const playingRef = useRef(false);
  const tokenRef = useRef(0);
  const chunkRef = useRef(0);
  const resumeRef = useRef<{ page: number; chunk: number } | null>(null);
  const savedAudioRef = useRef<{ page: number; chunk: number } | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hlRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try { setPrefs({ ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(PREF_KEY) ?? "{}") }); } catch {}
  }, []);
  useEffect(() => { prefsRef.current = prefs; localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); }, [prefs]);
  useEffect(() => { if (audioRef.current) { audioRef.current.playbackRate = rate; audioRef.current.defaultPlaybackRate = rate; } }, [rate]);
  useEffect(() => { setActive(-1); }, [page]);
  useEffect(() => { hlRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [active]);

  // Track CSS scale of rendered page for highlight placement
  useEffect(() => {
    if (!ready || !docRef.current) return;
    docRef.current.getPage(page).then((p: any) => {
      const width = (wrapRef.current?.clientWidth ?? 800) - 16;
      setCssScale((Math.min(width, 900) / p.getViewport({ scale: 1 }).width) * zoom);
    });
  }, [page, ready, zoom]);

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

  const saveAudioPos = (pg: number, ck: number) => {
    if (!q.data) return;
    savedAudioRef.current = { page: pg, chunk: ck };
    supabase.from("reading_progress").upsert({
      user_id: q.data.userId, book_id: id, page, total_pages: total,
      audio_page: pg, audio_chunk: ck, updated_at: new Date().toISOString(),
    }).then(() => {});
  };

  const fetchAudio = async (text: string) => {
    const { data } = await supabase.auth.getSession();
    const res = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
      body: JSON.stringify({ text, ...prefsRef.current }),
    });
    if (!res.ok) { const j = await res.json().catch(() => ({})); throw new Error(j.error ?? "Falha ao gerar áudio."); }
    return URL.createObjectURL(await res.blob());
  };

  const stop = () => {
    tokenRef.current++;
    audioRef.current?.pause();
    playingRef.current = false; setPlaying(false); setLoadingAudio(false); setActive(-1);
  };

  useEffect(() => {
    if (!playing || !ready || !docRef.current) return;
    const token = ++tokenRef.current;
    if (!audioRef.current) audioRef.current = new Audio();
    const audio = audioRef.current;
    let raf = 0;
    const alive = () => token === tokenRef.current && playingRef.current;
    const advance = () => {
      if (!alive()) return;
      if (page < total) setPage(page + 1);
      else { stop(); saveAudioPos(page, 0); }
    };
    const playChunk = (url: string, c: Chunk) => new Promise<void>((resolve) => {
      audio.src = url; audio.defaultPlaybackRate = rate; audio.playbackRate = rate;
      const tick = () => {
        if (!alive()) return;
        if (audio.duration > 0) {
          const target = (audio.currentTime / audio.duration) * c.total;
          let i = 0; while (i < c.cum.length - 1 && c.cum[i]! < target) i++;
          setActive(c.start + i);
        }
        raf = requestAnimationFrame(tick);
      };
      const done = () => { cancelAnimationFrame(raf); audio.onended = audio.onpause = null; resolve(); };
      audio.onended = done; audio.onpause = done;
      audio.play().then(() => { raf = requestAnimationFrame(tick); }).catch(done);
    });
    (async () => {
      const ws = await getWords(page);
      if (!alive()) return;
      setWords(ws);
      if (!ws.length) { setNoText(true); setTimeout(advance, 800); return; }
      setNoText(false);
      const chunks = makeChunks(ws);
      const startAt = resumeRef.current && resumeRef.current.page === page ? Math.min(resumeRef.current.chunk, chunks.length - 1) : 0;
      resumeRef.current = null;
      let next = fetchAudio(chunks[startAt]!.text); next.catch(() => {});
      for (let i = startAt; i < chunks.length; i++) {
        setLoadingAudio(true);
        const url = await next;
        if (!alive()) { URL.revokeObjectURL(url); return; }
        if (i + 1 < chunks.length) { next = fetchAudio(chunks[i + 1]!.text); next.catch(() => {}); }
        setLoadingAudio(false);
        chunkRef.current = i; saveAudioPos(page, i);
        await playChunk(url, chunks[i]!);
        URL.revokeObjectURL(url);
        if (!alive()) return;
      }
      advance();
    })().catch((e) => { if (token === tokenRef.current) { setAudioError(e.message); stop(); } });
    return () => cancelAnimationFrame(raf);
  }, [playing, page, ready]);

  useEffect(() => () => { tokenRef.current++; audioRef.current?.pause(); }, []);

  const togglePlay = () => {
    if (playing) { saveAudioPos(page, chunkRef.current); stop(); return; }
    setAudioError("");
    const saved = savedAudioRef.current ?? (q.data?.audioPage ? { page: q.data.audioPage, chunk: q.data.audioChunk ?? 0 } : null);
    if (saved && saved.page !== page) { setPage(Math.min(saved.page, total)); resumeRef.current = saved; }
    else if (saved && saved.chunk > 0) resumeRef.current = saved;
    playingRef.current = true; setPlaying(true);
  };
  const speeds = [0.75, 1, 1.25, 1.5, 2];
  const cycleRate = () => setRate((r) => speeds[(speeds.indexOf(r) + 1) % speeds.length] ?? 1);
  const hw = playing && active >= 0 ? words[active] : undefined;

  return (
    <div className="flex h-[100dvh] flex-col">
      <div className="flex items-center justify-between gap-2 border-b bg-card px-2 py-2">
        <Button asChild variant="ghost" size="sm"><Link to="/biblioteca"><ArrowLeft className="h-4 w-4" /></Link></Button>
        <p className="min-w-0 truncate font-serif font-semibold">{q.data?.book.title}</p>
        <div className="flex shrink-0">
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
      {q.error && <p className="p-10 text-center text-muted-foreground">Sem acesso a este livro.</p>}
      <div ref={wrapRef} className="flex-1 overflow-auto bg-muted p-2">
        {!ready && !q.error && <p className="p-10 text-center text-muted-foreground">Abrindo livro...</p>}
        <div className="relative mx-auto w-fit">
          <canvas ref={canvasRef} className="block bg-card shadow-md" style={{ filter: `brightness(${brightness / 100})` }} />
          {hw && (
            <div ref={hlRef} className="pointer-events-none absolute rounded-sm bg-primary/35 ring-1 ring-primary transition-all duration-100"
              style={{ left: hw.x * cssScale - 2, top: hw.y * cssScale - 1, width: hw.w * cssScale + 4, height: hw.h * cssScale * 1.15 + 2 }} />
          )}
        </div>
      </div>
      {ready && (
        <div className="flex flex-wrap items-center justify-center gap-2 border-t bg-card px-3 py-2">
          <Button size="sm" onClick={togglePlay} className="rounded-full">
            {playing && loadingAudio ? <Loader2 className="h-4 w-4 animate-spin" /> : playing ? <Pause className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            <span className="ml-1">{playing ? "Pausar" : "Ouvir"}</span>
          </Button>
          <Button size="sm" variant="outline" onClick={cycleRate} className="w-16 rounded-full">{rate}x</Button>
          <NarrationSettings prefs={prefs} onChange={setPrefs} />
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

type Word = { text: string; x: number; y: number; w: number; h: number };
type Chunk = { start: number; text: string; cum: number[]; total: number };

// Group words into chunks (~sentences, max ~900 chars) with cumulative char weights for timing
function makeChunks(ws: Word[]): Chunk[] {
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
