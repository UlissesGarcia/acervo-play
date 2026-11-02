/** Foreground device speech only. This adapter does not grant background execution. */
export type DeviceSpeechOperation = { finished: Promise<void>; cancel: () => void };
export type BrowserNarrator = ReturnType<typeof createBrowserNarrator>;

export function createBrowserNarrator() {
  const supported = typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
  let current: DeviceSpeechOperation | undefined;

  const cancel = () => {
    current?.cancel();
    current = undefined;
    if (supported) window.speechSynthesis.cancel();
  };

  return {
    supported,
    getVoices: (): SpeechSynthesisVoice[] => supported ? window.speechSynthesis.getVoices() : [],
    onVoicesChanged(listener: () => void) {
      if (!supported) return () => {};
      window.speechSynthesis.addEventListener("voiceschanged", listener);
      return () => window.speechSynthesis.removeEventListener("voiceschanged", listener);
    },
    cancel,
    activate() {
      if (!supported) return;
      cancel();
      // Speech unlock must happen directly in the user's tap, before PDF awaits.
      const warmup = new SpeechSynthesisUtterance(" ");
      warmup.volume = 0;
      window.speechSynthesis.speak(warmup);
    },
    speak({ text, voice, rate, onCharacter }: {
      text: string;
      voice?: SpeechSynthesisVoice | undefined;
      rate: number;
      onCharacter: (character: number) => void;
    }): DeviceSpeechOperation {
      if (!supported) throw new Error("Narração indisponível neste navegador.");
      current?.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      if (voice) utterance.voice = voice;
      utterance.lang = voice?.lang ?? "pt-BR";
      utterance.rate = rate;
      let hasBoundary = false;
      let done = false;
      let timer: ReturnType<typeof setInterval> | undefined;
      let resolveFinished: () => void = () => {};
      let rejectFinished: (error: Error) => void = () => {};
      const finished = new Promise<void>((resolve, reject) => { resolveFinished = resolve; rejectFinished = reject; });
      const finish = (error?: Error) => {
        if (done) return;
        done = true;
        clearInterval(timer);
        utterance.onstart = utterance.onboundary = utterance.onend = utterance.onerror = null;
        if (error) rejectFinished(error); else resolveFinished();
      };
      utterance.onboundary = (event) => { hasBoundary = true; if (!done) onCharacter(event.charIndex); };
      utterance.onstart = () => {
        const started = Date.now();
        // Approximate word tracking only when this device voice omits boundaries.
        timer = setInterval(() => {
          if (!done && !hasBoundary) onCharacter(Math.floor((Date.now() - started) / 1000 * 13 * utterance.rate));
        }, 100);
      };
      utterance.onend = () => finish();
      utterance.onerror = (event) => finish(event.error === "canceled" || event.error === "interrupted"
        ? undefined : new Error("Não foi possível usar esta voz. Escolha outra voz do aparelho."));
      const operation = { finished, cancel: () => { finish(); window.speechSynthesis.cancel(); } };
      current = operation;
      try { window.speechSynthesis.speak(utterance); } catch { finish(new Error("Não foi possível usar esta voz. Escolha outra voz do aparelho.")); }
      return operation;
    },
  };
}