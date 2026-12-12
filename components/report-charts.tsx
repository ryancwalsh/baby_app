'use client';

import { useState } from 'react';

import { formatShortClockTime } from '@/components/tracking-format';
import { MILLISECONDS_PER_HOUR } from '@/constants/time';

const CHART_HEIGHT_PIXELS = 160;
const NIGHT_CHART_HEIGHT_PIXELS = 240;

/**
 * The night chart runs from 18:00 on the evening to 10:00 the next morning, which holds every bedtime and wake time worth showing; anything outside is clipped to the edge.
 */
const NIGHT_CHART_STARTS_AFTER_MIDNIGHT_HOURS = 18;
const NIGHT_CHART_HOURS = 16;
const NIGHT_CHART_LABEL_EVERY_HOURS = 4;

const AXIS_LABEL_FORMAT = new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'numeric' });

export type ChartSegment = {
  className: string;
  value: number;
};

export type ChartBar = {
  /**
   * Shown under the chart when the bar is tapped.
   */
  detail: string;
  key: number;
  segments: ChartSegment[];
};

export type LegendEntry = {
  className: string;
  label: string;
};

/**
 * A maximum for the axis that is a whole number of steps, and never zero, so an empty chart still draws.
 */
export function getAxisMaximum(values: number[], step: number): number {
  let maximum = 0;
  for (const value of values) {
    maximum = Math.max(maximum, value);
  }

  return Math.max(step, Math.ceil(maximum / step) * step);
}

function Legend({ entries }: { readonly entries: LegendEntry[] }) {
  return (
    <ul className="text-muted flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {entries.map((entry) => (
        <li className="flex items-center gap-1.5" key={entry.label}>
          <span className={`inline-block size-2.5 rounded-sm ${entry.className}`} />
          {entry.label}
        </li>
      ))}
    </ul>
  );
}

/**
 * The first, middle, and last dates under a chart: enough to place a bar without a label under every one.
 */
function DateAxis({ keys }: { readonly keys: number[] }) {
  const first = keys[0];
  const middle = keys[Math.floor(keys.length / 2)];
  const last = keys.at(-1);

  return (
    <div className="text-faint ml-9 flex justify-between text-xs tabular-nums">
      <span>{first === undefined ? '' : AXIS_LABEL_FORMAT.format(first)}</span>
      <span>{middle === undefined || keys.length < 3 ? '' : AXIS_LABEL_FORMAT.format(middle)}</span>
      <span>{last === undefined ? '' : AXIS_LABEL_FORMAT.format(last)}</span>
    </div>
  );
}

/**
 * The tapped bar's details, or the latest bar's until one is tapped.
 */
function Detail({ text }: { readonly text: string }) {
  return <p className="text-muted min-h-10 text-sm">{text}</p>;
}

/**
 * Stacked bars, oldest on the left. There is no hover on a phone, so a tap on a bar shows its numbers underneath instead of a tooltip.
 */
export function BarChart({
  bars,
  formatAxisValue,
  legend,
  maximum,
}: {
  readonly bars: ChartBar[];
  readonly formatAxisValue: (value: number) => string;
  readonly legend: LegendEntry[];
  readonly maximum: number;
}) {
  const [selectedKey, setSelectedKey] = useState<null | number>(null);
  const selectedBar = bars.find((bar) => bar.key === selectedKey) ?? bars.at(-1);

  return (
    <div className="flex flex-col gap-2">
      {legend.length > 1 && <Legend entries={legend} />}
      <div className="flex gap-1">
        <div className="text-faint flex w-8 shrink-0 flex-col justify-between text-right text-xs tabular-nums" style={{ height: CHART_HEIGHT_PIXELS }}>
          <span className="-translate-y-1/2">{formatAxisValue(maximum)}</span>
          <span>{formatAxisValue(maximum / 2)}</span>
          <span className="translate-y-1/2">0</span>
        </div>
        <div className="border-foreground/15 relative flex flex-1 items-end gap-px border-b" style={{ height: CHART_HEIGHT_PIXELS }}>
          <div className="border-foreground/10 pointer-events-none absolute inset-x-0 top-0 border-t" />
          <div className="border-foreground/10 pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed" />
          {bars.map((bar) => (
            <button
              aria-label={bar.detail}
              className={`relative flex h-full min-w-0 flex-1 flex-col-reverse gap-[2px] rounded-t-sm ${bar.key === selectedBar?.key ? 'bg-foreground/10' : ''}`}
              key={bar.key}
              onClick={() => setSelectedKey(bar.key)}
              type="button"
            >
              {bar.segments.map((segment) =>
                segment.value > 0 ? (
                  <span
                    className={`block w-full shrink-0 last:rounded-t-[3px] ${segment.className}`}
                    key={segment.className}
                    style={{ height: `${(segment.value / maximum) * 100}%` }}
                  />
                ) : null,
              )}
            </button>
          ))}
        </div>
      </div>
      <DateAxis keys={bars.map((bar) => bar.key)} />
      <Detail text={selectedBar?.detail ?? ''} />
    </div>
  );
}

