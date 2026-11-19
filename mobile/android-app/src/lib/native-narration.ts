import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import type { Chunk } from '@/lib/reader-narration';
import { wordAtCharacter } from '@/lib/device-narration';

/** Device voices only: Android's installed text-to-speech, no AI service and no credits. */
export type NarrationStatus = 'playing' | 'paused' | 'buffering' | 'stopped' | 'completed' | 'expired' | 'error';
export type NativeNarrationState = {
  sessionId: string;
  status: NarrationStatus;
  sequence: number;
  page: number;
  chunk: number;
  char: number;
  message?: string;
};
export type NativeVoice = { id: string; name: string; lang: string; local: boolean };
export type QueueChunk = { page: number; chunk: number; text: string };
export type NativeCapabilities = { version: number; localVoices: boolean; backgroundAudio: boolean; ownsQueue: boolean; boundaries?: boolean };
export type StartQueue = {
  sessionId: string;
  title: string;
  voice: string;
  rate: number;
  chunks: QueueChunk[];
  startIndex: number;
  startChar: number;
  done: boolean;
  leaseMs: number;
};

type NativeNarrationPlugin = {
  capabilities(): Promise<NativeCapabilities>;
  voices(): Promise<{ voices: NativeVoice[] }>;
  start(queue: StartQueue): Promise<void>;
  append(options: { sessionId: string; chunks: QueueChunk[]; done: boolean }): Promise<{ accepted: boolean }>;
  pause(options: { sessionId: string }): Promise<void>;
  resume(options: { sessionId: string }): Promise<void>;
  stop(options: { sessionId: string }): Promise<void>;
  state(): Promise<NativeNarrationState>;
  addListener(event: 'state', listener: (state: NativeNarrationState) => void): Promise<PluginListenerHandle>;
};

/** Matches the native limits so a queue is never rejected after preparation. */
export const MAX_NATIVE_CHUNK_LENGTH = 3900;
/** A playback session must be re-validated online at least this often. */
export const NARRATION_LEASE_MS = 6 * 60 * 60 * 1000;
export const PAGES_PER_BATCH = 8;

const plugin = registerPlugin<NativeNarrationPlugin>('NativeNarration');

// Plain adapter: Capacitor proxies answer `then`, so a promise resolved with the proxy never settles.
export const nativeNarration = {
  available: () => Capacitor.getPlatform() === 'android' && Capacitor.isPluginAvailable('NativeNarration'),
  capabilities: async (): Promise<NativeCapabilities> => ({ ...(await plugin.capabilities()) }),
  voices: async (): Promise<NativeVoice[]> => [...((await plugin.voices()).voices ?? [])],
  start: async (queue: StartQueue) => { await plugin.start(queue); },
  append: async (sessionId: string, chunks: QueueChunk[], done: boolean) => (await plugin.append({ sessionId, chunks, done })).accepted === true,
  pause: async (sessionId: string) => { await plugin.pause({ sessionId }); },
  resume: async (sessionId: string) => { await plugin.resume({ sessionId }); },
  stop: async (sessionId: string) => { await plugin.stop({ sessionId }); },
  state: async (): Promise<NativeNarrationState> => ({ ...(await plugin.state()) }),
  onState: async (listener: (state: NativeNarrationState) => void) => {
    const handle = await plugin.addListener('state', listener);
    return () => { void handle.remove(); };
  },
};

/** Same chunk numbering as the website, so audio positions resume on any device. */
export function pageQueue(page: number, chunks: Chunk[]): QueueChunk[] {
  return chunks.flatMap((chunk, index) => {
    const text = chunk.text.slice(0, MAX_NATIVE_CHUNK_LENGTH);
    return text.trim() ? [{ page, chunk: index, text }] : [];
  });
}

/** A completed book resumes from the beginning when the reader presses Play again. */
export function positionAfterCompletion() {
  return { page: 1, chunk: 0, char: 0 };
}

export function startIndexFor(queue: QueueChunk[], page: number, chunk: number) {
  const exact = queue.findIndex(item => item.page === page && item.chunk === chunk);
  if (exact >= 0) return exact;
  const later = queue.findIndex(item => item.page > page || (item.page === page && item.chunk > chunk));
  return later >= 0 ? later : 0;
}

/** Ignore late events from another session or older than the last one applied. */
export function acceptState(sessionId: string | null, lastSequence: number, state: NativeNarrationState) {
  return !!sessionId && state.sessionId === sessionId && Number.isFinite(state.sequence) && state.sequence > lastSequence;
}

/** Index of the spoken word within the page's word list, or -1 when unknown. */
export function spokenWord(chunks: Chunk[] | undefined, chunk: number, char: number) {
  const target = chunks?.[chunk];
  if (!target) return -1;
  return target.start + wordAtCharacter(target.text, Math.max(0, Math.min(char, target.text.length - 1)));
}

/** Installed voice chosen by the reader, otherwise Brazilian Portuguese, otherwise Portuguese. */
export function chooseVoice(voices: NativeVoice[], preferred: string) {
  return voices.find(voice => voice.id === preferred)
    ?? voices.find(voice => /^pt[-_]BR$/i.test(voice.lang))
    ?? voices.find(voice => /^pt\b/i.test(voice.lang));
}

export function sortVoices(voices: NativeVoice[]) {
  const rank = (voice: NativeVoice) => /^pt[-_]BR$/i.test(voice.lang) ? 0 : /^pt\b/i.test(voice.lang) ? 1 : 2;
  return [...voices].sort((a, b) => rank(a) - rank(b) || a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name));
}

/** Readable label for Android voice ids such as "pt-br-x-afs-local". */
export function voiceLabel(voice: NativeVoice, index: number) {
  const language = (() => {
    try { return new Intl.DisplayNames(['pt-BR'], { type: 'language' }).of(voice.lang) ?? voice.lang; } catch { return voice.lang; }
  })();
  return `${language} · voz ${index + 1}`;
}
