import { type TrackingLog } from '@/app/actions/tracking';
import { type DayTotals, getDayTotals } from '@/components/day-totals';
import { isNap } from '@/components/sleep-predictions';
import { startOfDay, startOfNextDay } from '@/components/tracking-format';
import { MILLISECONDS_PER_HOUR, MILLISECONDS_PER_MINUTE } from '@/constants/time';
import { type BottleTimeBasis, getBottleTime } from '@/hooks/use-bottle-time';

/**
 * A night is named for the evening it starts on: a night sleep belongs to the day it started on, unless it started before noon, when it belongs to the evening before. So a 03:00 stretch is part of the night that began the evening before.
 */
const NIGHT_BELONGS_TO_EVENING_BEFORE_MILLISECONDS = 12 * MILLISECONDS_PER_HOUR;

/**
 * A bottle is often logged as touched lips a few minutes before the sleep it interrupted is ended, so a bottle this long before a waking still counts as part of it.
 */
const BOTTLE_BEFORE_WAKING_MILLISECONDS = 15 * MILLISECONDS_PER_MINUTE;

export type Waking = {
  /**
   * What was drunk from the bottles given during the waking, or zero when none was.
   */
  drankMilliliters: number;
  end: number;
  hasBottle: boolean;
  start: number;
};

export type NightSleep = { end: number; start: number };

export type NightReport = {
  bedtime: number;
  bottleTimes: number[];
  /**
   * Still going on, or not yet morning: its numbers are only so far, so it is left out of averages.
   */
  isInProgress: boolean;
  longestStretchMilliseconds: number;
  /**
   * The local midnight of the evening the night began on.
   */
  nightStart: number;
  sleepMilliseconds: number;
  sleeps: NightSleep[];
  wakeTime: number;
  wakings: Waking[];
};

export type DayReport = {
  bottleCount: number;
  dayStart: number;
  /**
   * Today, whose numbers are only so far, so it is left out of averages.
   */
  isInProgress: boolean;
  napCount: number;
  peeCount: number;
  poopCount: number;
  totals: DayTotals;
};

/**
 * The time of day `HH:MM` on the local day that starts at `midnight`.
 */
function atTimeOfDay(midnight: number, timeOfDay: string): number {
  const [hours = 0, minutes = 0] = timeOfDay.split(':').map(Number);
  const date = new Date(midnight);
  date.setHours(hours, minutes, 0, 0);

  return date.getTime();
}

export function getNightStart(sleepStart: number): number {
  return startOfDay(sleepStart - NIGHT_BELONGS_TO_EVENING_BEFORE_MILLISECONDS);
}

/**
 * The local midnights of the last `dayCount` days, oldest first, ending today.
 */
export function listRecentDayStarts(now: number, dayCount: number): number[] {
  const dayStarts: number[] = [];
  const date = new Date(startOfDay(now));
  date.setDate(date.getDate() - (dayCount - 1));
  for (let index = 0; index < dayCount; index += 1) {
    dayStarts.push(date.getTime());
    date.setDate(date.getDate() + 1);
  }

  return dayStarts;
}

/**
 * Every night sleep grouped into the night it belongs to, with the gaps between them as wakings. Each bottle is counted towards at most one waking: the first whose gap it falls in, or began shortly before. A bottle at bedtime or after the morning wake is not a waking.
 */
