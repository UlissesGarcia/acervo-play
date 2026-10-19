export type ReadingActivity = { id: string; user_id: string; book_id: string; seconds: number; pages: number[]; updated_at: string };

export function activeSeconds(elapsedMs: number, visible: boolean, idleMs: number, narrating: boolean) {
  if (!visible || (!narrating && idleMs >= 120_000)) return 0;
  return Math.max(0, Math.min(5, elapsedMs / 1000));
}

export function activityTotals(rows: Pick<ReadingActivity, "seconds" | "pages">[]) {
  return { seconds: rows.reduce((sum, row) => sum + row.seconds, 0), pages: new Set(rows.flatMap((row) => row.pages)).size };
}

export function readingDuration(seconds: number) {
  if (!seconds) return "—";
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}