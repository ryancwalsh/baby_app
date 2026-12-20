'use client';

import { RotateCcwIcon } from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';

import { NanitTemperature } from '@/components/nanit-temperature';
import { TILE_BUTTON_CLASS_NAME, TILE_COLORS } from '@/components/tile-styles';
import { formatClockTime, formatRunningDuration } from '@/components/tracking-format';
import { useClockFormat } from '@/hooks/use-clock-format';
import { useLocalStorage } from '@/hooks/use-local-storage';

const STOPWATCH_KEY = 'baby-app-stopwatch';

type Stopwatch = {
  /**
   * Time banked by earlier runs, before the current one started.
   */
  elapsedMilliseconds: number;
  startedAt: null | number;
};

const STOPPED_STOPWATCH: Stopwatch = { elapsedMilliseconds: 0, startedAt: null };

function parseStopwatch(value: null | string | undefined): Stopwatch {
  let stopwatch = STOPPED_STOPWATCH;
  if (value !== null && value !== undefined) {
    try {
      stopwatch = { ...STOPPED_STOPWATCH, ...(JSON.parse(value) as Partial<Stopwatch>) };
    } catch {
      /**
       * Anything unreadable is a stopwatch at zero.
       */
    }
  }

  return stopwatch;
}

/**
 * Per phone, in local storage, and kept as the moment it started rather than a ticking count, so it keeps time while the screen is locked and survives a reload.
 */
export function StopwatchTile({ now, secretHash }: { readonly now: number; readonly secretHash: string }) {
  const { store, value } = useLocalStorage(STOPWATCH_KEY);
  const stopwatch = parseStopwatch(value);
  const isRunning = stopwatch.startedAt !== null;
  const elapsed = stopwatch.elapsedMilliseconds + (stopwatch.startedAt === null ? 0 : now - stopwatch.startedAt);
  const colors = TILE_COLORS.stopwatch;
  const [isBlackedOut, setIsBlackedOut] = useState(false);
  const formattedElapsed = formatRunningDuration(elapsed);
  const { is24Hour } = useClockFormat();

  const isAtZero = !isRunning && elapsed === 0;

  function startOrPause() {
    const current = Date.now();
    store(
      JSON.stringify(
        stopwatch.startedAt === null
          ? { elapsedMilliseconds: stopwatch.elapsedMilliseconds, startedAt: current }
          : { elapsedMilliseconds: stopwatch.elapsedMilliseconds + current - stopwatch.startedAt, startedAt: null },
      ),
    );
  }

  function restart() {
    store(JSON.stringify({ elapsedMilliseconds: 0, startedAt: Date.now() }));
  }

  let startLabel = 'Start';
  if (isRunning) {
    startLabel = 'Pause';
  } else if (elapsed > 0) {
    startLabel = 'Resume';
  }

  return (
    <div className={`relative flex flex-col gap-3 rounded-2xl border p-4 ${colors.border} ${colors.surface}`}>
      {/*
        Like the clock, tapping a running stopwatch blacks out the whole screen but for the count, for timing something in the dark nursery.
      */}
      <button
        aria-label={isRunning ? 'Black out the screen' : undefined}
        className="flex flex-col gap-1 text-left disabled:cursor-default"
        disabled={!isRunning}
        onClick={() => {
          setIsBlackedOut(true);
        }}
        type="button"
      >
        <span className={`text-lg font-semibold ${colors.label}`}>Stopwatch</span>
        <span className="text-2xl tabular-nums">{formattedElapsed}</span>
      </button>
      <div className="flex gap-2">
        <button className={`${TILE_BUTTON_CLASS_NAME} ${colors.border} ${colors.label}`} onClick={startOrPause} type="button">
          {startLabel}
        </button>
        {(isRunning || elapsed > 0) && (
          <button
            className={`${TILE_BUTTON_CLASS_NAME} ${colors.border} ${colors.label}`}
            onClick={() => {
              store(null);
            }}
            type="button"
          >
            Reset
          </button>
        )}
      </div>

      {/*
        A stopwatch at zero has nothing to lose to a stray tap, so the whole tile starts it, through a button stretched over everything.
      */}
      {isAtZero && <button aria-label="Start the stopwatch" className="absolute inset-0 rounded-2xl" onClick={startOrPause} type="button" />}

      {/*
        Portaled to the body, because the tiles sit inside a CSS `zoom` for the per-phone text size, which would otherwise scale the blackout too. The crib temperature and the time of day sit above the count, as large, so the phone also serves as a bedside clock.
      */}
      {isRunning &&
        isBlackedOut &&
        createPortal(
          <div className="fixed inset-0 z-50 bg-black">
            <button
              aria-label="Leave the blacked out screen"
              className="flex size-full cursor-default flex-col items-center justify-center gap-[5vw] text-[15vw] leading-none whitespace-nowrap text-white/70 tabular-nums"
              onClick={() => {
                setIsBlackedOut(false);
              }}
              type="button"
            >
              <NanitTemperature secretHash={secretHash} size="inherit" />
              <span>{formatClockTime(now, is24Hour)}</span>
              <span>{formattedElapsed}</span>
            </button>
            {/*
              Starts the count again from zero and leaves the screen blacked out, for timing the next thing without turning the light of the tile back on.
            */}
            <button aria-label="Restart the stopwatch from zero" className="absolute top-[env(safe-area-inset-top)] right-0 p-6 text-white/60" onClick={restart} type="button">
              <RotateCcwIcon className="size-8" />
            </button>
          </div>,
          document.body,
        )}
    </div>
  );
}
