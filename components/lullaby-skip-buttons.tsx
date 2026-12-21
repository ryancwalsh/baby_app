'use client';

import { PauseIcon, PlayIcon, SkipBackIcon, SkipForwardIcon } from 'lucide-react';

import { type Lullaby } from '@/app/actions/lullaby';
import { getSelectedLullaby, useLullabyAudio } from '@/components/lullaby-audio-provider';

const SKIP_BUTTON_CLASS_NAME = 'border-foreground/15 shrink-0 rounded-lg border p-2 disabled:opacity-30';

/**
 * Previous, play or pause, and next, from the selected lullaby. Previous and next wrap around the list. With a single lullaby there is nowhere to skip to, and a press would only pause it, so both are disabled.
 */
export function LullabySkipButtons({ lullabies }: { readonly lullabies: Lullaby[] }) {
  const { currentUrl, isPlaying, playTrack } = useLullabyAudio();
  const selectedLullaby = getSelectedLullaby(lullabies, currentUrl);
  const selectedIndex = lullabies.findIndex((lullaby) => lullaby.url === selectedLullaby?.url);
  const previousLullaby = lullabies[(selectedIndex - 1 + lullabies.length) % lullabies.length];
  const nextLullaby = lullabies[(selectedIndex + 1) % lullabies.length];
  const canSkip = lullabies.length > 1;
  const isSounding = selectedLullaby !== undefined && selectedLullaby.url === currentUrl && isPlaying;

  return (
    <>
      <button
        aria-label={previousLullaby === undefined ? 'Previous lullaby' : `Play ${previousLullaby.name}`}
        className={SKIP_BUTTON_CLASS_NAME}
        disabled={!canSkip}
        onClick={() => {
          if (previousLullaby !== undefined) {
            playTrack(previousLullaby.url);
          }
        }}
        type="button"
      >
        <SkipBackIcon className="size-4" />
      </button>
      {/* Playing the track that is already playing pauses it, so the one press does both. */}
      <button
        aria-label={selectedLullaby === undefined ? 'No lullaby to play' : `${isSounding ? 'Pause' : 'Play'} ${selectedLullaby.name}`}
        className={`${SKIP_BUTTON_CLASS_NAME} ${isSounding ? 'border-accent/60 text-accent' : ''}`}
        disabled={selectedLullaby === undefined}
        onClick={() => {
          if (selectedLullaby !== undefined) {
            playTrack(selectedLullaby.url);
          }
        }}
        type="button"
      >
        {isSounding ? <PauseIcon className="size-4" /> : <PlayIcon className="size-4" />}
      </button>
      <button
        aria-label={nextLullaby === undefined ? 'Next lullaby' : `Play ${nextLullaby.name}`}
        className={SKIP_BUTTON_CLASS_NAME}
        disabled={!canSkip}
        onClick={() => {
          if (nextLullaby !== undefined) {
            playTrack(nextLullaby.url);
          }
        }}
        type="button"
      >
        <SkipForwardIcon className="size-4" />
      </button>
    </>
  );
}
