import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.ulissesgarcia.acervoplay',
  appName: 'Acervo Play',
  webDir: 'dist/client',
  server: { hostname: 'localhost', androidScheme: 'https' },
  android: { allowMixedContent: false },
};

export default config;