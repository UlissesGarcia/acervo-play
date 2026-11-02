import { describe, expect, it, vi } from "vitest";
import { acceptMobileState, handoffMobileNarration, prepareMobileChunks, validateMobileQueue, type MobileNarrationPort, type MobileNarrationQueue, type MobileNarrationState } from "@/lib/mobile-narration";

const queue: MobileNarrationQueue = {
  sessionId: "session-a", profileId: "profile-a", bookId: "book-a", title: "Livro",
  validUntil: 7000, voiceId: "local", rate: 1,
  chunks: [{ page: 1, chunk: 0, text: "Olá mundo" }, { page: 2, chunk: 0, text: "Outro capítulo" }],
  startAt: { page: 1, chunk: 0, char: 4 },
};
function port(): MobileNarrationPort {
  return {
    capabilities: vi.fn().mockResolvedValue({ version: 1, localVoices: true, backgroundAudio: true, ownsQueue: true }),
    voices: vi.fn().mockResolvedValue([{ id: "local", name: "Local", lang: "pt-BR", local: true }]),
    start: vi.fn().mockResolvedValue(undefined), pause: vi.fn(), resume: vi.fn(), seek: vi.fn(), stop: vi.fn(),
    state: vi.fn(), subscribe: vi.fn(), clearProfile: vi.fn(),
  };
}
describe("external mobile narration contract (not a native-device test)", () => {
  it("hands the complete queue to the native owner, including subsequent pages and exact resume character", async () => {
    const native = port();
    await handoffMobileNarration(native, queue, () => 1000);
    expect(native.start).toHaveBeenCalledWith(queue);
    expect(queue.startAt.char).toBe(4);
    expect(queue.chunks.map((chunk) => chunk.page)).toEqual([1, 2]);
  });
  it("rejects an engine dependent on the web page for queue advancement", async () => {
    const native = port();
    vi.mocked(native.capabilities).mockResolvedValue({ version: 1, localVoices: true, backgroundAudio: true, ownsQueue: false });
    await expect(handoffMobileNarration(native, queue, () => 1000)).rejects.toThrow();
    expect(native.start).not.toHaveBeenCalled();
  });
  it("rejects network or missing voices without AI fallback", async () => {
    const native = port();
    vi.mocked(native.voices).mockResolvedValue([{ id: "local", name: "Network", lang: "pt-BR", local: false }]);
    await expect(handoffMobileNarration(native, queue, () => 1000)).rejects.toThrow();
    expect(native.start).not.toHaveBeenCalled();
  });
  it("rejects an expired access lease, including expiry during device lookups", async () => {
    const native = port();
    await expect(handoffMobileNarration(native, queue, () => 7000)).rejects.toThrow();
    const clock = vi.fn().mockReturnValueOnce(1000).mockReturnValueOnce(7000);
    await expect(handoffMobileNarration(native, queue, clock)).rejects.toThrow();
    expect(native.start).not.toHaveBeenCalled();
  });
  it("accepts only fresh state for the same profile, book and playback session", () => {
    const state: MobileNarrationState = { sessionId: "session-a", profileId: "profile-a", bookId: "book-a", sequence: 2, status: "playing", position: { page: 2, chunk: 0, char: 6 } };
    expect(acceptMobileState(queue, state, 1, 1000)).toBe(true);
    for (const change of [{ profileId: "family-b" }, { bookId: "book-b" }, { sessionId: "old" }, { sequence: 1 }]) {
      expect(acceptMobileState(queue, { ...state, ...change }, 1, 1000)).toBe(false);
    }
    expect(acceptMobileState(queue, state, 1, 7000)).toBe(false);
  });
  it("rejects positions outside the supplied text", () => {
    expect(() => validateMobileQueue({ ...queue, startAt: { page: 1, chunk: 0, char: 9 } }, 1000)).toThrow();
    expect(() => validateMobileQueue({ ...queue, chunks: [...queue.chunks, { page: 1, chunk: 0, text: "Olá mundo" }] }, 1000)).toThrow();
  });
  it("extracts all pages from an already-authorized PDF and skips pages without text", async () => {
    const chunks = await prepareMobileChunks({ numPages: 3, getPage: async (page) => ({ getTextContent: async () => ({ items: page === 2 ? [{}] : [{ str: page === 1 ? "Olá mundo" : "Última página" }] }) }) });
    expect(chunks).toEqual([{ page: 1, chunk: 0, text: "Olá mundo" }, { page: 3, chunk: 0, text: "Última página" }]);
  });
});