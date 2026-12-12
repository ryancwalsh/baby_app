import { type DayReport, getNightMilliliters, type NightReport } from '@/components/tracking-reports';
import { MILLISECONDS_PER_MINUTE } from '@/constants/time';

export function average(values: number[]): null | number {
  let sum = 0;
  for (const value of values) {
    sum += value;
  }

  return values.length === 0 ? null : sum / values.length;
}

/**
 * Minutes since the local midnight `nightStart`, so that a bedtime of 23:30 and one of 00:30 average to midnight rather than to noon.
 */
export function minutesIntoNight(time: number, nightStart: number): number {
  return (time - nightStart) / MILLISECONDS_PER_MINUTE;
}

/**
 * A clock time from minutes since a local midnight, on any day, for showing an average bedtime or wake time.
 */
export function clockTimeFromMinutesIntoNight(minutes: number, referenceMidnight: number): number {
  const date = new Date(referenceMidnight);
  date.setHours(0, Math.round(minutes), 0, 0);

  return date.getTime();
}

export type PeriodSummary = {
  averageBedtimeMinutes: null | number;
  averageDiapers: null | number;
  averageDrankMilliliters: null | number;
  averageLongestStretchMilliseconds: null | number;
  averageNapCount: null | number;
  averageNapMilliseconds: null | number;
  averageNightMilliliters: null | number;
  averageNightMilliseconds: null | number;
  averageSleepMilliseconds: null | number;
  averageWakeMinutes: null | number;
  averageWakings: null | number;
  dayCount: number;
  fedWakingShare: null | number;
  nightCount: number;
  poopDayShare: null | number;
};

/**
 * Averages over finished days and nights only, since a day or a night still going on would drag every average down.
 */
export function summarizePeriod(days: DayReport[], nights: NightReport[]): PeriodSummary {
  const finishedDays = days.filter((day) => !day.isInProgress);
  const finishedNights = nights.filter((night) => !night.isInProgress);
  let wakingCount = 0;
  let fedWakingCount = 0;
  for (const night of finishedNights) {
    wakingCount += night.wakings.length;
    fedWakingCount += night.wakings.filter((waking) => waking.hasBottle).length;
  }

  return {
    averageBedtimeMinutes: average(finishedNights.map((night) => minutesIntoNight(night.bedtime, night.nightStart))),
    averageDiapers: average(finishedDays.map((day) => day.poopCount + day.peeCount)),
    averageDrankMilliliters: average(finishedDays.map((day) => day.totals.drankMilliliters)),
    averageLongestStretchMilliseconds: average(finishedNights.map((night) => night.longestStretchMilliseconds)),
    averageNapCount: average(finishedDays.map((day) => day.napCount)),
    averageNapMilliseconds: average(finishedDays.map((day) => day.totals.napMilliseconds)),
    averageNightMilliliters: average(finishedNights.map((night) => getNightMilliliters(night))),
    averageNightMilliseconds: average(finishedNights.map((night) => night.sleepMilliseconds)),
    averageSleepMilliseconds: average(finishedDays.map((day) => day.totals.sleepMilliseconds)),
    averageWakeMinutes: average(finishedNights.map((night) => minutesIntoNight(night.wakeTime, night.nightStart))),
    averageWakings: average(finishedNights.map((night) => night.wakings.length)),
    dayCount: finishedDays.length,
    fedWakingShare: wakingCount === 0 ? null : fedWakingCount / wakingCount,
    nightCount: finishedNights.length,
    poopDayShare: finishedDays.length === 0 ? null : finishedDays.filter((day) => day.poopCount > 0).length / finishedDays.length,
  };
}
