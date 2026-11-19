import { describe, expect, it } from 'vitest';
import { makeChunks, type Word } from '@/lib/reader-narration';
import {
  MAX_NATIVE_CHUNK_LENGTH,
  acceptState,
  chooseVoice,
  pageQueue,
  positionAfterCompletion,
  spokenWord,
  startIndexFor,
  type NativeNarrationState,
} from '../src/lib/native-narration';
import { queueProgress, progressKey } from '../src/lib/sync';

const words = (text: string): Word[] => text.split(' ').map(word => ({ text: word, x: 0, y: 0, w: 1, h: 1 }));
const state = (patch: Partial<NativeNarrationState>): NativeNarrationState => ({
  sessionId: 's1', status: 'playing', sequence: 1, page: 1, chunk: 0, char: 0, ...patch,
});

describe('Android narration queue', () => {
    it('restarts from the first page after a book is completed', () => {
    expect(positionAfterCompletion()).toEqual({ page: 1, chunk: 0, char: 0 });
  });
  it('numbers chunks exactly like the website so audio positions resume on any device', () => {
    const sentence = `${'palavra '.repeat(40).trim()}.`;
    const chunks = makeChunks(words(`${sentence} ${sentence} ${sentence}`));
    const queue = pageQueue(7, chunks);
    expect(queue.map(item => [item.page, item.chunk])).toEqual(chunks.map((_, index) => [7, index]));
    expect(queue.map(item => item.text)).toEqual(chunks.map(chunk => chunk.text));
  });

  it('never sends a chunk longer than the native limit', () => {
    const long = makeChunks(words('a'.repeat(5000)));
    expect(pageQueue(1, long)[0]?.text.length).toBe(MAX_NATIVE_CHUNK_LENGTH);
  });

  it('starts at the saved chunk, or at the next one when that chunk no longer exists', () => {
    const queue = [{ page: 3, chunk: 0, text: 'a' }, { page: 3, chunk: 1, text: 'b' }, { page: 5, chunk: 0, text: 'c' }];
    expect(startIndexFor(queue, 3, 1)).toBe(1);
    expect(startIndexFor(queue, 4, 0)).toBe(2);
    expect(startIndexFor(queue, 9, 0)).toBe(0);
  });

  it('ignores events from another reading session and late, older events', () => {
    expect(acceptState('s1', 4, state({ sequence: 5 }))).toBe(true);
    expect(acceptState('s1', 5, state({ sequence: 5 }))).toBe(false);
    expect(acceptState('s1', 0, state({ sessionId: 'outra' }))).toBe(false);
    expect(acceptState(null, 0, state({}))).toBe(false);
  });

  it('highlights the word being spoken from the native character position', () => {
    const chunks = makeChunks(words('Era uma vez um livro.'));
    expect(spokenWord(chunks, 0, 0)).toBe(0);
    expect(spokenWord(chunks, 0, 8)).toBe(2);
    expect(spokenWord(chunks, 3, 0)).toBe(-1);
  });

  it('uses the chosen device voice, otherwise Brazilian Portuguese, otherwise Portuguese', () => {
    const voices = [
      { id: 'en', name: 'en', lang: 'en-US', local: true },
      { id: 'pt-pt', name: 'pt-pt', lang: 'pt-PT', local: true },
      { id: 'pt-br', name: 'pt-br', lang: 'pt-BR', local: true },
    ];
    expect(chooseVoice(voices, 'en')?.id).toBe('en');
    expect(chooseVoice(voices, 'removida')?.id).toBe('pt-br');
    expect(chooseVoice(voices.slice(0, 2), '')?.id).toBe('pt-pt');
    expect(chooseVoice(voices.slice(0, 1), '')).toBeUndefined();
  });
});

describe('audio position sync', () => {
  it('keeps a queued audio position when a page-only save follows for the same book', async () => {
    const memory = new Map<string, string>();
    const storage = {
      getItem: async (key: string) => memory.get(key) ?? null,
      setItem: async (key: string, value: string) => { memory.set(key, value); },
      removeItem: async (key: string) => { memory.delete(key); },
    };
    await queueProgress(storage, { user_id: 'u', book_id: 'b', page: 4, total_pages: 9, audio_page: 4, audio_chunk: 2, updated_at: '2026-11-16T10:00:00Z' });
    await queueProgress(storage, { user_id: 'u', book_id: 'b', page: 5, total_pages: 9, updated_at: '2026-11-16T10:01:00Z' });
    expect(JSON.parse(memory.get(progressKey('u')) ?? '[]')).toEqual([
      { user_id: 'u', book_id: 'b', page: 5, total_pages: 9, audio_page: 4, audio_chunk: 2, updated_at: '2026-11-16T10:01:00Z' },
    ]);
  });
});