export function buildNightReports(log: TrackingLog, now: number, bottleTimeBasis: BottleTimeBasis): Map<number, NightReport> {
  const sleepsByNight = new Map<number, NightSleep[]>();
  const hasOpenSleepByNight = new Set<number>();

  for (const sleep of log.sleeps) {
    const start = new Date(sleep.startedAt).getTime();
    const end = sleep.endedAt === null ? now : new Date(sleep.endedAt).getTime();
    if (!isNap(start, end, log.settings)) {
      const nightStart = getNightStart(start);
      const nightSleeps = sleepsByNight.get(nightStart) ?? [];
      nightSleeps.push({ end, start });
      sleepsByNight.set(nightStart, nightSleeps);
      if (sleep.endedAt === null) {
        hasOpenSleepByNight.add(nightStart);
      }
    }
  }

  const bottles = log.bottles.map((bottle) => ({ drankMilliliters: bottle.drankMilliliters ?? 0, time: getBottleTime(bottle, bottleTimeBasis) }));
  const reports = new Map<number, NightReport>();

  for (const [nightStart, nightSleeps] of sleepsByNight) {
    nightSleeps.sort((first, second) => first.start - second.start);
    const firstSleep = nightSleeps[0];
    const lastSleep = nightSleeps.at(-1);
    if (firstSleep !== undefined && lastSleep !== undefined) {
      const wakings: Waking[] = [];
      for (let index = 1; index < nightSleeps.length; index += 1) {
        const before = nightSleeps[index - 1];
        const after = nightSleeps[index];
        if (before !== undefined && after !== undefined && after.start > before.end) {
          wakings.push({ drankMilliliters: 0, end: after.start, hasBottle: false, start: before.end });
        }
      }

      const bottleTimes: number[] = [];
      for (const bottle of bottles) {
        if (bottle.time >= firstSleep.start && bottle.time <= lastSleep.end) {
          bottleTimes.push(bottle.time);
        }

        const waking = wakings.find((candidate) => bottle.time >= candidate.start - BOTTLE_BEFORE_WAKING_MILLISECONDS && bottle.time <= candidate.end);
        if (waking !== undefined) {
          waking.hasBottle = true;
          waking.drankMilliliters += bottle.drankMilliliters;
        }
      }

      let sleepMilliseconds = 0;
      let longestStretchMilliseconds = 0;
      for (const nightSleep of nightSleeps) {
        sleepMilliseconds += nightSleep.end - nightSleep.start;
        longestStretchMilliseconds = Math.max(longestStretchMilliseconds, nightSleep.end - nightSleep.start);
      }

      const morning = atTimeOfDay(startOfNextDay(nightStart), log.settings.dayStartsAt);

      reports.set(nightStart, {
        bedtime: firstSleep.start,
        bottleTimes,
        isInProgress: hasOpenSleepByNight.has(nightStart) || now < morning,
        longestStretchMilliseconds,
        nightStart,
        sleepMilliseconds,
        sleeps: nightSleeps,
        wakeTime: lastSleep.end,
        wakings,
      });
    }
  }

  return reports;
}

export function buildDayReport(log: TrackingLog, dayStart: number, now: number, bottleTimeBasis: BottleTimeBasis): DayReport {
  const dayEnd = startOfNextDay(dayStart);
  const report: DayReport = {
    bottleCount: 0,
    dayStart,
    isInProgress: now < dayEnd,
    napCount: 0,
    peeCount: 0,
    poopCount: 0,
    totals: getDayTotals(log, dayStart, now, bottleTimeBasis),
  };

  for (const sleep of log.sleeps) {
    const start = new Date(sleep.startedAt).getTime();
    const end = sleep.endedAt === null ? now : new Date(sleep.endedAt).getTime();
    if (start >= dayStart && start < dayEnd && isNap(start, end, log.settings)) {
      report.napCount += 1;
    }
  }

  for (const bottle of log.bottles) {
    const time = getBottleTime(bottle, bottleTimeBasis);
    if (time >= dayStart && time < dayEnd) {
      report.bottleCount += 1;
    }
  }

  for (const diaper of log.diapers) {
    const time = new Date(diaper.changedAt).getTime();
    if (time >= dayStart && time < dayEnd) {
      if (diaper.kind === 'poop') {
        report.poopCount += 1;
      } else {
        report.peeCount += 1;
      }
    }
  }

  return report;
}

export function getNightMilliliters(night: NightReport): number {
  let milliliters = 0;
  for (const waking of night.wakings) {
    milliliters += waking.drankMilliliters;
  }

  return milliliters;
}

/**
 * For the y axis of a duration chart: whole hours.
 */
export function toHours(milliseconds: number): number {
  return milliseconds / MILLISECONDS_PER_HOUR;
}
