'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { type Lullaby } from '@/app/actions/lullaby';
import { toLocalTimestampName } from '@/storage/timestamps';

const LOOP_MODE_STORAGE_KEY = 'lullaby-loop-mode';

/**
 * `one` repeats the current lullaby, `all` walks the list and wraps, `off`
 * stops at the end of the track.
 */
export type LoopMode = 'all' | 'off' | 'one';

const NEXT_LOOP_MODE: Record<LoopMode, LoopMode> = {
  all: 'off',
  off: 'one',
  one: 'all',
};

const DEFAULT_LOOP_MODE: LoopMode = 'one';

function isLoopMode(value: null | string): value is LoopMode {
  return value !== null && Object.keys(NEXT_LOOP_MODE).includes(value);
}

/**
 * What plays when a track reaches its end, or null for silence. `one` never gets here, because the audio element loops the track itself and does not end.
 */
export function getTrackAfterEnd({ currentUrl, loopMode, lullabies }: { readonly currentUrl: null | string; readonly loopMode: LoopMode; readonly lullabies: Lullaby[] | null }) {
  const currentIndex = lullabies?.findIndex((lullaby) => lullaby.url === currentUrl) ?? -1;
  const nextLullaby = lullabies === null ? undefined : lullabies[(currentIndex + 1) % lullabies.length];

  return loopMode === 'all' && currentIndex !== -1 && nextLullaby !== undefined ? nextLullaby.url : null;
}

/**
 * The track a press of play would start: the one last played, or the first in the list until one has been. A track that has since been deleted no longer counts.
 */
export function getSelectedLullaby(lullabies: Lullaby[] | null, currentUrl: null | string) {
  return lullabies?.find((lullaby) => lullaby.url === currentUrl) ?? lullabies?.[0];
}

/**
 * With a single lullaby, looping the list and looping the track are the same
 * thing, so `all` is stepped over.
 */
function getNextLoopMode(mode: LoopMode, lullabyCount: number) {
  const nextMode = NEXT_LOOP_MODE[mode];

  return lullabyCount === 1 && nextMode === 'all' ? NEXT_LOOP_MODE[nextMode] : nextMode;
}

type LullabyAudio = {
  currentUrl: null | string;
  cycleLoopMode: () => void;
  isPlaying: boolean;
  loopMode: LoopMode;
  /**
   * With a recording's UTC name shown in this phone's time zone.
   */
  lullabies: Lullaby[] | null;
  nextLoopMode: LoopMode;
  playTrack: (url: string) => void;
  /**
   * How far into the current track it is, and how long the track is, in seconds. The duration is zero until the track has loaded enough to know it.
   */
  position: { durationSeconds: number; elapsedSeconds: number };
  /**
   * Puts the list in this order, which is the order it plays in from then on.
   */
  reorderLullabies: (fileNames: string[]) => void;
  seek: (seconds: number) => void;
  /**
   * The track that is playing, or paused, or would start on a press of play. There is always one while the list has any.
   */
  selectedLullaby: Lullaby | undefined;
  setLullabies: (lullabies: Lullaby[]) => void;
};

const LullabyAudioContext = createContext<LullabyAudio | null>(null);

export function useLullabyAudio() {
  const audio = useContext(LullabyAudioContext);

  if (audio === null) {
    throw new Error('useLullabyAudio needs a LullabyAudioProvider above it.');
  }

  return audio;
}

/**
 * The playing half of the lullabies lives here, above the router, so a track
 * keeps playing while another tab is on screen. This is mounted once by the
 * root layout; the player UI under `/lullabies` unmounts on navigation and the
 * sound would go with it.
 *
 * A single `<audio>` element is reused across tracks rather than one per track:
 * only one lullaby ever plays, and a shared element keeps looping and pausing
 * in one place.
 */
