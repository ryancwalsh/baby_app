import { type ReactNode } from 'react';

import { clockTimeFromMinutesIntoNight, type PeriodSummary } from '@/components/report-summary';
import { TILE_COLORS } from '@/components/tile-styles';
import { formatAgo, formatClockTime, formatDate, formatDuration, startOfDay } from '@/components/tracking-format';
import { getNightMilliliters, type NightReport } from '@/components/tracking-reports';

export const WEEK_DAY_COUNT = 7;
const PERCENT = 100;

const CARD_CLASS_NAME = 'border-foreground/15 flex flex-col gap-3 rounded-2xl border px-4 py-4';

export function formatDay(dayStart: number) {
  return formatDate(dayStart, 'weekday-month-day');
}

export function pluralize(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function Section({ children, title }: { readonly children: ReactNode; readonly title: string }) {
  return (
    <section className={CARD_CLASS_NAME}>
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function describeNight(night: NightReport | undefined, nightStart: number, is24Hour: boolean): string {
  let text = `Night of ${formatDay(nightStart)}: nothing logged.`;
  if (night !== undefined) {
    const fedCount = night.wakings.filter((waking) => waking.hasBottle).length;
    const milliliters = getNightMilliliters(night);
    const bottles = fedCount === 0 ? '' : `, ${fedCount} with a bottle${milliliters > 0 ? ` (${milliliters} ml)` : ''}`;
    const soFar = night.isInProgress ? ' (so far)' : '';
    text = `Night of ${formatDay(nightStart)}${soFar}: ${formatClockTime(night.bedtime, is24Hour)}–${formatClockTime(night.wakeTime, is24Hour)}, ${pluralize(night.wakings.length, 'waking', 'wakings')}${bottles}. Longest stretch ${formatDuration(night.longestStretchMilliseconds)}, ${formatDuration(night.sleepMilliseconds)} asleep.`;
  }

  return text;
}

export function LastNight({ is24Hour, night, now }: { readonly is24Hour: boolean; readonly night: NightReport | undefined; readonly now: number }) {
  let content = <p className="text-faint text-sm">No night sleep logged yet.</p>;
  if (night !== undefined) {
    const fedCount = night.wakings.filter((waking) => waking.hasBottle).length;
    const facts = [
      { label: 'Bedtime', value: formatClockTime(night.bedtime, is24Hour) },
      { label: night.isInProgress ? 'Latest wake' : 'Up for the day', value: formatClockTime(night.wakeTime, is24Hour) },
      { label: 'Wakings', value: `${night.wakings.length}${fedCount > 0 ? ` (${fedCount} fed)` : ''}` },
      { label: 'Longest stretch', value: formatDuration(night.longestStretchMilliseconds) },
      { label: 'Asleep', value: formatDuration(night.sleepMilliseconds) },
      { label: 'Drank at night', value: `${getNightMilliliters(night)} ml` },
    ];
    content = (
      <>
        <dl className="grid grid-cols-3 gap-2">
          {facts.map((fact) => (
            <div className={`flex flex-col rounded-xl border px-3 py-2 ${TILE_COLORS.sleep.border}`} key={fact.label}>
              <dt className={`text-sm ${TILE_COLORS.sleep.label}`}>{fact.label}</dt>
              <dd className="text-xl tabular-nums">{fact.value}</dd>
            </div>
          ))}
        </dl>
        {night.wakings.length > 0 && (
          <ol className="text-muted flex flex-col gap-1 text-sm tabular-nums">
            {night.wakings.map((waking) => (
              <li key={waking.start}>
                Awake {formatClockTime(waking.start, is24Hour)}–{formatClockTime(waking.end, is24Hour)} ({formatDuration(waking.end - waking.start)})
                {waking.hasBottle && <span className={TILE_COLORS.bottle.label}> · bottle{waking.drankMilliliters > 0 ? ` ${waking.drankMilliliters} ml` : ''}</span>}
              </li>
            ))}
          </ol>
        )}
        {night.isInProgress && <p className="text-faint text-sm">Still going on, so these are only so far ({formatAgo(now - night.wakeTime)} since the latest wake or sleep).</p>}
      </>
    );
  }

  return <Section title={night === undefined ? 'Last night' : `Last night · ${formatDay(night.nightStart)}`}>{content}</Section>;
}

type ComparisonRow = {
  format: (value: number) => string;
  label: string;
  pick: (summary: PeriodSummary) => null | number;
};

export function WeekComparison({
  is24Hour,
  now,
  previous,
  recent,
}: {
  readonly is24Hour: boolean;
  readonly now: number;
  readonly previous: PeriodSummary;
  readonly recent: PeriodSummary;
}) {
  const referenceMidnight = startOfDay(now);
  const formatClock = (minutes: number) => formatClockTime(clockTimeFromMinutesIntoNight(minutes, referenceMidnight), is24Hour);
  const rows: ComparisonRow[] = [
    { format: formatDuration, label: 'Sleep a day', pick: (summary) => summary.averageSleepMilliseconds },
    { format: formatDuration, label: 'Night sleep', pick: (summary) => summary.averageNightMilliseconds },
    { format: formatDuration, label: 'Longest stretch', pick: (summary) => summary.averageLongestStretchMilliseconds },
    { format: (value) => value.toFixed(1), label: 'Wakings a night', pick: (summary) => summary.averageWakings },
    { format: (value) => `${Math.round(value * PERCENT)}%`, label: 'Wakings fed', pick: (summary) => summary.fedWakingShare },
    { format: (value) => `${Math.round(value)} ml`, label: 'Drank at night', pick: (summary) => summary.averageNightMilliliters },
    { format: formatClock, label: 'Bedtime', pick: (summary) => summary.averageBedtimeMinutes },
    { format: formatClock, label: 'Up for the day', pick: (summary) => summary.averageWakeMinutes },
    { format: (value) => value.toFixed(1), label: 'Naps a day', pick: (summary) => summary.averageNapCount },
    { format: formatDuration, label: 'Nap time a day', pick: (summary) => summary.averageNapMilliseconds },
    { format: (value) => `${Math.round(value)} ml`, label: 'Drank a day', pick: (summary) => summary.averageDrankMilliliters },
    { format: (value) => value.toFixed(1), label: 'Diapers a day', pick: (summary) => summary.averageDiapers },
    { format: (value) => `${Math.round(value * PERCENT)}%`, label: 'Days with a poop', pick: (summary) => summary.poopDayShare },
  ];

  return (
    <Section title="This week against last">
      <p className="text-faint text-sm">
        Averages over the last {WEEK_DAY_COUNT} finished days and nights, and the {WEEK_DAY_COUNT} before them. Today and tonight are left out until they are over.
      </p>
      <table className="w-full table-fixed border-collapse text-sm tabular-nums">
        <thead>
          <tr className="text-muted">
            <th className="w-2/5 py-1 text-left font-normal" scope="col">
              <span className="sr-only">Measure</span>
            </th>
            <th className="py-1 text-right font-normal" scope="col">
              Last 7
            </th>
            <th className="py-1 text-right font-normal" scope="col">
              7 before
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const recentValue = row.pick(recent);
            const previousValue = row.pick(previous);

            return (
              <tr className="border-foreground/10 border-t" key={row.label}>
                <th className="text-muted py-1.5 text-left font-normal" scope="row">
                  {row.label}
                </th>
                <td className="py-1.5 text-right">{recentValue === null ? '–' : row.format(recentValue)}</td>
                <td className="text-muted py-1.5 text-right">{previousValue === null ? '–' : row.format(previousValue)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Section>
  );
}