/**
 * Where a time falls down a night's column, as a share of its height.
 */
function toShare(time: number, nightStart: number) {
  const windowStart = nightStart + NIGHT_CHART_STARTS_AFTER_MIDNIGHT_HOURS * MILLISECONDS_PER_HOUR;
  const share = (time - windowStart) / (NIGHT_CHART_HOURS * MILLISECONDS_PER_HOUR);

  return Math.min(Math.max(share, 0), 1);
}

export type NightColumn = {
  bottleTimes: number[];
  detail: string;
  key: number;
  sleeps: Array<{ end: number; start: number }>;
};

/**
 * Each night as a column from evening at the top to morning at the bottom, its sleeps filled in, so the gaps are the wakings and the dots are the bottles. Bedtime drifting later, or a gap closing up, shows at a glance.
 */
export function NightChart({ columns, is24Hour }: { readonly columns: NightColumn[]; readonly is24Hour: boolean }) {
  const [selectedKey, setSelectedKey] = useState<null | number>(null);
  const selectedColumn = columns.find((column) => column.key === selectedKey) ?? columns.at(-1);
  const hourLabels: number[] = [];
  for (let hours = 0; hours <= NIGHT_CHART_HOURS; hours += NIGHT_CHART_LABEL_EVERY_HOURS) {
    hourLabels.push(hours);
  }

  /**
   * The axis labels are clock times on a fixed evening, which is close enough for labels on every night but the two a year the clocks change.
   */
  const labelNight = columns[0]?.key ?? 0;

  return (
    <div className="flex flex-col gap-2">
      <Legend
        entries={[
          { className: 'bg-sky-500/60', label: 'Asleep' },
          { className: 'bg-orange-500', label: 'Bottle' },
        ]}
      />
      <div className="flex gap-1">
        <div className="text-faint relative w-8 shrink-0 text-right text-xs tabular-nums" style={{ height: NIGHT_CHART_HEIGHT_PIXELS }}>
          {hourLabels.map((hours) => (
            <span className="absolute right-0 -translate-y-1/2" key={hours} style={{ top: `${(hours / NIGHT_CHART_HOURS) * 100}%` }}>
              {formatShortClockTime(labelNight + (NIGHT_CHART_STARTS_AFTER_MIDNIGHT_HOURS + hours) * MILLISECONDS_PER_HOUR, is24Hour)}
            </span>
          ))}
        </div>
        <div className="border-foreground/15 relative flex flex-1 gap-px border-y" style={{ height: NIGHT_CHART_HEIGHT_PIXELS }}>
          {hourLabels.map((hours) => (
            <div
              className="border-foreground/10 pointer-events-none absolute inset-x-0 border-t border-dashed"
              key={hours}
              style={{ top: `${(hours / NIGHT_CHART_HOURS) * 100}%` }}
            />
          ))}
          {columns.map((column) => (
            <button
              aria-label={column.detail}
              className={`relative h-full min-w-0 flex-1 ${column.key === selectedColumn?.key ? 'bg-foreground/10' : ''}`}
              key={column.key}
              onClick={() => setSelectedKey(column.key)}
              type="button"
            >
              {column.sleeps.map((sleep) => {
                const top = toShare(sleep.start, column.key);

                return (
                  <span
                    className="absolute inset-x-0 rounded-[2px] bg-sky-500/60"
                    key={sleep.start}
                    style={{ height: `${(toShare(sleep.end, column.key) - top) * 100}%`, top: `${top * 100}%` }}
                  />
                );
              })}
              {column.bottleTimes.map((time) => (
                <span
                  className="ring-background absolute left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-orange-500 ring-2"
                  key={time}
                  style={{ top: `${toShare(time, column.key) * 100}%` }}
                />
              ))}
            </button>
          ))}
        </div>
      </div>
      <DateAxis keys={columns.map((column) => column.key)} />
      <Detail text={selectedColumn?.detail ?? ''} />
    </div>
  );
}
