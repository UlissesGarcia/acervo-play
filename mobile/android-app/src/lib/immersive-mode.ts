import { registerPlugin } from '@capacitor/core';

type ImmersiveModePlugin = {
  setEnabled(options: { enabled: boolean }): Promise<void>;
};

export const immersiveMode =
  registerPlugin<ImmersiveModePlugin>('ImmersiveMode');
