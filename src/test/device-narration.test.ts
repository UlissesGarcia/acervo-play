import { describe, expect, it } from "vitest";
import { characterAtWord, deviceRate, selectDeviceVoice, wordAtCharacter } from "@/lib/device-narration";

const voice = (voiceURI: string, lang: string, localService: boolean) => ({ voiceURI, lang, localService, name: voiceURI, default: false });
describe("free device narration", () => {
  const local = voice("aparelho", "pt-BR", true);
  const online = voice("online", "pt-BR", false);
  it("selects only installed device voices without any AI voice fallback", () => {
    expect(selectDeviceVoice([local, online], "Kore", false)).toBe(local);
    expect(selectDeviceVoice([], "Kore", false)).toBeUndefined();
  });
  it("never selects a network voice while offline", () => {
    expect(selectDeviceVoice([online, local], "online", true)).toBe(local);
    expect(selectDeviceVoice([online], "online", true)).toBeUndefined();
  });
  it("resumes and highlights at the selected word character", () => {
    expect(characterAtWord("Olá mundo bonito", 1)).toBe(4);
    expect(wordAtCharacter("Olá mundo bonito", 4)).toBe(1);
    expect(wordAtCharacter("Olá mundo bonito", 10)).toBe(2);
  });
  it("applies the selected pace to device speech", () => {
    expect(deviceRate(1, "lento")).toBe(0.8);
    expect(deviceRate(1, "normal")).toBe(1);
    expect(deviceRate(1, "rapido")).toBe(1.2);
  });
});