
import { registerPlugin } from '@capacitor/core';

import type {
  MobileCapabilities,
  MobileVoice,
} from '@/lib/mobile-narration';

type NativeNarrationPlugin = {
  capabilities(): Promise<MobileCapabilities>;
  voices(): Promise<{ voices: MobileVoice[] }>;
  start(options: {
    text: string;
    title?: string;
  }): Promise<void>;
  pause(): Promise<void>;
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
  title = 'Acervo Play'
) {
  return NativeNarration.start({ text, title });
}

export async function pauseNativeNarration() {
  return NativeNarration.pause();
}

export async function stopNativeNarration() {
  return NativeNarration.stop();
}
