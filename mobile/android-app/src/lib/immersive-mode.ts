import { Capacitor, registerPlugin } from '@capacitor/core';

type ImmersiveModePlugin = {
  setEnabled(options: { enabled: boolean }): Promise<void>;
};

const plugin = registerPlugin<ImmersiveModePlugin>('ImmersiveMode');

export const immersiveMode = {
  available: () =>
    Capacitor.getPlatform() === 'android' &&
    Capacitor.isPluginAvailable('ImmersiveMode'),

  setEnabled: async (enabled: boolean) => {
    if (!immersiveMode.available()) return;
    await plugin.setEnabled({ enabled });
  },
};
