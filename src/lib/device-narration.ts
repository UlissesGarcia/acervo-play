export type NarrationPrefs = { voice: string; pace: string };
export const DEFAULT_PREFS: NarrationPrefs = { voice: "", pace: "normal" };
export const PREF_KEY = "estante-narration-prefs";

export function selectDeviceVoice(voices: SpeechSynthesisVoice[], uri: string, offline: boolean) {
  const available = offline ? voices.filter((voice) => voice.localService) : voices;
  return available.find((voice) => voice.voiceURI === uri)
    ?? available.find((voice) => /^pt[-_]BR$/i.test(voice.lang))
    ?? available.find((voice) => /^pt\b/i.test(voice.lang))
    ?? available.find((voice) => voice.default)
    ?? available[0];
}

export function wordAtCharacter(text: string, character: number) {
  const starts = Array.from(text.matchAll(/\S+/g), (match) => match.index);
  let word = 0;
  for (let i = 0; i < starts.length; i++) {
    if ((starts[i] ?? Infinity) > character) break;
    word = i;
  }
  return word;
}

export function characterAtWord(text: string, word: number) {
  return Array.from(text.matchAll(/\S+/g))[word]?.index ?? 0;
}

export function deviceRate(rate: number, pace: string) {
  return Math.min(3, Math.max(0.5, rate * (pace === "lento" ? 0.8 : pace === "rapido" ? 1.2 : 1)));
}