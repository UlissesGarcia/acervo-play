/** Contract for an EXTERNAL native implementation; no native plugin is installed here. */
import { makeChunks } from "@/lib/reader-narration";

export type NarrationPosition = { page: number; chunk: number; char: number };
export type MobileVoice = { id: string; name: string; lang: string; local: boolean };
export type MobileCapabilities = { version: 1; localVoices: boolean; backgroundAudio: boolean; ownsQueue: boolean };
export type MobileQueueChunk = { page: number; chunk: number; text: string };
export type MobileNarrationQueue = {
  sessionId: string;
  profileId: string;
  bookId: string;
  title: string;
  validUntil: number;
  voiceId: string;
  rate: number;
  chunks: MobileQueueChunk[];
  startAt: NarrationPosition;
};
export type MobileNarrationState = {
  sessionId: string;
  profileId: string;
  bookId: string;
  sequence: number;
  status: "playing" | "paused" | "stopped" | "completed" | "expired" | "error";
  position: NarrationPosition;
};

export interface MobileNarrationPort {
  capabilities(): Promise<MobileCapabilities>;
  voices(): Promise<MobileVoice[]>;
  start(queue: MobileNarrationQueue): Promise<void>;
  pause(sessionId: string): Promise<void>;
  resume(sessionId: string): Promise<void>;
  seek(sessionId: string, position: NarrationPosition): Promise<void>;
  stop(sessionId: string): Promise<void>;
  state(sessionId: string): Promise<MobileNarrationState | null>;
  subscribe(listener: (state: MobileNarrationState) => void): () => void;
  clearProfile(profileId: string): Promise<void>;
}

type AuthorizedPdf = {
  numPages: number;
  getPage(page: number): Promise<{ getTextContent(): Promise<{ items: unknown[] }> }>;
};

/** Read only the PDF.js document already authorized by the reader. No file URL or token is transferred. */
export async function prepareMobileChunks(doc: AuthorizedPdf, signal?: AbortSignal): Promise<MobileQueueChunk[]> {
  const chunks: MobileQueueChunk[] = [];
  for (let page = 1; page <= doc.numPages; page++) {
    signal?.throwIfAborted();
    const pdfPage = await doc.getPage(page);
    const content = await pdfPage.getTextContent();
    signal?.throwIfAborted();
    const words = content.items.flatMap((item) => {
      if (!item || typeof item !== "object" || !("str" in item) || typeof item.str !== "string") return [];
      return (item.str.match(/\S+/g) ?? []).map((text) => ({ text, x: 0, y: 0, w: 0, h: 0 }));
    });
    chunks.push(...makeChunks(words).map((chunk, index) => ({ page, chunk: index, text: chunk.text })));
  }
  return chunks;
}

export function validMobilePosition(chunks: MobileQueueChunk[], position: NarrationPosition): boolean {
  const chunk = chunks.find((entry) => entry.page === position.page && entry.chunk === position.chunk);
  return Number.isInteger(position.page) && Number.isInteger(position.chunk) && Number.isInteger(position.char)
    && !!chunk && position.char >= 0 && position.char < chunk.text.length;
}

/** This is input validation, NOT authorization. Native code must enforce the trusted access lease too. */
export function validateMobileQueue(queue: MobileNarrationQueue, now = Date.now()): void {
  if (!queue.sessionId || !queue.profileId || !queue.bookId) throw new Error("Identidade de leitura ausente.");
  if (!Number.isFinite(queue.validUntil) || queue.validUntil <= now) throw new Error("Conecte-se para validar sua assinatura.");
  if (!queue.voiceId) throw new Error("Escolha uma voz local do aparelho.");
  if (!Number.isFinite(queue.rate) || queue.rate < 0.5 || queue.rate > 3) throw new Error("Velocidade inválida.");
  const keys = new Set<string>();
  let previousPage = 0;
  let previousChunk = -1;
  for (const chunk of queue.chunks) {
    const key = `${chunk.page}:${chunk.chunk}`;
    if (!Number.isInteger(chunk.page) || chunk.page < 1 || !Number.isInteger(chunk.chunk) || chunk.chunk < 0
      || !chunk.text.trim() || keys.has(key) || chunk.page < previousPage
      || (chunk.page === previousPage && chunk.chunk !== previousChunk + 1)
      || (chunk.page > previousPage && chunk.chunk !== 0)) throw new Error("Fila de leitura inválida.");
    keys.add(key); previousPage = chunk.page; previousChunk = chunk.chunk;
  }
  if (!validMobilePosition(queue.chunks, queue.startAt)) throw new Error("Posição de leitura inválida.");
}

export async function handoffMobileNarration(port: MobileNarrationPort, queue: MobileNarrationQueue, now: () => number = Date.now) {
  validateMobileQueue(queue, now());
  const capabilities = await port.capabilities();
  if (capabilities.version !== 1 || !capabilities.localVoices || !capabilities.backgroundAudio || !capabilities.ownsQueue)
    throw new Error("Esta versão móvel não oferece narração local em segundo plano.");
  const voices = await port.voices();
  if (!voices.some((voice) => voice.local && voice.id === queue.voiceId)) throw new Error("Voz local indisponível neste aparelho.");
  // Voice/capability lookups may take long enough for a lease to expire.
  validateMobileQueue(queue, now());
  await port.start(queue);
}

/** Ignore late events from another profile, book, playback session, or an expired queue. */
export function acceptMobileState(queue: MobileNarrationQueue, state: MobileNarrationState, lastSequence: number, now = Date.now()): boolean {
  return queue.validUntil > now && Number.isFinite(queue.validUntil)
    && state.profileId === queue.profileId && state.bookId === queue.bookId && state.sessionId === queue.sessionId
    && Number.isInteger(state.sequence) && state.sequence > lastSequence
    && validMobilePosition(queue.chunks, state.position);
}