'use client';

import { CalendarDaysIcon, ListIcon } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { LoginGuard } from '@/components/login-guard';
import { BarChart, type ChartBar, getAxisMaximum, NightChart, type NightColumn } from '@/components/report-charts';
import { buildReports, describeSoFar, formatCountAxis, formatHoursAxis, getLatestPoop } from '@/components/report-data';
import { MedicineSection } from '@/components/report-medicine';
import { describeNight, formatDay, LastNight, pluralize, Section, WeekComparison } from '@/components/report-sections';
import { formatAgo, formatDuration, startOfDay } from '@/components/tracking-format';
import { toHours } from '@/components/tracking-reports';
import { useBottleTime } from '@/hooks/use-bottle-time';
import { useClockFormat } from '@/hooks/use-clock-format';
import { useNow } from '@/hooks/use-now';
import { useTrackingLog } from '@/hooks/use-tracking-log';
import { DAY_CALENDAR_HREF, TRACKING_LIST_HREF } from '@/hooks/use-tracking-view';

const RANGE_DAY_COUNTS = [7, 14, 30, 90] as const;
const DEFAULT_RANGE_DAY_COUNT = 14;
const MILLILITERS_AXIS_STEP = 100;
const COUNT_AXIS_STEP = 2;
const HOURS_AXIS_STEP = 2;

