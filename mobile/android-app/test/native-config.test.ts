import { readFileSync, readdirSync } from 'node:fs';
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
  it('requests internet only, without broad storage or recording permissions', () => {
    const permissions = [...read('app/src/main/AndroidManifest.xml').matchAll(/<uses-permission android:name="([^"]+)"/g)].map(match => match[1]);
    expect(permissions).toEqual(['android.permission.INTERNET']);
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