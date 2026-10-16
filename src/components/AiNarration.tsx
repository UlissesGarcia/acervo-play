import { Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export type NarrationPrefs = { voice: string; style: string; pace: string };
export const DEFAULT_PREFS: NarrationPrefs = { voice: "Kore", style: "natural", pace: "normal" };
export const PREF_KEY = "estante-narration-prefs";

const VOICES = [
  { id: "Kore", label: "Kore (feminina, firme)" },
  { id: "Aoede", label: "Aoede (feminina, leve)" },
  { id: "Leda", label: "Leda (feminina, jovem)" },
  { id: "Charon", label: "Charon (masculina, grave)" },
  { id: "Puck", label: "Puck (masculina, animada)" },
  { id: "Fenrir", label: "Fenrir (masculina, intensa)" },
];

export function NarrationSettings({ prefs, onChange }: { prefs: NarrationPrefs; onChange: (p: NarrationPrefs) => void }) {
  const sel = "mt-1 w-full rounded-md border bg-background px-2 py-2 text-sm";
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="sm" variant="secondary" className="rounded-full"><Settings2 className="h-4 w-4" /><span className="ml-1">Voz</span></Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle className="font-serif">Preferências de narração</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <label className="text-sm">Voz<select className={sel} value={prefs.voice} onChange={(e) => onChange({ ...prefs, voice: e.target.value })}>{VOICES.map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}</select></label>
          <label className="text-sm">Estilo<select className={sel} value={prefs.style} onChange={(e) => onChange({ ...prefs, style: e.target.value })}>
            <option value="natural">Natural</option><option value="calmo">Calmo</option><option value="animado">Animado</option><option value="dramatico">Dramático</option>
          </select></label>
          <label className="text-sm">Ritmo<select className={sel} value={prefs.pace} onChange={(e) => onChange({ ...prefs, pace: e.target.value })}>
            <option value="lento">Lento</option><option value="normal">Normal</option><option value="rapido">Rápido</option>
          </select></label>
        </div>
        <p className="text-xs text-muted-foreground">As mudanças valem a partir do próximo trecho lido.</p>
      </DialogContent>
    </Dialog>
  );
}
