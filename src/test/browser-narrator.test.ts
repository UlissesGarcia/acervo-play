import { afterEach, describe, expect, it, vi } from "vitest";
import { createBrowserNarrator } from "@/lib/browser-narrator";

class Utterance {
  text: string; lang = ""; rate = 1; volume = 1; voice?: SpeechSynthesisVoice;
  onstart: (() => void) | null = null;
  onboundary: ((event: { charIndex: number }) => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  constructor(text: string) { this.text = text; }
}
function setup() {
  let utterance: Utterance | undefined;
  const cancel = vi.fn();
  const voice = { voiceURI: "device", name: "Local", lang: "pt-BR", localService: true, default: true };
  vi.stubGlobal("SpeechSynthesisUtterance", Utterance);
  vi.stubGlobal("speechSynthesis", { cancel, speak: (value: Utterance) => { utterance = value; }, getVoices: () => [voice], addEventListener: vi.fn(), removeEventListener: vi.fn() });
  return { narrator: createBrowserNarrator(), cancel, voice, utterance: () => utterance };
}
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
describe("browser narration adapter", () => {
  it("passes text, installed voice and speed to the device engine", async () => {
    const engine = setup();
    const operation = engine.narrator.speak({ text: "Olá mundo", voice: engine.voice, rate: 1.5, onCharacter: vi.fn() });
    expect(engine.utterance()).toMatchObject({ text: "Olá mundo", voice: engine.voice, rate: 1.5, lang: "pt-BR" });
    engine.utterance()?.onend?.();
    await operation.finished;
  });
  it("tracks device boundaries rather than approximate timing once available", () => {
    vi.useFakeTimers();
    const engine = setup(); const onCharacter = vi.fn();
    engine.narrator.speak({ text: "Olá mundo bonito", rate: 1, onCharacter });
    engine.utterance()?.onstart?.();
    engine.utterance()?.onboundary?.({ charIndex: 4 });
    vi.advanceTimersByTime(1000);
    expect(onCharacter.mock.calls).toEqual([[4]]);
    engine.narrator.cancel();
  });
  it("settles canceled playback and prevents stale progress callbacks", async () => {
    vi.useFakeTimers();
    const engine = setup(); const onCharacter = vi.fn();
    const operation = engine.narrator.speak({ text: "Olá mundo", rate: 1, onCharacter });
    engine.utterance()?.onstart?.();
    operation.cancel();
    await operation.finished;
    vi.advanceTimersByTime(1000);
    expect(engine.cancel).toHaveBeenCalled();
    expect(onCharacter).not.toHaveBeenCalled();
    expect(engine.utterance()?.onboundary).toBeNull();
  });
  it("reports device failures instead of claiming playback continued", async () => {
    const engine = setup();
    const operation = engine.narrator.speak({ text: "Olá", rate: 1, onCharacter: vi.fn() });
    engine.utterance()?.onerror?.({ error: "voice-unavailable" });
    await expect(operation.finished).rejects.toThrow();
  });
});