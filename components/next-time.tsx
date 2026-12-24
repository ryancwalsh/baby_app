'use client';

import { formatClockTime, formatDuration } from '@/components/tracking-format';
import { MILLISECONDS_PER_MINUTE } from '@/constants/time';

/**
 * When the next sleep is due. Once it is overdue, it says how long ago it was due instead.
 */
export function NextTime({ is24Hour, now, time }: { readonly is24Hour: boolean; readonly now: number; readonly time: number }) {
  const minutes = Math.round((time - now) / MILLISECONDS_PER_MINUTE);
  const distance = formatDuration(Math.abs(minutes) * MILLISECONDS_PER_MINUTE);

  return (
    <span className="text-foreground/70 text-base tabular-nums">
      Next: {formatClockTime(time, is24Hour)} ({minutes >= 0 ? `in ${distance}` : `${distance} ago`})
    </span>
  );
}
