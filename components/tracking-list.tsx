'use client';

import { CalendarDaysIcon, ChartColumnIcon } from 'lucide-react';
import Link from 'next/link';

import { type TrackingLog } from '@/app/actions/tracking';
import { type DayTotals, getDayTotals } from '@/components/day-totals';
import { TILE_COLORS } from '@/components/tile-styles';
import { formatClockTime, formatDate, formatDayLabel, formatDuration, startOfDay } from '@/components/tracking-format';
import { listWakePeriods } from '@/components/wake-periods';
import { type BottleTimeBasis, getBottleTime, useBottleTime } from '@/hooks/use-bottle-time';
import { useClockFormat } from '@/hooks/use-clock-format';
import { useDateFormat } from '@/hooks/use-date-format';
import { useNow } from '@/hooks/use-now';
import { useLogTextSize } from '@/hooks/use-text-size';
import { useTrackingLog } from '@/hooks/use-tracking-log';
import { DAY_CALENDAR_HREF, TRACKING_REPORTS_HREF } from '@/hooks/use-tracking-view';
import { toDiaperKindLabel } from '@/storage/tracking-types';

type ListEvent = {
  /**
   * How long he was awake after this sleep, up to the next one or up to now, or empty when he has not woken from it or this is not a sleep.
   */
  awake: string;
  colorClassName: string;
  details: string;
  href: string;
  key: string;
  label: string;
  note: string;
  time: number;
};

type ListDay = {
  events: ListEvent[];
  start: number;
  totals: DayTotals;
};

/**
 * Each entry sits under the day it started on; the totals are worked out as components/day-totals.ts describes.
 */
function buildDays(log: TrackingLog, now: number, is24Hour: boolean, bottleTimeBasis: BottleTimeBasis): ListDay[] {
  const events: ListEvent[] = [];
  const awakeBySleepId = new Map(listWakePeriods(log.sleeps, now).map((period) => [period.previousSleepId, `(awake ${formatDuration(period.end - period.start)})`]));

  for (const sleep of log.sleeps) {
    const start = new Date(sleep.startedAt).getTime();
    const end = sleep.endedAt === null ? null : new Date(sleep.endedAt).getTime();
    events.push({
      awake: awakeBySleepId.get(sleep.id) ?? '',
      colorClassName: TILE_COLORS.sleep.label,
      details: end === null ? 'still sleeping' : `${formatDuration(end - start)}, woke ${formatClockTime(end, is24Hour)}`,
      href: `/track/sleep?id=${sleep.id}`,
      key: `sleep-${sleep.id}`,
      label: 'Sleep',
      note: sleep.note,
      time: start,
    });
  }

  for (const bottle of log.bottles) {
    /**
     * The details name whichever of the bottle's two times is not the one it is listed at.
     */
    const isAtTouchedLips = bottleTimeBasis === 'touched-lips' && bottle.touchedLipsAt !== null;
    let otherTime = '';
    if (isAtTouchedLips) {
      otherTime = `prepared ${formatClockTime(bottle.preparedAt, is24Hour)}`;
    } else if (bottle.touchedLipsAt !== null) {
      otherTime = `touched lips ${formatClockTime(bottle.touchedLipsAt, is24Hour)}`;
    }

    const details = [bottle.drankMilliliters === null ? '' : `drank ${bottle.drankMilliliters} ml`, otherTime];
    events.push({
      awake: '',
      colorClassName: TILE_COLORS.bottle.label,
      details: details.filter((detail) => detail !== '').join(', '),
      href: `/track/bottle?id=${bottle.id}`,
      key: `bottle-${bottle.id}`,
      label: 'Bottle',
      note: bottle.note,
      time: getBottleTime(bottle, bottleTimeBasis),
    });
  }

  for (const diaper of log.diapers) {
    events.push({
      awake: '',
      colorClassName: TILE_COLORS.diaper.label,
      details: toDiaperKindLabel(diaper.kind),
      href: `/track/diaper?id=${diaper.id}`,
      key: `diaper-${diaper.id}`,
      label: 'Diaper',
      note: diaper.note,
      time: new Date(diaper.changedAt).getTime(),
    });
  }

  for (const medicine of log.medicines) {
    events.push({
      awake: '',
      colorClassName: TILE_COLORS.medicine.label,
      details: `${medicine.name} ${medicine.amountMilliliters} ml`,
      href: `/track/medicine?id=${medicine.id}`,
      key: `medicine-${medicine.id}`,
      label: 'Medicine',
      note: medicine.note,
      time: new Date(medicine.givenAt).getTime(),
    });
  }

  events.sort((first, second) => second.time - first.time);

  const days: ListDay[] = [];
  for (const event of events) {
    const start = startOfDay(event.time);
    let day = days.at(-1);
    if (day?.start !== start) {
      day = { events: [], start, totals: getDayTotals(log, start, now, bottleTimeBasis) };
      days.push(day);
    }

    day.events.push(event);
  }

  return days;
}

