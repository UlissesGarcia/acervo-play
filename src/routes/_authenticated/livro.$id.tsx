import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ArrowLeft, ChevronLeft, ChevronRight, Pause, Volume2, ZoomIn, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AiNarration } from "@/components/AiNarration";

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
      if (e.key === "ArrowRight") setPage((p) => Math.min(total, p + 1));
      if (e.key === "ArrowLeft") setPage((p) => Math.max(1, p - 1));
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [total]);

  // Audio reading (browser speech)
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const [noText, setNoText] = useState(false);
  const playingRef = useRef(false);
  const tokenRef = useRef(0);
  const chunkRef = useRef(0);
  const resumeRef = useRef<{ page: number; chunk: number } | null>(null);
  const savedAudioRef = useRef<{ page: number; chunk: number } | null>(null);

  // Persist audio position (page + chunk)
  const saveAudioPos = (pg: number, ck: number) => {
    if (!q.data) return;
    savedAudioRef.current = { page: pg, chunk: ck };
    supabase.from("reading_progress").upsert({
      user_id: q.data.userId, book_id: id, page, total_pages: total,
      audio_page: pg, audio_chunk: ck, updated_at: new Date().toISOString(),
    }).then(() => {});
  };

  useEffect(() => {
    if (!playing || !ready || !docRef.current) return;
    const synth = window.speechSynthesis;
    const token = ++tokenRef.current;
    synth.cancel();
    (async () => {
      const p = await docRef.current.getPage(page);
      const tc = await p.getTextContent();
      const text: string = tc.items.map((i: any) => i.str).join(" ").replace(/\s+/g, " ").trim();
      if (token !== tokenRef.current) return;
      const next = () => {
        if (token !== tokenRef.current || !playingRef.current) return;
        if (page < total) setPage(page + 1);
        else {
          playingRef.current = false; setPlaying(false);
          saveAudioPos(page, 0);
        }
      };
      if (!text) { setNoText(true); setTimeout(next, 800); return; }
      setNoText(false);
      const chunks = text.match(/[^.!?]{1,220}[.!?]*\s*/g) ?? [text];
      // Resume mid-page if we have a saved position for this page
      const startAt = resumeRef.current && resumeRef.current.page === page
        ? Math.min(resumeRef.current.chunk, chunks.length - 1)
        : 0;
      resumeRef.current = null;
      chunkRef.current = startAt;
      const voices = synth.getVoices();
      const voice = voices.find((v) => v.lang === "pt-BR") ?? voices.find((v) => v.lang.startsWith("pt"));
      chunks.slice(startAt).forEach((c: string, idx: number) => {
        const absIdx = startAt + idx;
        const u = new SpeechSynthesisUtterance(c);
        u.lang = "pt-BR"; u.rate = rate; if (voice) u.voice = voice;
        u.onstart = () => {
          if (token !== tokenRef.current) return;
          chunkRef.current = absIdx;
          if (absIdx % 5 === 0) saveAudioPos(page, absIdx);
        };
        if (absIdx === chunks.length - 1) u.onend = next;
        synth.speak(u);
      });
    })();
  }, [playing, page, ready, rate]);

  useEffect(() => () => { tokenRef.current++; window.speechSynthesis?.cancel(); }, []);

  const togglePlay = () => {
    if (!("speechSynthesis" in window)) { alert("Seu navegador não suporta leitura em áudio."); return; }
    if (playing) {
      tokenRef.current++; window.speechSynthesis.cancel();
      playingRef.current = false; setPlaying(false);
      saveAudioPos(page, chunkRef.current);
    } else {
      const saved = savedAudioRef.current
        ?? (q.data?.audioPage ? { page: q.data.audioPage, chunk: q.data.audioChunk ?? 0 } : null);
      if (saved && saved.page !== page) {
        setPage(Math.min(saved.page, total));
        resumeRef.current = saved;
      } else if (saved && saved.chunk > 0) {
        resumeRef.current = saved;
      }
      playingRef.current = true; setPlaying(true);
    }
  };
  const speeds = [0.75, 1, 1.25, 1.5, 2];
  const cycleRate = () => setRate((r) => speeds[(speeds.indexOf(r) + 1) % speeds.length] ?? 1);

  return (
    <div className="flex h-[100dvh] flex-col">
      <div className="flex items-center justify-between gap-2 border-b bg-card px-2 py-2">
        <Button asChild variant="ghost" size="sm"><Link to="/biblioteca"><ArrowLeft className="h-4 w-4" /></Link></Button>
        <p className="truncate font-serif font-semibold">{q.data?.book.title}</p>
        <div className="flex">
          <Button variant="ghost" size="sm" onClick={() => setZoom((z) => Math.max(0.6, z - 0.2))}><ZoomOut className="h-4 w-4" /></Button>
          <Button variant="ghost" size="sm" onClick={() => setZoom((z) => Math.min(3, z + 0.2))}><ZoomIn className="h-4 w-4" /></Button>
        </div>
      </div>
      {q.error && <p className="p-10 text-center text-muted-foreground">Sem acesso a este livro.</p>}
      <div ref={wrapRef} className="flex-1 overflow-auto bg-muted p-2">
        {!ready && !q.error && <p className="p-10 text-center text-muted-foreground">Abrindo livro...</p>}
        <canvas ref={canvasRef} className="mx-auto block bg-card shadow-md" />
      </div>
      {ready && (
        <div className="flex items-center justify-center gap-3 border-t bg-card px-3 py-2">
          <Button size="sm" onClick={togglePlay} className="rounded-full">
            {playing ? <Pause className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            <span className="ml-1">{playing ? "Pausar" : "Ouvir"}</span>
          </Button>
          <Button size="sm" variant="outline" onClick={cycleRate} className="w-16 rounded-full">{rate}x</Button>
          <AiNarration page={page} getPageText={async () => {
            const p = await docRef.current.getPage(page);
            const tc = await p.getTextContent();
            return tc.items.map((i: any) => i.str).join(" ").replace(/\s+/g, " ").trim();
          }} />
          {playing && noText && <span className="text-xs text-muted-foreground">Página sem texto</span>}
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
