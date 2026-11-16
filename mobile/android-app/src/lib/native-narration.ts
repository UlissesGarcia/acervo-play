
import { registerPlugin } from '@capacitor/core';

export type MobileCapabilities = {
  version: number;
  localVoices: boolean;
  backgroundAudio: boolean;
  ownsQueue: boolean;
};

export type MobileVoice = {
  id: string;
  name: string;
  lang: string;
  local: boolean;
};

type NativeNarrationPlugin = {
  capabilities(): Promise<MobileCapabilities>;
  voices(): Promise<{ voices: MobileVoice[] }>;
  start(options: {
    text: string;
    title?: string;
    voice?: string;
    rate?: number;
  }): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  stop(): Promise<void>;
};

export const NativeNarration = registerPlugin<NativeNarrationPlugin>(
  'NativeNarration'
);

export async function getNativeNarrationInfo() {
  const capabilities = await NativeNarration.capabilities();
  const response = await NativeNarration.voices();

  return {
    capabilities,
    voices: response.voices,
  };
}

export async function startNativeNarration(
  text: string,
  title = 'Acervo Play',
  voice = '',
  rate = 1.0
) {
  return NativeNarration.start({
    text,
    title,
    voice,
    rate,
  });
}

export async function pauseNativeNarration() {
  return NativeNarration.pause();
}

export async function resumeNativeNarration() {
  return NativeNarration.resume();
}

export async function stopNativeNarration() {
  return NativeNarration.stop();
}
