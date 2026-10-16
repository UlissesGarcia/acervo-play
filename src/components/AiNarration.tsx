import { useEffect, useRef, useState } from "react";
import { Sparkles, Loader2, Play, Square } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

const VOICES = [
  { id: "Kore", label: "Kore (feminina, firme)" },
  { id: "Aoede", label: "Aoede (feminina, leve)" },
  { id: "Leda", label: "Leda (feminina, jovem)" },
  { id: "Charon", label: "Charon (masculina, grave)" },
  { id: "Puck", label: "Puck (masculina, animada)" },
  { id: "Fenrir", label: "Fenrir (masculina, intensa)" },
];
const PREF_KEY = "estante-narration-prefs";

export function AiNarration({ getPageText, page }: { getPageText: () => Promise<string>; page: number }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [voice, setVoice] = useState("Kore");
  const [style, setStyle] = useState("natural");
  const [pace, setPace] = useState("normal");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    try { const p = JSON.parse(localStorage.getItem(PREF_KEY) ?? "{}"); if (p.voice) setVoice(p.voice); if (p.style) setStyle(p.style); if (p.pace) setPace(p.pace); } catch {}
  }, []);
  useEffect(() => { localStorage.setItem(PREF_KEY, JSON.stringify({ voice, style, pace })); }, [voice, style, pace]);
  useEffect(() => () => { if (audioUrl) URL.revokeObjectURL(audioUrl); }, [audioUrl]);

  useEffect(() => {
    if (!open) return;
    setError(""); setAudioUrl(null);
    getPageText().then(setText);
  }, [open, page]);

  const selected = () => {
    const ta = taRef.current;
    if (ta && ta.selectionEnd > ta.selectionStart) return text.slice(ta.selectionStart, ta.selectionEnd);
    return text;
  };

  const generate = async () => {
    const chosen = selected().trim();
    if (!chosen) { setError("Não há texto para narrar nesta página."); return; }
    setLoading(true); setError(""); setAudioUrl(null);
    try {
      const { data } = await supabase.auth.getSession();
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
        body: JSON.stringify({ text: chosen, voice, style, pace }),
      });
      if (!res.ok) { const j = await res.json().catch(() => ({})); throw new Error(j.error ?? "Falha ao gerar áudio."); }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      setAudioUrl(url);
      setTimeout(() => audioRef.current?.play().catch(() => {}), 50);
    } catch (e: any) {
      setError(e.message);
    } finally { setLoading(false); }
  };

  const sel = "w-full rounded-md border bg-background px-2 py-1.5 text-sm";
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="secondary" className="rounded-full"><Sparkles className="h-4 w-4" /><span className="ml-1">Voz IA</span></Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader><DialogTitle className="font-serif">Narração com voz natural</DialogTitle></DialogHeader>
        <p className="text-xs text-muted-foreground">Selecione um trecho abaixo (ou deixe sem seleção para narrar a página {page} inteira).</p>
        <textarea ref={taRef} value={text} onChange={(e) => setText(e.target.value)} rows={7}
          placeholder="Página sem texto" className="w-full rounded-md border bg-background p-2 text-sm leading-relaxed" />
        <div className="grid gap-2 sm:grid-cols-3">
          <label className="text-xs">Voz<select className={sel} value={voice} onChange={(e) => setVoice(e.target.value)}>{VOICES.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}</select></label>
          <label className="text-xs">Estilo<select className={sel} value={style} onChange={(e) => setStyle(e.target.value)}>
            <option value="natural">Natural</option><option value="calmo">Calmo</option><option value="animado">Animado</option><option value="dramatico">Dramático</option>
          </select></label>
          <label className="text-xs">Ritmo<select className={sel} value={pace} onChange={(e) => setPace(e.target.value)}>
            <option value="lento">Lento</option><option value="normal">Normal</option><option value="rapido">Rápido</option>
          </select></label>
        </div>
        <Button onClick={generate} disabled={loading}>
          {loading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Gerando áudio...</> : <><Play className="mr-2 h-4 w-4" />Gerar e ouvir</>}
        </Button>
        {error && <p className="text-sm text-destructive">{error}</p>}
        {audioUrl && (
          <div className="flex items-center gap-2">
            <audio ref={audioRef} src={audioUrl} controls className="w-full" />
            <Button size="icon" variant="ghost" onClick={() => { audioRef.current?.pause(); if (audioRef.current) audioRef.current.currentTime = 0; }}><Square className="h-4 w-4" /></Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
