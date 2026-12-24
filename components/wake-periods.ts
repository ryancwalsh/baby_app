import { type Sleep } from '@/storage/tracking-types';

export type WakePeriod = {
  end: number;
  /**
   * The sleep that ended this wake period, or null while he is still awake.
   */
  nextSleepId: null | number;
  /**
   * The sleep he woke from to begin this wake period.
   */
  previousSleepId: number;
  start: number;
};

/**
 * The gaps between sleeps, oldest first, and the one still going on if he is awake now. Sleeps that overlap or touch have no gap between them, and nothing is known about the time before the first sleep.
 */
export function listWakePeriods(sleeps: Sleep[], now: number): WakePeriod[] {
  const wakePeriods: WakePeriod[] = [];
  const ordered = sleeps
    .map((sleep) => ({
      end: sleep.endedAt === null ? now : new Date(sleep.endedAt).getTime(),
      id: sleep.id,
      isRunning: sleep.endedAt === null,
      start: new Date(sleep.startedAt).getTime(),
    }))
    .sort((first, second) => first.start - second.start);

  let last: null | { end: number; id: number } = null;
  for (const sleep of ordered) {
    if (last !== null && sleep.start > last.end) {
      wakePeriods.push({ end: sleep.start, nextSleepId: sleep.id, previousSleepId: last.id, start: last.end });
    }

    if (last === null || sleep.end > last.end) {
      last = { end: sleep.end, id: sleep.id };
    }
  }

  if (last !== null && now > last.end && !ordered.some((sleep) => sleep.isRunning)) {
    wakePeriods.push({ end: now, nextSleepId: null, previousSleepId: last.id, start: last.end });
  }

  return wakePeriods;
}
