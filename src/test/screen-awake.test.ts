import { cleanup, renderHook, waitFor, act } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useScreenAwake } from "@/hooks/use-screen-awake";

function makeLock() {
  const lock = Object.assign(new EventTarget(), {
    released: false,
    release: vi.fn(async () => { lock.released = true; lock.dispatchEvent(new Event("release")); }),
  });
  return lock;
}

function visibility(value: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", { configurable: true, value });
  act(() => document.dispatchEvent(new Event("visibilitychange")));
}

function setup(request = vi.fn().mockResolvedValue(makeLock())) {
  visibility("visible");
  Object.defineProperty(navigator, "wakeLock", { configurable: true, value: { request } });
  return request;
}

afterEach(() => {
  cleanup();
  Object.defineProperty(navigator, "wakeLock", { configurable: true, value: undefined });
  visibility("visible");
});

describe("narration screen wake lock", () => {
  it("requests a screen lock on play and releases it on pause", async () => {
    const lock = makeLock();
    const request = setup(vi.fn().mockResolvedValue(lock));
    const { result, rerender } = renderHook(({ playing }) => useScreenAwake(playing), { initialProps: { playing: false } });
    expect(request).not.toHaveBeenCalled();
    rerender({ playing: true });
    await waitFor(() => expect(result.current).toBe("active"));
    expect(request).toHaveBeenCalledWith("screen");
    rerender({ playing: false });
    expect(lock.release).toHaveBeenCalledTimes(1);
    expect(result.current).toBe("off");
  });

  it("releases the lock when leaving the reader", async () => {
    const lock = makeLock();
    setup(vi.fn().mockResolvedValue(lock));
    const { result, unmount } = renderHook(() => useScreenAwake(true));
    await waitFor(() => expect(result.current).toBe("active"));
    unmount();
    expect(lock.release).toHaveBeenCalledTimes(1);
  });

  it("reacquires on foreground return only while playing", async () => {
    const first = makeLock();
    const second = makeLock();
    const request = setup(vi.fn().mockResolvedValueOnce(first).mockResolvedValueOnce(second));
    const { result, rerender } = renderHook(({ playing }) => useScreenAwake(playing), { initialProps: { playing: true } });
    await waitFor(() => expect(result.current).toBe("active"));
    visibility("hidden");
    expect(first.release).toHaveBeenCalledTimes(1);
    visibility("visible");
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current).toBe("active"));
    rerender({ playing: false });
    visibility("hidden"); visibility("visible");
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("releases a pending request that resolves after pause", async () => {
    const lock = makeLock();
    let resolve: ((value: typeof lock) => void) | undefined;
    setup(vi.fn(() => new Promise<typeof lock>((done) => { resolve = done; })));
    const { result, rerender } = renderHook(({ playing }) => useScreenAwake(playing), { initialProps: { playing: true } });
    rerender({ playing: false });
    await act(async () => { resolve?.(lock); });
    expect(lock.release).toHaveBeenCalledTimes(1);
    expect(result.current).toBe("off");
  });

  it("handles permission denial without retry loops", async () => {
    const request = setup(vi.fn().mockRejectedValue(new Error("NotAllowedError")));
    const { result } = renderHook(() => useScreenAwake(true));
    await waitFor(() => expect(result.current).toBe("unavailable"));
    expect(request).toHaveBeenCalledTimes(1);
  });

  it("reports unsupported devices without failing playback state", () => {
    visibility("visible");
    const { result } = renderHook(() => useScreenAwake(true));
    expect(result.current).toBe("unavailable");
  });
});