export function TrackingList({ secretHash }: { readonly secretHash: string }) {
  const { error, log } = useTrackingLog(secretHash);
  const { is24Hour } = useClockFormat();
  const { bottleTimeBasis } = useBottleTime();
  const { dateFormat } = useDateFormat();
  const now = useNow();
  const { zoom } = useLogTextSize();

  const days = log === null || now === null ? [] : buildDays(log, now, is24Hour, bottleTimeBasis);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-1 self-end">
        <Link aria-label="Reports" className="text-faint p-1" href={TRACKING_REPORTS_HREF}>
          <ChartColumnIcon className="size-5" />
        </Link>
        <Link aria-label="Day calendar" className="text-faint p-1" href={DAY_CALENDAR_HREF}>
          <CalendarDaysIcon className="size-5" />
        </Link>
      </div>
      {error !== null && <p className="text-sm text-accent">{error}</p>}
      {log !== null && days.length === 0 && <p className="text-faint text-sm">Nothing tracked yet.</p>}
      {now !== null && (
        <div className="flex flex-col gap-6" style={{ zoom }}>
          {days.map((day) => (
            <section className="flex flex-col gap-2" key={day.start}>
              <header className="border-foreground/10 flex flex-col border-b pb-1">
                <h2 className="text-lg font-semibold">
                  <Link href={`${DAY_CALENDAR_HREF}?date=${formatDate(day.start, 'iso')}`}>{formatDayLabel(day.start, now, dateFormat)}</Link>
                </h2>
                <p className="text-faint text-sm">
                  Total sleep {formatDuration(day.totals.sleepMilliseconds)} · night total {formatDuration(day.totals.nightMilliseconds)} · nap total{' '}
                  {formatDuration(day.totals.napMilliseconds)}
                </p>
                <p className="text-faint text-sm">
                  Drank {day.totals.drankMilliliters} ml · {day.totals.diaperCount} {day.totals.diaperCount === 1 ? 'diaper' : 'diapers'}
                </p>
              </header>
              <ul className="flex flex-col">
                {day.events.map((event) => (
                  <li key={event.key}>
                    {/* The newest entry is at the top, so the time awake after a sleep goes above it. */}
                    {event.awake !== '' && (
                      <div className="flex gap-3 pt-2 text-sm">
                        <span className="w-16 shrink-0" />
                        <span className="text-faint">
                          {/* The label again, unseen, so that this lines up with the details below whatever the font. */}
                          <span aria-hidden className="invisible font-semibold">
                            {event.label}
                          </span>{' '}
                          {event.awake}
                        </span>
                      </div>
                    )}
                    <Link className="flex gap-3 py-2" href={event.href}>
                      <span className="text-muted w-16 shrink-0 text-sm tabular-nums">{formatClockTime(event.time, is24Hour)}</span>
                      <span className="flex min-w-0 flex-col">
                        <span className="text-sm">
                          <span className={`font-semibold ${event.colorClassName}`}>{event.label}</span>
                          {event.details !== '' && <span className="text-foreground/70"> {event.details}</span>}
                        </span>
                        {event.note !== '' && <span className="text-faint text-sm whitespace-pre-wrap break-words italic">{event.note}</span>}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
