import { Settings2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { NarrationPrefs } from "@/lib/device-narration";

export function NarrationSettings({ prefs, voices, offline, onChange }: { prefs: NarrationPrefs; voices: SpeechSynthesisVoice[]; offline: boolean; onChange: (prefs: NarrationPrefs) => void }) {
  const selectClass = "mt-1 w-full rounded-md border bg-background px-2 py-2 text-sm";
  return (
    <Dialog>
      <DialogTrigger asChild><Button size="sm" variant="secondary" className="rounded-full"><Settings2 className="h-4 w-4" /><span className="ml-1">Voz</span></Button></DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle className="font-serif">Preferências de narração</DialogTitle></DialogHeader>
        <div className="grid gap-3">
          <label className="text-sm">Voz do aparelho<select className={selectClass} value={voices.some((voice) => voice.voiceURI === prefs.voice) ? prefs.voice : ""} onChange={(event) => onChange({ ...prefs, voice: event.target.value })}>
            <option value="">Automática</option>
            {voices.map((voice) => <option key={voice.voiceURI} value={voice.voiceURI} disabled={offline && !voice.localService}>{voice.name} · {voice.lang}{voice.localService ? " · local" : " · online"}</option>)}
          </select></label>
          <label className="text-sm">Ritmo<select className={selectClass} value={prefs.pace} onChange={(event) => onChange({ ...prefs, pace: event.target.value })}>
            <option value="lento">Lento</option><option value="normal">Normal</option><option value="rapido">Rápido</option>
          </select></label>
        </div>
      </DialogContent>
    </Dialog>
  );
}