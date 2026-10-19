import { useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";
import { activeSeconds, type ReadingActivity } from "@/lib/reading-activity";
import { pendingActivities, removeActivity, writeActivity } from "@/lib/reader-cache";

export function useReadingActivity(userId: string, bookId: string, page: number, ready: boolean, narrating: boolean) {
  const state = useRef({ page, narrating });
  state.current = { page, narrating };
  useEffect(() => {
    if (!ready) return;
    let elapsed = 0;
    let lastTick = performance.now();
    let lastInteraction = lastTick;
    let visible = document.visibilityState === "visible";
    const entry: ReadingActivity = { id: crypto.randomUUID(), user_id: userId, book_id: bookId, seconds: 0, pages: [], updated_at: new Date().toISOString() };
    let chain = Promise.resolve();
    const tick = () => {
      const now = performance.now();
      const seconds = activeSeconds(now - lastTick, visible, lastTick - lastInteraction, state.current.narrating);
      lastTick = now;
      elapsed += seconds;
      if (seconds > 0 && !entry.pages.includes(state.current.page)) entry.pages.push(state.current.page);
      entry.seconds = Math.floor(elapsed);
      entry.updated_at = new Date().toISOString();
    };
    const flush = () => {
      const snapshot = { ...entry, pages: [...entry.pages] };
      chain = chain.catch(() => {}).then(async () => {
        if (snapshot.seconds > 0) await writeActivity(snapshot);
        if (!navigator.onLine) return;
        for (const pending of await pendingActivities(userId)) {
          const { error } = await supabase.from("reading_activity").upsert(pending);
          if (error) return;
          await removeActivity(pending.id);
        }
      });
      void chain.catch(() => {});
    };
    const interact = () => { lastInteraction = performance.now(); };
    const visibility = () => { tick(); visible = document.visibilityState === "visible"; lastTick = performance.now(); if (visible) interact(); flush(); };
    const leave = () => { tick(); flush(); };
    const timer = window.setInterval(tick, 1000);
    const saver = window.setInterval(flush, 15_000);
    const events = ["pointerdown", "pointermove", "keydown", "scroll", "touchstart"];
    for (const event of events) window.addEventListener(event, interact, { passive: true, capture: true });
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("online", flush);
    window.addEventListener("pagehide", leave);
    flush();
    return () => {
      clearInterval(timer); clearInterval(saver); leave();
      for (const event of events) window.removeEventListener(event, interact, true);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("online", flush);
      window.removeEventListener("pagehide", leave);
    };
  }, [userId, bookId, ready]);
}