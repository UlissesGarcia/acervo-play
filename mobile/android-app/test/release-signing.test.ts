import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const repo = join(import.meta.dirname, '../../..');
const read = (path: string) => readFileSync(join(repo, path), 'utf8');
const release = read('.github/workflows/android-release.yml');
const debug = read('.github/workflows/main.yml');
const gradle = read('mobile/android-app/android/app/build.gradle');

describe('Production AAB workflow', () => {
  it('runs only when started by hand from main, inside the protected environment', () => {
    const triggers = (release.split('\non:')[1] ?? '').split('\npermissions:')[0];
    expect(triggers).toContain('workflow_dispatch:');
    expect(triggers).not.toMatch(/\n  (push|pull_request|pull_request_target|schedule):/);
    expect(release).toContain("if: github.ref == 'refs/heads/main'");
    expect(release).toContain('environment: android-production');
  });
  it('grants read-only repository access and does not keep the checkout token', () => {
    for (const workflow of [release, debug]) {
      expect(workflow).toMatch(/\npermissions:\n  contents: read\n/);
      expect(workflow).toContain('persist-credentials: false');
    }
  });
  it('pins every third-party step to an exact commit', () => {
    for (const workflow of [release, debug]) {
      const uses = [...workflow.matchAll(/uses: (\S+)/g)].map(match => match[1]);
      expect(uses.length).toBeGreaterThan(0);
      for (const ref of uses) expect(ref).toMatch(/@[0-9a-f]{40}$/);
    }
  });
  it('installs locked dependencies and runs the app tests before building', () => {
    for (const workflow of [release, debug]) {
      expect(workflow.match(/bun install --frozen-lockfile/g)).toHaveLength(2);
      expect(workflow).not.toContain('npm install');
      expect(workflow.indexOf('bun run test')).toBeLessThan(workflow.indexOf('gradlew'));
    }
  });
  it('builds a release bundle with the chosen version and verifies it is not debug-signed', () => {
    expect(release).toContain('./gradlew bundleRelease');
    expect(release).toContain('-PacervoVersionCode="$VERSION_CODE" -PacervoVersionName="$VERSION_NAME"');
    expect(release).toContain('jarsigner -verify');
    expect(release).toContain('CN=Android Debug');
  });
  it('reads signing values only from environment secrets and deletes the key afterwards', () => {
    for (const name of ['KEYSTORE_BASE64', 'KEYSTORE_PASSWORD', 'KEY_ALIAS', 'KEY_PASSWORD']) {
      expect(release).toContain(`secrets.ANDROID_UPLOAD_${name}`);
    }
    const cleanup = (release.split('- name: Apagar chave de upload do servidor')[1] ?? '').split('- name:')[0];
    expect(cleanup).toContain('if: always()');
    expect(cleanup).toContain('rm -f "$RUNNER_TEMP/acervo-upload.jks"');
  });
  it('never interpolates typed version text directly into shell commands', () => {
    const runBlocks = release.split(/\n\s+run: /).slice(1).map(block => block.split(/\n {6}- /)[0]);
    for (const block of runBlocks) expect(block).not.toContain('${{');
  });
  it('keeps the debug APK workflow free of production secrets', () => {
    expect(debug).not.toContain('secrets.');
    expect(debug).toContain('assembleDebug');
    expect(debug).not.toContain('bundleRelease');
  });
});

describe('Android release signing configuration', () => {
  it('takes the upload key only from environment variables, with no stored passwords', () => {
    for (const name of ['ACERVO_UPLOAD_KEYSTORE_PATH', 'ACERVO_UPLOAD_KEYSTORE_PASSWORD', 'ACERVO_UPLOAD_KEY_ALIAS', 'ACERVO_UPLOAD_KEY_PASSWORD']) {
      expect(gradle).toContain(`System.getenv('${name}')`);
    }
    expect(gradle).not.toMatch(/(storePassword|keyPassword|keyAlias)\s+["']/);
  });
  it('refuses to produce an unsigned release bundle or APK', () => {
    expect(gradle).toContain("it.name in ['bundleRelease', 'assembleRelease']");
    expect(gradle).toMatch(/throw new GradleException\("Assinatura de produção ausente/);
    expect(gradle).toContain('debuggable false');
  });
  it('sets version code and name from build properties instead of a fixed value', () => {
    expect(gradle).toContain('versionCode acervoVersionCode.toInteger()');
    expect(gradle).toContain('versionName acervoVersionName');
    expect(gradle).toContain('2100000000L');
  });
  it('keeps signing files out of the repository', () => {
    const ignore = read('mobile/android-app/android/.gitignore');
    expect(ignore).toMatch(/^\*\.jks$/m);
    expect(ignore).toMatch(/^\*\.keystore$/m);
    const tracked = execFileSync('git', ['ls-files'], { cwd: repo, encoding: 'utf8' }).split('\n');
    expect(tracked.filter(file => /\.(jks|keystore|p12)$/i.test(file))).toEqual([]);
  });
});
