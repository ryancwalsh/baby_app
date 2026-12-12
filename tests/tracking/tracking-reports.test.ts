import { describe, expect, it } from 'vitest';

import { type TrackingLog } from '@/app/actions/tracking';
import { summarizePeriod } from '@/components/report-summary';
import { buildDayReport, buildNightReports, getNightMilliliters, getNightStart } from '@/components/tracking-reports';
import { type Bottle, type Sleep, type TrackingSettings } from '@/storage/tracking-types';

const SETTINGS: TrackingSettings = {
  birthDate: null,
  dayEndsAt: '18:00',
  dayStartsAt: '06:30',
  dayTotalsFrom: 'midnight',
  predictionMethod: 'fixed',
  threeNapWakeWindowMinutes: [60, 60, 60, 60],
  twoNapWakeWindowMinutes: [60, 60, 60],
};

function pad(value: number) {
  return String(value).padStart(2, '0');
}

/**
 * A local time in December 2026, so the tests read the same in any time zone.
 */
function localTime(day: number, hours = 0, minutes = 0): Date {
  return new Date(`2026-12-${pad(day)}T${pad(hours)}:${pad(minutes)}`);
}

function at(day: number, hours: number, minutes = 0): string {
  return localTime(day, hours, minutes).toISOString();
}

let nextId = 1;

function sleep(startedAt: string, endedAt: null | string): Sleep {
  nextId += 1;

  return { endedAt, id: nextId, note: '', startedAt };
}

function bottle(touchedLipsAt: string, drankMilliliters: number): Bottle {
  nextId += 1;

  return { amountMilliliters: null, drankMilliliters, id: nextId, note: '', preparedAt: touchedLipsAt, resumedAt: null, touchedLipsAt };
}

function makeLog(sleeps: Sleep[], bottles: Bottle[] = []): TrackingLog {
  return { bottles, diapers: [], medicines: [], settings: SETTINGS, sleeps };
}

const NIGHT_OF_THE_FIRST = localTime(1).getTime();
const AFTERNOON_OF_THE_SECOND = localTime(2, 15).getTime();

describe('the night reports', () => {
  it('counts a sleep after midnight towards the night that began the evening before', () => {
    expect(getNightStart(localTime(2, 3).getTime())).toBe(NIGHT_OF_THE_FIRST);
    expect(getNightStart(localTime(1, 19).getTime())).toBe(NIGHT_OF_THE_FIRST);
  });

  it('finds each gap between night sleeps as a waking, and which of them had a bottle', () => {
    const log = makeLog(
      [sleep(at(1, 19), at(1, 23)), sleep(at(1, 23, 30), at(2, 3)), sleep(at(2, 3, 10), at(2, 6, 45)), sleep(at(2, 10), at(2, 11))],
      [bottle(at(1, 18, 45), 120), bottle(at(1, 23, 5), 90), bottle(at(1, 22, 50), 30)],
    );

    const night = buildNightReports(log, AFTERNOON_OF_THE_SECOND, 'touched-lips').get(NIGHT_OF_THE_FIRST);

    expect(night?.wakings.map((waking) => waking.hasBottle)).toEqual([true, false]);
    /**
     * The bedtime bottle is not a waking, and the one just before the sleep ended belongs to the waking it began.
     */
    expect(night === undefined ? null : getNightMilliliters(night)).toBe(120);
    expect(night?.longestStretchMilliseconds).toBe(4 * 60 * 60 * 1_000);
    expect(night?.bedtime).toBe(new Date(at(1, 19)).getTime());
    expect(night?.wakeTime).toBe(new Date(at(2, 6, 45)).getTime());
    expect(night?.isInProgress).toBe(false);
  });

  it('treats a night with a sleep still going on as in progress, and leaves it out of the averages', () => {
    const log = makeLog([sleep(at(1, 19), at(1, 23)), sleep(at(1, 23, 30), null)]);
    const now = localTime(2, 2).getTime();
    const nights = [...buildNightReports(log, now, 'touched-lips').values()];

    expect(nights[0]?.isInProgress).toBe(true);
    expect(summarizePeriod([], nights).averageWakings).toBeNull();
  });

  it('counts naps by the day they started on', () => {
    const log = makeLog([sleep(at(2, 9), at(2, 10)), sleep(at(2, 13), at(2, 14, 30)), sleep(at(2, 19), at(3, 6))]);
    const day = buildDayReport(log, localTime(2).getTime(), localTime(4).getTime(), 'touched-lips');

    expect(day.napCount).toBe(2);
    expect(day.isInProgress).toBe(false);
  });
});