export function LullabyAudioProvider({ children }: { readonly children: React.ReactNode }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [lullabies, setLullabies] = useState<Lullaby[] | null>(null);
  const [currentUrl, setCurrentUrl] = useState<null | string>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loopMode, setLoopMode] = useState<LoopMode>(DEFAULT_LOOP_MODE);
  const [position, setPosition] = useState({ durationSeconds: 0, elapsedSeconds: 0 });
  const nextLoopMode = getNextLoopMode(loopMode, lullabies?.length ?? 0);

  /**
   * The stored mode is read after mount rather than during render, because the
   * server has no localStorage and the two would disagree.
   */
  useEffect(() => {
    const storedMode = window.localStorage.getItem(LOOP_MODE_STORAGE_KEY);

    if (isLoopMode(storedMode)) {
      setLoopMode(storedMode);
    }
  }, []);

  /**
   * `loop` is a property rather than an attribute, so it is set imperatively.
   * Looping the whole list is done by hand when a track ends.
   */
  useEffect(() => {
    if (audioRef.current !== null) {
      audioRef.current.loop = loopMode === 'one';
    }
  }, [loopMode]);

  const cycleLoopMode = useCallback(() => {
    setLoopMode(nextLoopMode);
    window.localStorage.setItem(LOOP_MODE_STORAGE_KEY, nextLoopMode);
  }, [nextLoopMode]);

  const startTrack = useCallback((url: string) => {
    const audio = audioRef.current;

    if (audio !== null) {
      setCurrentUrl(url);
      audio.src = url;
      void audio.play();
    }
  }, []);

  const playTrack = useCallback(
    (url: string) => {
      const audio = audioRef.current;

      if (audio !== null) {
        if (url === currentUrl) {
          if (isPlaying) {
            audio.pause();
          } else {
            void audio.play();
          }
        } else {
          startTrack(url);
        }
      }
    },
    [currentUrl, isPlaying, startTrack],
  );

  const reorderLullabies = useCallback((fileNames: string[]) => {
    setLullabies((previous) => (previous === null ? previous : fileNames.flatMap((fileName) => previous.filter((lullaby) => lullaby.fileName === fileName))));
  }, []);

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current;

    if (audio !== null && Number.isFinite(audio.duration)) {
      audio.currentTime = Math.min(Math.max(seconds, 0), audio.duration);
      setPosition({ durationSeconds: audio.duration, elapsedSeconds: audio.currentTime });
    }
  }, []);

  function updatePosition() {
    const audio = audioRef.current;

    if (audio !== null) {
      setPosition({ durationSeconds: Number.isFinite(audio.duration) ? audio.duration : 0, elapsedSeconds: audio.currentTime });
    }
  }

  function handleEnded() {
    const nextUrl = getTrackAfterEnd({ currentUrl, loopMode, lullabies });

    if (nextUrl === null) {
      setIsPlaying(false);
    } else {
      startTrack(nextUrl);
    }
  }

  const value = useMemo(() => {
    const shownLullabies = lullabies?.map((lullaby) => ({ ...lullaby, name: toLocalTimestampName(lullaby.name) })) ?? null;

    return {
      currentUrl,
      cycleLoopMode,
      isPlaying,
      loopMode,
      lullabies: shownLullabies,
      nextLoopMode,
      playTrack,
      position,
      reorderLullabies,
      seek,
      selectedLullaby: getSelectedLullaby(shownLullabies, currentUrl),
      setLullabies,
    };
  }, [currentUrl, cycleLoopMode, isPlaying, loopMode, lullabies, nextLoopMode, playTrack, position, reorderLullabies, seek]);

  return (
    <LullabyAudioContext value={value}>
      {children}
      <audio
        onDurationChange={() => updatePosition()}
        onEnded={() => handleEnded()}
        onLoadedMetadata={() => updatePosition()}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
        onTimeUpdate={() => updatePosition()}
        ref={audioRef}
      />
    </LullabyAudioContext>
  );
}
