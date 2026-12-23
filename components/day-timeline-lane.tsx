import Link from 'next/link';

import { TILE_COLORS } from '@/components/tile-styles';

export type TimelineMark = {
  height: number;
  href: string;
  key: string;
  label: string;
  text: string;
  top: number;
};

export type WakeMark = Pick<TimelineMark, 'height' | 'key' | 'text' | 'top'>;

export function DayTimelineLane({
  className,
  linkClassName,
  marks,
  wakes = [],
}: {
  readonly className: string;
  readonly linkClassName: string;
  readonly marks: TimelineMark[];
  readonly wakes?: WakeMark[];
}) {
  return (
    <div className={`relative ${className}`}>
      {/* Before the sleeps, so that a sleep drawn taller than it lasted covers the wake period after it rather than the other way round. */}
      {wakes.map((wake) => (
        <div
          className={`absolute inset-x-0.5 overflow-hidden rounded-md border border-dashed border-sky-400/60 px-1.5 text-sm leading-none ${TILE_COLORS.sleep.label} flex items-center`}
          key={wake.key}
          style={{ height: wake.height, top: wake.top }}
        >
          {wake.text}
        </div>
      ))}
      {marks.map((mark) => (
        <Link
          aria-label={mark.label}
          className={`absolute inset-x-0.5 overflow-hidden rounded-md px-1.5 text-sm leading-7 ${linkClassName}`}
          href={mark.href}
          key={mark.key}
          style={{ height: mark.height, top: mark.top }}
        >
          {mark.text}
        </Link>
      ))}
    </div>
  );
}
