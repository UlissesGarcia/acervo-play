import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { readerKey, writeAudio, readAudio, writeProgress, readProgress, clearBookCache } from "@/lib/reader-cache";

describe("profile offline reader cache", () => {
  it("keeps profile progress separate", async () => {
    const progress = { page: 4, audioPage: 4, audioChunk: 2, audioTime: 12.5, updatedAt: new Date().toISOString() };
    await writeProgress("reader-a", "book", progress);
    expect(await readProgress("reader-a", "book")).toEqual(progress);
    expect(await readProgress("reader-b", "book")).toBeUndefined();
    expect(readerKey("a:b", "c")).not.toBe(readerKey("a", "b:c"));
  });
  it("stores generated audio and clears only one profile's book", async () => {
    const keyA = JSON.stringify(["reader-a", "book", "voice-hash"]);
    const keyB = JSON.stringify(["reader-b", "book", "voice-hash"]);
    await writeAudio(keyA, new Blob(["audio"]));
    await writeAudio(keyB, new Blob(["other audio"]));
    expect(await readAudio(keyA)).toBeDefined();
    await clearBookCache("reader-a", "book");
    expect(await readAudio(keyA)).toBeUndefined();
    expect(await readAudio(keyB)).toBeDefined();
    expect(await readProgress("reader-a", "book")).toBeUndefined();
  });
});