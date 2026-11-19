import { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { makeChunks, narrationTarget, type Chunk, type Word } from '@/lib/reader-narration';
import { characterAtWord, deviceRate } from '@/lib/device-narration';
import {
  NARRATION_LEASE_MS,
  PAGES_PER_BATCH,
  acceptState,
  chooseVoice,
  nativeNarration,
  pageQueue,
  positionAfterCompletion,
  sortVoices,
  spokenWord,
  startIndexFor,
  type NativeNarrationState,
  type NativeVoice,
  type QueueChunk,
} from './native-narration';
import { requireReader } from './cloud';

export type NarrationUiStatus = 'idle' | 'loading' | 'playing' | 'buffering' | 'paused';
export type NarrationPrefs = { voice: string; pace: 'lento' | 'normal' | 'rapido' };
type Position = { page: number; chunk: number; char: number };
type PageText = { words: Word[]; chunks: Chunk[] };

export const NARRATION_SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const DEFAULT_PREFS: NarrationPrefs = { voice: '', pace: 'normal' };
const PAGE_CACHE_LIMIT = 40;
// Same fallback as the website when a voice gives no word boundaries.
const ESTIMATED_CHARS_PER_SECOND = 13;

function readPrefs(userId: string): NarrationPrefs {
  try {
    const saved = JSON.parse(localStorage.getItem(`acervo-android-narration:${userId}`) ?? '{}') as Partial<NarrationPrefs>;
    return {
      voice: typeof saved.voice === 'string' ? saved.voice : '',
      pace: saved.pace === 'lento' || saved.pace === 'rapido' ? saved.pace : 'normal',
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

async function readPageText(doc: PDFDocumentProxy, page: number): Promise<PageText> {
  const pdfjs = await import('pdfjs-dist');
  const pdfPage = await doc.getPage(page);
  const viewport = pdfPage.getViewport({ scale: 1 });
  const content = await pdfPage.getTextContent();
  const words: Word[] = [];
  for (const item of content.items) {
    if (!('str' in item) || !item.str.trim()) continue;
    const tx = pdfjs.Util.transform(viewport.transform, item.transform);
    const height = Math.hypot(tx[2], tx[3]);
    const length = item.str.length || 1;
    for (const match of item.str.matchAll(/\S+/g)) {
      words.push({
        text: match[0],
        x: tx[4] + (item.width * match.index) / length,
        y: tx[5] - height,
        w: (item.width * match[0].length) / length,
        h: height,
      });
    }
  }
  return { words, chunks: makeChunks(words) };
}

export function useNativeNarration({
  doc,
  page,
  userId,
  title,
  savedAudio,
  onFollowPage,
  onSaveAudio,
}: {
  doc: PDFDocumentProxy | null;
  page: number;
  userId: string;
  title: string;
  savedAudio: { page: number; chunk: number } | null;
  onFollowPage: (page: number) => void;
  onSaveAudio: (page: number, chunk: number) => void;
}) {
  const [available] = useState(() => nativeNarration.available());
  const [status, setStatus] = useState<NarrationUiStatus>('idle');
  const [error, setError] = useState('');
  const [voices, setVoices] = useState<NativeVoice[]>([]);
  const [prefs, setPrefsState] = useState<NarrationPrefs>(() => readPrefs(userId));
  const [rate, setRateState] = useState(1);
  const [active, setActive] = useState<{ page: number; word: number } | null>(null);

  const cache = useRef(new Map<number, Promise<PageText>>());
  const sessionRef = useRef<string | null>(null);
  const sequenceRef = useRef(0);
  const tokenRef = useRef(0);
  const positionRef = useRef<Position | null>(savedAudio ? { ...savedAudio, char: 0 } : null);
  const statusRef = useRef<NarrationUiStatus>('idle');
  const pageRef = useRef(page);
  const prefsRef = useRef(prefs);
  const rateRef = useRef(rate);
  const voicesRef = useRef(voices);
  const lastSaveRef = useRef(0);
  const estimateRef = useRef({ key: '', startedAt: 0, startChar: 0, boundary: false });
  const followRef = useRef(onFollowPage);
  const saveRef = useRef(onSaveAudio);

  pageRef.current = page;
  followRef.current = onFollowPage;
  saveRef.current = onSaveAudio;
  voicesRef.current = voices;

  const updateStatus = (next: NarrationUiStatus) => {
    statusRef.current = next;
    setStatus(next);
  };

  const pageText = useCallback((target: number) => {
    if (!doc) return Promise.reject(new Error('Livro ainda não carregado.'));
    const map = cache.current;
    let entry = map.get(target);
    if (entry) {
      map.delete(target);
    } else {
      entry = readPageText(doc, target);
      entry.catch(() => map.delete(target));
    }
    map.set(target, entry);
    while (map.size > PAGE_CACHE_LIMIT) {
      const oldest = map.keys().next().value;
      if (oldest === undefined) break;
      map.delete(oldest);
    }
    return entry;
  }, [doc]);

  useEffect(() => {
    cache.current = new Map();
  }, [doc]);

  const savePosition = useCallback((position: Position, force: boolean) => {
    positionRef.current = position;
    if (!force && Date.now() - lastSaveRef.current < 3000) return;
    lastSaveRef.current = Date.now();
    saveRef.current(position.page, position.chunk);
  }, []);

  const handleState = useCallback((state: NativeNarrationState) => {
    if (!acceptState(sessionRef.current, sequenceRef.current, state)) return;
    sequenceRef.current = state.sequence;
    const position = { page: state.page, chunk: state.chunk, char: state.char };

    if (state.status === 'playing' || state.status === 'buffering' || state.status === 'paused') {
      updateStatus(state.status);
      if (state.page >= 1) {
        savePosition(position, state.status === 'paused');
        if (state.status !== 'paused' && state.page !== pageRef.current) followRef.current(state.page);
        const key = `${state.page}:${state.chunk}`;
        const estimate = estimateRef.current;
        if (estimate.key !== key) estimateRef.current = { key, startedAt: Date.now(), startChar: state.char, boundary: false };
        else if (state.char !== estimate.startChar) estimate.boundary = true;
        const sequence = state.sequence;
        void pageText(state.page).then(text => {
          if (sequenceRef.current === sequence) setActive({ page: state.page, word: spokenWord(text.chunks, state.chunk, state.char) });
        }).catch(() => {});
      }
      return;
    }

    // Terminal states end this session; nothing restarts automatically.
    sessionRef.current = null;
    updateStatus('idle');
    setActive(null);
    if (state.status === 'completed') {
  // A completed book must restart from its first page on the next Play action.
  savePosition(positionAfterCompletion(), true);
} else if (state.page >= 1) {
  savePosition(position, true);
    }
    if (state.status === 'error' || state.status === 'expired') {
      setError(state.message || 'Não foi possível continuar a narração.');
    }
  }, [pageText, savePosition]);

  // Native events plus a state read whenever the app returns to the foreground.
  // One subscription that always calls the latest handler, so an older listener can never consume an event.
  const handleStateRef = useRef(handleState);
  handleStateRef.current = handleState;
  useEffect(() => {
    if (!available) return;
    let disposed = false;
    let unsubscribe: (() => void) | undefined;
    const handleState = (state: NativeNarrationState) => handleStateRef.current(state);
    void nativeNarration.onState(handleState).then(remove => {
      if (disposed) remove();
      else unsubscribe = remove;
    });
    const onVisible = () => {
      if (document.visibilityState === 'visible' && sessionRef.current) {
        void nativeNarration.state().then(handleState).catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      disposed = true;
      unsubscribe?.();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [available]);

  useEffect(() => {
    if (!available) return;
    let disposed = false;
    nativeNarration.voices()
      .then(list => { if (!disposed) setVoices(sortVoices(list)); })
      .catch(() => {});
    return () => { disposed = true; };
  }, [available]);

  // Leaving the reader always ends playback; locking the screen does not.
  useEffect(() => () => {
    tokenRef.current++;
    const session = sessionRef.current;
    sessionRef.current = null;
    if (session) void nativeNarration.stop(session).catch(() => {});
    if (positionRef.current && statusRef.current !== 'idle') saveRef.current(positionRef.current.page, positionRef.current.chunk);
  }, []);

  // Word-follow estimate for device voices that report no word boundaries.
  useEffect(() => {
    if (status !== 'playing') return;
    const timer = setInterval(() => {
      const estimate = estimateRef.current;
      const position = positionRef.current;
      if (estimate.boundary || !position || document.visibilityState !== 'visible') return;
      const elapsed = Date.now() - estimate.startedAt;
      if (elapsed < 900) return;
      const speed = deviceRate(rateRef.current, prefsRef.current.pace);
      const char = estimate.startChar + Math.floor((elapsed / 1000) * ESTIMATED_CHARS_PER_SECOND * speed);
      void pageText(position.page).then(text => {
        if (!estimateRef.current.boundary && estimateRef.current.key === estimate.key) {
          setActive({ page: position.page, word: spokenWord(text.chunks, position.chunk, char) });
        }
      }).catch(() => {});
    }, 200);
    return () => clearInterval(timer);
  }, [status, pageText]);

  const play = useCallback(async (fromPage: number, chunk: number, char: number) => {
    if (!available || !doc) return;
    const token = ++tokenRef.current;
    const previous = sessionRef.current;
    sessionRef.current = null;
    setError('');
    updateStatus('loading');
    try {
      await requireReader(userId);
      const initial: QueueChunk[] = [];
      let next = fromPage;
      while (next <= doc.numPages && (initial.length === 0 || next < fromPage + 2)) {
        initial.push(...pageQueue(next, (await pageText(next)).chunks));
        next++;
        if (token !== tokenRef.current) return;
      }
      if (!initial.length) {
        if (previous) void nativeNarration.stop(previous).catch(() => {});
        updateStatus('idle');
        setError('Não há texto para ouvir a partir desta página.');
        return;
      }
      const startIndex = startIndexFor(initial, fromPage, chunk);
      const first = initial[startIndex];
      const startChar = first && first.page === fromPage && first.chunk === chunk ? char : 0;
      const sessionId = crypto.randomUUID();
      const done = next > doc.numPages;
      sessionRef.current = sessionId;
      sequenceRef.current = 0;
      estimateRef.current = { key: '', startedAt: Date.now(), startChar: 0, boundary: false };
      await nativeNarration.start({
        sessionId,
        title,
        voice: chooseVoice(voicesRef.current, prefsRef.current.voice)?.id ?? '',
        rate: deviceRate(rateRef.current, prefsRef.current.pace),
        chunks: initial,
        startIndex,
        startChar,
        done,
        leaseMs: NARRATION_LEASE_MS,
      });
      if (token !== tokenRef.current) return;
      if (statusRef.current === 'loading') updateStatus('playing');

      // Hand the rest of the book to the native queue so it keeps reading with the screen locked.
      let page = next;
      while (page <= doc.numPages) {
        const end = Math.min(doc.numPages, page + PAGES_PER_BATCH - 1);
        const batch: QueueChunk[] = [];
        for (let target = page; target <= end; target++) batch.push(...pageQueue(target, (await pageText(target)).chunks));
        if (sessionRef.current !== sessionId) return;
        if (!(await nativeNarration.append(sessionId, batch, end >= doc.numPages))) return;
        page = end + 1;
      }
    } catch (failure) {
      if (token !== tokenRef.current) return;
      const message = failure instanceof Error && failure.message ? failure.message : '';
      const activeSession = sessionRef.current;
if (activeSession && statusRef.current !== 'loading') {
  // Close the native queue cleanly so it finishes the chunks already loaded
  // instead of waiting forever for pages that could not be prepared.
  try {
    const accepted = await nativeNarration.append(activeSession, [], true);
    if (accepted) {
      setError('Não foi possível carregar o restante do livro. A narração terminará após o trecho disponível.');
      return;
    }
  } catch {
    // Fall through and stop the session if the native queue cannot be closed.
  }
  if (sessionRef.current === activeSession) {
    sessionRef.current = null;
    void nativeNarration.stop(activeSession).catch(() => {});
    updateStatus('idle');
  }
  setError('Não foi possível carregar as próximas páginas. Inicie a narração novamente.');
  return;
}
sessionRef.current = null;
      updateStatus('idle');
      setError(/acesso|Entre novamente/i.test(message)
        ? 'Conecte-se à internet para validar seu acesso e ouvir o livro.'
        : message || 'Não foi possível iniciar a narração.');
    }
  }, [available, doc, pageText, title, userId]);

  const toggle = useCallback(() => {
    const session = sessionRef.current;
    const current = statusRef.current;
    if (session && (current === 'playing' || current === 'buffering')) {
      void nativeNarration.pause(session).catch(() => setError('Não foi possível pausar.'));
      return;
    }
    if (session && current === 'paused') {
      setError('');
      void nativeNarration.resume(session).catch(() => setError('Não foi possível continuar.'));
      return;
    }
    if (current === 'loading') return;
    const saved = positionRef.current;
    if (saved && doc && saved.page <= doc.numPages) {
      if (saved.page !== pageRef.current) followRef.current(saved.page);
      void play(saved.page, saved.chunk, saved.char);
    } else {
      void play(pageRef.current, 0, 0);
    }
  }, [doc, play]);

  const playFromWord = useCallback(async (word: number) => {
    if (!available || !doc) return;
    const target = pageRef.current;
    try {
      const text = await pageText(target);
      const position = narrationTarget(text.chunks, word);
      const chunk = position ? text.chunks[position.chunk] : undefined;
      if (!position || !chunk || target !== pageRef.current) return;
      setActive({ page: target, word });
      await play(target, position.chunk, characterAtWord(chunk.text, word - chunk.start));
    } catch {
      setError('Não foi possível iniciar a leitura neste trecho.');
    }
  }, [available, doc, pageText, play]);

  /** Manual page changes while listening restart the narration on the chosen page, like the website. */
  const restartAt = useCallback((target: number) => {
    const current = statusRef.current;
    if (current === 'playing' || current === 'buffering' || current === 'loading') void play(target, 0, 0);
    else if (current === 'paused') {
      const session = sessionRef.current;
      sessionRef.current = null;
      updateStatus('idle');
      setActive(null);
      positionRef.current = { page: target, chunk: 0, char: 0 };
      if (session) void nativeNarration.stop(session).catch(() => {});
    }
  }, [play]);

  const restartWithSettings = () => {
    const current = statusRef.current;
    const position = positionRef.current;
    if (position && (current === 'playing' || current === 'buffering')) void play(position.page, position.chunk, position.char);
  };

  const setPrefs = (next: NarrationPrefs) => {
    prefsRef.current = next;
    setPrefsState(next);
    try { localStorage.setItem(`acervo-android-narration:${userId}`, JSON.stringify(next)); } catch { /* preference only */ }
    restartWithSettings();
  };

  const cycleRate = () => {
    const next = NARRATION_SPEEDS[(NARRATION_SPEEDS.indexOf(rateRef.current) + 1) % NARRATION_SPEEDS.length] ?? 1;
    rateRef.current = next;
    setRateState(next);
    restartWithSettings();
  };

  const wordBox = useCallback(async (target: number, word: number) => {
    const text = await pageText(target);
    return text.words[word];
  }, [pageText]);

  return { available, status, error, voices, prefs, setPrefs, rate, cycleRate, toggle, playFromWord, restartAt, active, wordBox };
}
