import { describe, expect, it } from 'vitest';

import { listWakePeriods } from '@/components/wake-periods';
import { type Sleep } from '@/storage/tracking-types';

function at(time: string): number {
  return new Date(`2026-12-20T${time}:00Z`).getTime();
}

function toSleep(id: number, start: string, end: null | string): Sleep {
  return { endedAt: end === null ? null : new Date(at(end)).toISOString(), id, note: '', startedAt: new Date(at(start)).toISOString() };
}

describe('listWakePeriods', () => {
  it('finds the gaps between sleeps given newest first, and the one still going on', () => {
    expect(listWakePeriods([toSleep(2, '10:27', '11:00'), toSleep(1, '08:00', '09:00')], at('12:00'))).toEqual([
      { end: at('10:27'), nextSleepId: 2, previousSleepId: 1, start: at('09:00') },
      { end: at('12:00'), nextSleepId: null, previousSleepId: 2, start: at('11:00') },
    ]);
  });

  it('is not awake now while a sleep is running', () => {
    expect(listWakePeriods([toSleep(2, '10:00', null), toSleep(1, '08:00', '09:00')], at('12:00'))).toEqual([
      { end: at('10:00'), nextSleepId: 2, previousSleepId: 1, start: at('09:00') },
    ]);
  });

  it('has no gap between sleeps that touch or overlap', () => {
    expect(listWakePeriods([toSleep(3, '09:00', '09:30'), toSleep(2, '08:15', '08:30'), toSleep(1, '08:00', '09:00')], at('09:30'))).toEqual([]);
  });

  it('knows nothing before the first sleep', () => {
    expect(listWakePeriods([], at('12:00'))).toEqual([]);
  });
});