function TrackingReports({ secretHash }: { readonly secretHash: string }) {
  const { error, log } = useTrackingLog(secretHash);
  const { is24Hour } = useClockFormat();
  const { bottleTimeBasis } = useBottleTime();
  const now = useNow();
  const [rangeDayCount, setRangeDayCount] = useState<number>(DEFAULT_RANGE_DAY_COUNT);

  if (now === null || log === null) {
    return error === null ? <p className="text-muted text-sm">Loading…</p> : <p className="text-sm text-accent">{error}</p>;
  }

  const { days, latestNight, nightReports, nightStarts, previous, recent } = buildReports(log, now, bottleTimeBasis, rangeDayCount);

  const wakingBars: ChartBar[] = nightStarts.map((nightStart) => {
    const night = nightReports.get(nightStart);
    const fedCount = night?.wakings.filter((waking) => waking.hasBottle).length ?? 0;

    return {
      detail: describeNight(night, nightStart, is24Hour),
      key: nightStart,
      segments: [
        { className: 'bg-orange-500/70', value: fedCount },
        { className: 'bg-foreground/30', value: (night?.wakings.length ?? 0) - fedCount },
      ],
    };
  });

  const stretchBars: ChartBar[] = nightStarts.map((nightStart) => {
    const night = nightReports.get(nightStart);

    return {
      detail: describeNight(night, nightStart, is24Hour),
      key: nightStart,
      segments: [{ className: 'bg-sky-500/60', value: toHours(night?.longestStretchMilliseconds ?? 0) }],
    };
  });

  const nightColumns: NightColumn[] = nightStarts.map((nightStart) => {
    const night = nightReports.get(nightStart);

    return {
      bottleTimes: night?.bottleTimes ?? [],
      detail: describeNight(night, nightStart, is24Hour),
      key: nightStart,
      sleeps: night?.sleeps ?? [],
    };
  });

  const sleepBars: ChartBar[] = days.map((day) => ({
    detail: `${formatDay(day.dayStart)}${describeSoFar(day)}: ${formatDuration(day.totals.sleepMilliseconds)} asleep, ${formatDuration(day.totals.nightMilliseconds)} at night and ${formatDuration(day.totals.napMilliseconds)} in ${pluralize(day.napCount, 'nap', 'naps')}.`,
    key: day.dayStart,
    segments: [
      { className: 'bg-sky-500/60', value: toHours(day.totals.nightMilliseconds) },
      { className: 'bg-sky-500/25', value: toHours(day.totals.napMilliseconds) },
    ],
  }));

  const milkBars: ChartBar[] = days.map((day) => ({
    detail: `${formatDay(day.dayStart)}${describeSoFar(day)}: drank ${day.totals.drankMilliliters} ml from ${pluralize(day.bottleCount, 'bottle', 'bottles')}${day.bottleCount > 0 ? `, ${Math.round(day.totals.drankMilliliters / day.bottleCount)} ml each on average` : ''}.`,
    key: day.dayStart,
    segments: [{ className: 'bg-orange-500/60', value: day.totals.drankMilliliters }],
  }));

  const diaperBars: ChartBar[] = days.map((day) => ({
    detail: `${formatDay(day.dayStart)}${describeSoFar(day)}: ${pluralize(day.poopCount, 'poop', 'poops')} and ${pluralize(day.peeCount, 'pee', 'pees')}.`,
    key: day.dayStart,
    segments: [
      { className: 'bg-yellow-600/70', value: day.poopCount },
      { className: 'bg-yellow-400/35', value: day.peeCount },
    ],
  }));

  const latestPoop = getLatestPoop(log);
  const rangeStart = days[0]?.dayStart ?? startOfDay(now);

  return (
    <div className="flex flex-col gap-5">
      {error !== null && <p className="text-sm text-accent">{error}</p>}

      <LastNight is24Hour={is24Hour} night={latestNight} now={now} />

      <WeekComparison is24Hour={is24Hour} now={now} previous={previous} recent={recent} />

      <div className="bg-background sticky top-0 z-10 -mx-6 flex items-center gap-2 px-6 py-2">
        <span className="text-muted text-sm">Charts over</span>
        {RANGE_DAY_COUNTS.map((dayCount) => (
          <button
            aria-pressed={dayCount === rangeDayCount}
            className={`rounded-lg border px-3 py-1.5 text-sm tabular-nums ${dayCount === rangeDayCount ? 'border-accent/60 text-accent font-semibold' : 'border-foreground/15'}`}
            key={dayCount}
            onClick={() => setRangeDayCount(dayCount)}
            type="button"
          >
            {dayCount}d
          </button>
        ))}
      </div>

      <Section title="Night wakings">
        <p className="text-faint text-sm">Each gap between night sleeps is a waking, and it counts as fed when a bottle was given in it. Tap a bar for that night.</p>
        <BarChart
          bars={wakingBars}
          formatAxisValue={formatCountAxis}
          legend={[
            { className: 'bg-orange-500/70', label: 'With a bottle' },
            { className: 'bg-foreground/30', label: 'Without' },
          ]}
          maximum={getAxisMaximum(
            wakingBars.map((bar) => (bar.segments[0]?.value ?? 0) + (bar.segments[1]?.value ?? 0)),
            COUNT_AXIS_STEP,
          )}
        />
      </Section>

      <Section title="Longest stretch">
        <p className="text-faint text-sm">The longest unbroken night sleep, which is what sleeping through grows out of.</p>
        <BarChart
          bars={stretchBars}
          formatAxisValue={formatHoursAxis}
          legend={[]}
          maximum={getAxisMaximum(
            stretchBars.map((bar) => bar.segments[0]?.value ?? 0),
            HOURS_AXIS_STEP,
          )}
        />
      </Section>

      <Section title="Nights">
        <p className="text-faint text-sm">Evening at the top, morning at the bottom: the gaps are wakings and the dots are bottles.</p>
        <NightChart columns={nightColumns} is24Hour={is24Hour} />
      </Section>

      <Section title="Sleep a day">
        <BarChart
          bars={sleepBars}
          formatAxisValue={formatHoursAxis}
          legend={[
            { className: 'bg-sky-500/60', label: 'Night' },
            { className: 'bg-sky-500/25', label: 'Naps' },
          ]}
          maximum={getAxisMaximum(
            sleepBars.map((bar) => (bar.segments[0]?.value ?? 0) + (bar.segments[1]?.value ?? 0)),
            HOURS_AXIS_STEP,
          )}
        />
      </Section>

      <Section title="Milk a day">
        <BarChart
          bars={milkBars}
          formatAxisValue={(milliliters) => String(Math.round(milliliters))}
          legend={[]}
          maximum={getAxisMaximum(
            milkBars.map((bar) => bar.segments[0]?.value ?? 0),
            MILLILITERS_AXIS_STEP,
          )}
        />
      </Section>

      <Section title="Diapers a day">
        <p className="text-faint text-sm">{latestPoop === null ? 'No poop logged yet.' : `Last poop ${formatAgo(now - latestPoop)}.`}</p>
        <BarChart
          bars={diaperBars}
          formatAxisValue={formatCountAxis}
          legend={[
            { className: 'bg-yellow-600/70', label: 'Poop' },
            { className: 'bg-yellow-400/35', label: 'Pee' },
          ]}
          maximum={getAxisMaximum(
            diaperBars.map((bar) => (bar.segments[0]?.value ?? 0) + (bar.segments[1]?.value ?? 0)),
            COUNT_AXIS_STEP,
          )}
        />
      </Section>

      <MedicineSection log={log} now={now} rangeDayCount={rangeDayCount} rangeStart={rangeStart} />
    </div>
  );
}

export function TrackingReportsPage() {
  return (
    <div className="flex flex-col gap-6 px-6 py-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Reports</h1>
        <nav className="flex items-center gap-1">
          <Link aria-label="Day calendar" className="text-faint p-1" href={DAY_CALENDAR_HREF}>
            <CalendarDaysIcon className="size-7" />
          </Link>
          <Link aria-label="Tracking list" className="text-faint p-1" href={TRACKING_LIST_HREF}>
            <ListIcon className="size-7" />
          </Link>
        </nav>
      </header>
      <LoginGuard>{(secretHash) => <TrackingReports secretHash={secretHash} />}</LoginGuard>
    </div>
  );
}
