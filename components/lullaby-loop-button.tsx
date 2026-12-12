'use client';

import { Repeat1Icon, RepeatIcon, RepeatOffIcon } from 'lucide-react';

import { type LoopMode, useLullabyAudio } from '@/components/lullaby-audio-provider';

const LOOP_MODES: Record<LoopMode, { icon: typeof RepeatIcon; label: string }> = {
  all: { icon: RepeatIcon, label: 'Loop all' },
  off: { icon: RepeatOffIcon, label: 'Loop off' },
  one: { icon: Repeat1Icon, label: 'Loop 1' },
};

export function LullabyLoopButton() {
  const { cycleLoopMode, loopMode, nextLoopMode } = useLullabyAudio();
  const LoopIcon = LOOP_MODES[loopMode].icon;

  return (
    <button
      aria-label={`${LOOP_MODES[loopMode].label}. Switch to ${LOOP_MODES[nextLoopMode].label}.`}
      className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${loopMode === 'off' ? 'border-foreground/15' : 'border-accent/60 font-semibold text-accent'}`}
      onClick={() => cycleLoopMode()}
      type="button"
    >
      <LoopIcon className="size-4" />
      {LOOP_MODES[loopMode].label}
    </button>
  );
}
