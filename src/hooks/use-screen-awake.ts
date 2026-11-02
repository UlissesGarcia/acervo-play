import { useEffect, useState } from "react";

type ScreenLock = EventTarget & { released: boolean; release: () => Promise<void> };
type ScreenWakeLock = { request: (type: "screen") => Promise<ScreenLock> };

/** Keep the display awake only while foreground narration is requested. */
export function useScreenAwake(playing: boolean) {
  const [status, setStatus] = useState<"off" | "active" | "unavailable">("off");

  useEffect(() => {
    if (!playing) { setStatus("off"); return; }
    const wakeLock = (navigator as Navigator & { wakeLock?: ScreenWakeLock }).wakeLock;
    if (!wakeLock) { setStatus("unavailable"); return; }
    let disposed = false;
    let requesting = false;
    let lock: ScreenLock | undefined;

    const release = () => {
      const previous = lock;
      lock = undefined;
      if (previous && !previous.released) void previous.release().catch(() => {});
    };
    const acquire = async () => {
      if (disposed || requesting || document.visibilityState !== "visible" || (lock && !lock.released)) return;
      requesting = true;
      try {
        const acquired = await wakeLock.request("screen");
        if (disposed || document.visibilityState !== "visible") {
          await acquired.release().catch(() => {});
          return;
        }
        lock = acquired;
        setStatus(acquired.released ? "unavailable" : "active");
        acquired.addEventListener("release", () => {
          if (lock === acquired) {
            lock = undefined;
            if (!disposed) setStatus("unavailable");
          }
        }, { once: true });
      } catch {
        if (!disposed) setStatus("unavailable");
      } finally {
        requesting = false;
        if (!disposed && document.visibilityState === "visible" && !lock) {
          // A visibility change while requesting may have released the late lock.
          // Retry on the next visibility event, not continuously after denial.
        }
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") void acquire();
      else { release(); setStatus("off"); }
    };
    void acquire();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", onVisibility);
      release();
    };
  }, [playing]);

  return playing ? status : "off";
}