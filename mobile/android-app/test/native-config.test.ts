import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(join(import.meta.dirname, '../android', path), 'utf8');
describe('Android native packaging and security', () => {
  it('uses the requested application identifier', () => {
    const gradle = read('app/build.gradle');
    expect(gradle).toMatch(/applicationId "com\.ulissesgarcia\.acervoplay"/);
    expect(gradle).toMatch(/namespace = "com\.ulissesgarcia\.acervoplay"/);
  });
  it('disables backup and cleartext network traffic', () => {
    const manifest = read('app/src/main/AndroidManifest.xml');
    expect(manifest).toContain('android:allowBackup="false"');
    expect(manifest).toContain('android:usesCleartextTraffic="false"');
    expect(manifest).toContain('android:dataExtractionRules="@xml/data_extraction_rules"');
    expect(manifest).toContain('android:fullBackupContent="@xml/backup_rules"');
  });
  it('excludes encrypted session preferences and WebView data from backup and transfer', () => {
    const extraction = read('app/src/main/res/xml/data_extraction_rules.xml');
    for (const section of ['cloud-backup', 'device-transfer']) {
      const body = extraction.split(`<${section}>`)[1]?.split(`</${section}>`)[0];
      expect(body).toContain('<exclude domain="sharedpref" path="." />');
      expect(body).toContain('<exclude domain="root" path="." />');
      expect(body).toContain('<exclude domain="database" path="." />');
    }
  });
  it('requests internet, media-playback, wake and notification permissions, without storage or recording', () => {
    const manifest = read('app/src/main/AndroidManifest.xml');
    const permissions = [...manifest.matchAll(/<uses-permission android:name="([^"]+)"/g)].map(match => match[1]);
    expect(permissions).toEqual(['android.permission.INTERNET', 'android.permission.FOREGROUND_SERVICE', 'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK', 'android.permission.WAKE_LOCK', 'android.permission.POST_NOTIFICATIONS']);
    const service = manifest.split('android:name=".NarrationPlaybackService"')[1]?.split('/>')[0];
    expect(service).toContain('android:exported="false"');
    expect(service).toContain('android:foregroundServiceType="mediaPlayback"');
  });
  it('registers the device-voice narration plugin and uses installed, non-network voices only', () => {
    expect(read('app/src/main/java/com/ulissesgarcia/acervoplay/MainActivity.java')).toContain('registerPlugin(NativeNarrationPlugin.class)');
    const plugin = read('app/src/main/java/com/ulissesgarcia/acervoplay/NativeNarrationPlugin.java');
    expect(plugin).toContain('voice.isNetworkConnectionRequired() || !installed');
    expect(plugin).not.toMatch(/https?:\/\//);
  });
  it('packages local SPA content without a remote server URL', () => {
    const config = JSON.parse(read('app/src/main/assets/capacitor.config.json'));
    expect(config.appId).toBe('com.ulissesgarcia.acervoplay');
    expect(config.appName).toBe('Acervo Play');
    expect(config.server.url).toBeUndefined();
    expect(config.android.allowMixedContent).toBe(false);
    expect(read('app/src/main/assets/public/index.html')).toBe(readFileSync(join(import.meta.dirname, '../dist/client/index.html'), 'utf8'));
    expect(readdirSync(join(import.meta.dirname, '../android/app/src/main/assets/public/assets')).some(name => name.startsWith('pdf.worker') && name.endsWith('.mjs'))).toBe(true);
  });
  it('registers secure storage and Android back plugins', () => {
    const plugins = JSON.parse(read('app/src/main/assets/capacitor.plugins.json'));
    expect(plugins.map((plugin: { pkg: string }) => plugin.pkg).sort()).toEqual(['@aparajita/capacitor-secure-storage', '@capacitor/app']);
    expect(read('app/capacitor.build.gradle')).toContain("implementation project(':aparajita-capacitor-secure-storage')");
  });
});
const res = (path: string) => join(import.meta.dirname, '../android/app/src/main/res', path);
const pngSize = (path: string) => { const data = readFileSync(path); return [data.readUInt32BE(16), data.readUInt32BE(20)]; };
const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 } as const;

describe('Acervo Play native brand resources', () => {
  it('uses the brand palette for the icon and launch screen', () => {
    const colors = read('app/src/main/res/values/colors.xml');
    expect(colors).toContain('<color name="acervo_terracotta">#B55234</color>');
    expect(colors).toContain('<color name="acervo_cream">#F9F5ED</color>');
    expect(read('app/src/main/res/values/ic_launcher_background.xml')).toContain('#B55234');
  });
  it('declares an adaptive icon with brand foreground and themed monochrome layer', () => {
    for (const file of ['ic_launcher.xml', 'ic_launcher_round.xml']) {
      const xml = read(`app/src/main/res/mipmap-anydpi-v26/${file}`);
      expect(xml).toContain('<foreground android:drawable="@drawable/ic_launcher_foreground"/>');
      expect(xml).toContain('<monochrome android:drawable="@drawable/ic_launcher_foreground"/>');
    }
    expect(read('app/src/main/res/drawable/ic_launcher_foreground.xml')).toContain('M60,5v31M50,13v15');
  });
  it('removes the default Capacitor icon and placeholder splash images', () => {
    expect(existsSync(res('drawable-v24/ic_launcher_foreground.xml'))).toBe(false);
    expect(existsSync(res('drawable/ic_launcher_background.xml'))).toBe(false);
    expect(existsSync(res('drawable/splash.png'))).toBe(false);
  });
  it('provides legacy icons and splash artwork for every screen density', () => {
    for (const [name, scale] of Object.entries(densities)) {
      expect(pngSize(res(`mipmap-${name}/ic_launcher.png`))).toEqual([48 * scale, 48 * scale]);
      expect(pngSize(res(`mipmap-${name}/ic_launcher_round.png`))).toEqual([48 * scale, 48 * scale]);
      expect(pngSize(res(`drawable-${name}/splash_content.png`))).toEqual([288 * scale, 320 * scale]);
      expect(pngSize(res(`drawable-${name}/splash_branding.png`))).toEqual([200 * scale, 80 * scale]);
    }
    expect(pngSize(join(import.meta.dirname, '../android/app/src/main/ic_launcher-playstore.png'))).toEqual([512, 512]);
  });
  it('shows the brand on cream at launch, with the slogan on Android 12 and later', () => {
    const base = read('app/src/main/res/values/styles.xml');
    const v31 = read('app/src/main/res/values-v31/styles.xml');
    for (const xml of [base, v31]) {
      expect(xml).toContain('<item name="windowSplashScreenBackground">@color/acervo_cream</item>');
      expect(xml).toContain('<item name="windowSplashScreenAnimatedIcon">@drawable/splash_icon</item>');
      expect(xml).toContain('<item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>');
    }
    expect(base).toContain('<item name="android:windowBackground">@drawable/launch_splash</item>');
    expect(v31).toContain('<item name="android:windowSplashScreenBrandingImage">@drawable/splash_branding</item>');
    expect(read('app/src/main/AndroidManifest.xml')).toContain('android:theme="@style/AppTheme.NoActionBarLaunch"');
  });
});
