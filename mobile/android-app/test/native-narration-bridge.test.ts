import { beforeAll, describe, expect, it } from 'vitest';

// Globals must exist before @capacitor/core loads, so the module is imported inside the test.
describe('real Capacitor bridge for narration', () => {
  const calls: string[] = [];
  beforeAll(() => {
    const g = globalThis as Record<string, unknown>;
    g['androidBridge'] = { postMessage: () => {} };
    g['Capacitor'] = {
      PluginHeaders: [{ name: 'NativeNarration', methods: ['capabilities', 'voices', 'start', 'append', 'pause', 'resume', 'stop', 'state'].map(name => ({ name, rtype: 'promise' })) }],
      nativePromise: async (_plugin: string, method: string) => {
        calls.push(method);
        if (method === 'voices') return { voices: [{ id: 'pt-br-x-afs-local', name: 'pt-br-x-afs-local', lang: 'pt-BR', local: true }] };
        if (method === 'append') return { accepted: true };
        if (method === 'state') return { sessionId: 's1', status: 'paused', sequence: 3, page: 2, chunk: 1, char: 10, message: '' };
        return undefined;
      },
    };
  });

  it('settles every command instead of hanging on the plugin proxy', async () => {
    const { nativeNarration } = await import('../src/lib/native-narration');
    expect(await nativeNarration.voices()).toHaveLength(1);
    await nativeNarration.start({ sessionId: 's1', title: 'Livro', voice: '', rate: 1, chunks: [{ page: 1, chunk: 0, text: 'Olá' }], startIndex: 0, startChar: 0, done: true, leaseMs: 1000 });
    expect(await nativeNarration.append('s1', [], true)).toBe(true);
    await nativeNarration.pause('s1');
    expect((await nativeNarration.state()).status).toBe('paused');
    expect(calls).toEqual(['voices', 'start', 'append', 'pause', 'state']);
  });
});
