import { type TrackingLog } from '@/app/actions/tracking';
import { WEEK_DAY_COUNT } from '@/components/report-sections';
import { summarizePeriod } from '@/components/report-summary';
import { startOfDay } from '@/components/tracking-format';
import { buildDayReport, buildNightReports, type DayReport, listRecentDayStarts, type NightReport } from '@/components/tracking-reports';
import { type BottleTimeBasis } from '@/hooks/use-bottle-time';

export function getLatestPoop(log: TrackingLog): null | number {
  let latest: null | number = null;
  for (const diaper of log.diapers) {
    if (diaper.kind === 'poop') {
      latest = Math.max(latest ?? 0, new Date(diaper.changedAt).getTime());
    }
  }

  return latest;
}

export function formatHoursAxis(hours: number) {
  return `${Math.round(hours)}h`;
}

export function formatCountAxis(count: number) {
  return String(Math.round(count));
}

export function buildReports(log: TrackingLog, now: number, bottleTimeBasis: BottleTimeBasis, rangeDayCount: number) {
  const nightReports = buildNightReports(log, now, bottleTimeBasis);
  const comparisonDayStarts = listRecentDayStarts(now, WEEK_DAY_COUNT * 2 + 1);
  const rangeDayStarts = listRecentDayStarts(now, rangeDayCount);
  const today = startOfDay(now);

  /**
   * The finished days of the comparison are the 14 before today; the finished nights are the 14 evenings before tonight's.
   */
  const comparisonDays = comparisonDayStarts.map((dayStart) => buildDayReport(log, dayStart, now, bottleTimeBasis));
  const finishedDays = comparisonDays.filter((day) => day.dayStart < today);
  const nightsFor = (dayStarts: number[]) => dayStarts.flatMap((dayStart) => nightReports.get(dayStart) ?? []);
  const finishedNightStarts = comparisonDayStarts.filter((dayStart) => {
    const night = nightReports.get(dayStart);

    return night === undefined || !night.isInProgress;
  });
  const recentNightStarts = finishedNightStarts.slice(-WEEK_DAY_COUNT);
  const previousNightStarts = finishedNightStarts.slice(-WEEK_DAY_COUNT * 2, -WEEK_DAY_COUNT);

  /**
   * Tonight's evening is in the night charts only once it has a sleep in it, so the latest column is not always empty before bedtime.
   */
  const nightStarts = rangeDayStarts.filter((dayStart) => dayStart < today || nightReports.has(dayStart));

  let latestNight: NightReport | undefined;
  for (const night of nightReports.values()) {
    if (latestNight === undefined || night.nightStart > latestNight.nightStart) {
      latestNight = night;
    }
  }

  return {
    days: rangeDayStarts.map((dayStart) => buildDayReport(log, dayStart, now, bottleTimeBasis)),
    latestNight,
    nightReports,
    nightStarts,
    previous: summarizePeriod(finishedDays.slice(0, WEEK_DAY_COUNT), nightsFor(previousNightStarts)),
    recent: summarizePeriod(finishedDays.slice(WEEK_DAY_COUNT), nightsFor(recentNightStarts)),
  };
}

export function describeSoFar(day: DayReport) {
  return day.isInProgress ? ' (so far)' : '';
}
