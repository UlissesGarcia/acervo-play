
import { registerPlugin } from '@capacitor/core';

import type {
  MobileCapabilities,
  MobileVoice,
} from '@/lib/mobile-narration';

type NativeNarrationPlugin = {
  capabilities(): Promise<MobileCapabilities>;
  voices(): Promise<{ voices: MobileVoice[] }>;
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
