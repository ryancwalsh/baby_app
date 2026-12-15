'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { type Lullaby } from '@/app/actions/lullaby';
import { usePrefetchedTrack } from '@/hooks/use-prefetched-track';
import { toLocalTimestampName } from '@/storage/timestamps';

const LOOP_MODE_STORAGE_KEY = 'lullaby-loop-mode';

/**
 * `one` repeats the current lullaby, `all` walks the list and wraps, `off`
 * walks the list and stops after the last track.
 */
export type LoopMode = 'all' | 'off' | 'one';

const NEXT_LOOP_MODE: Record<LoopMode, LoopMode> = {
  all: 'off',
  off: 'one',
  one: 'all',
};

const DEFAULT_LOOP_MODE: LoopMode = 'one';

/**
 * How close to its end a track hands over to the next one while it is still playing. `timeupdate` arrives about every quarter of a second, so this is the smallest margin that is always caught; the fraction of a second it trims is the silence after the last word.
 */
const HANDOVER_SECONDS = 0.4;

function isLoopMode(value: null | string): value is LoopMode {
  return value !== null && Object.keys(NEXT_LOOP_MODE).includes(value);
}

/**
 * What plays when a track reaches its end, or null for silence. Both `all` and `off` go on to the next track; only `all` goes from the last back to the first. `one` never gets here, because the audio element loops the track itself and does not end.
 */
export function getTrackAfterEnd({ currentUrl, loopMode, lullabies }: { readonly currentUrl: null | string; readonly loopMode: LoopMode; readonly lullabies: Lullaby[] | null }) {
  const currentIndex = lullabies?.findIndex((lullaby) => lullaby.url === currentUrl) ?? -1;
  const isLast = lullabies !== null && currentIndex === lullabies.length - 1;
  const nextLullaby = lullabies === null ? undefined : lullabies[(currentIndex + 1) % lullabies.length];
  const isWrapAllowed = loopMode === 'all' || !isLast;

  return loopMode !== 'one' && currentIndex !== -1 && isWrapAllowed && nextLullaby !== undefined ? nextLullaby.url : null;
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
  const upcomingUrl = getTrackAfterEnd({ currentUrl, loopMode, lullabies });
  const { setSource } = usePrefetchedTrack(upcomingUrl);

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

  const startTrack = useCallback(
    (url: string) => {
      const audio = audioRef.current;

      if (audio !== null) {
        setCurrentUrl(url);
        setSource(audio, url);
        void audio.play();
      }
    },
    [setSource],
  );

  /**
   * Loads the track again where it left off and plays it. An element whose source failed (the connection dropped while it was paused, or the server restarted) stays failed, and every later `play()` on it is refused, so loading afresh is the only way back.
   */
  const reloadTrack = useCallback(
    (audio: HTMLAudioElement, url: string) => {
      const resumeAtSeconds = audio.currentTime;

      setSource(audio, url);
      audio.currentTime = resumeAtSeconds;
      void audio.play();
    },
    [setSource],
  );

  const resumeTrack = useCallback(
    async (audio: HTMLAudioElement, url: string) => {
      try {
        await audio.play();
      } catch (error) {
        /**
         * A refusal for want of a tap would be refused again, and an abort means a pause came first and won; anything else is a source to load afresh.
         */
        if (!(error instanceof DOMException && ['AbortError', 'NotAllowedError'].includes(error.name))) {
          reloadTrack(audio, url);
        }
      }
    },
    [reloadTrack],
  );

  /**
   * Pausing or resuming follows the element's own `paused` rather than `isPlaying`, which can say playing after a failed load left the element silent: then every tap paused something already paused and nothing ever played until another track was chosen.
   */
  const playTrack = useCallback(
    (url: string) => {
      const audio = audioRef.current;

      if (audio !== null) {
        if (url !== currentUrl) {
          startTrack(url);
        } else if (!audio.paused && audio.error === null) {
          audio.pause();
        } else if (audio.error === null) {
          void resumeTrack(audio, url);
        } else {
          reloadTrack(audio, url);
        }
      }
    },
    [currentUrl, reloadTrack, resumeTrack, startTrack],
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
    if (upcomingUrl === null) {
      setIsPlaying(false);
    } else {
      startTrack(upcomingUrl);
    }
  }

  /**
   * Starts the next track a moment before this one ends, while it is still playing. On a Pixel 6 with the screen off, a track that was allowed to end stayed silent: once nothing is playing, Android is free to put Chrome to sleep before the next track has loaded. Handing over while still audible, from a copy already in memory, leaves no silent gap for that to happen in. `ended` still moves on when this is missed, such as after a seek past the margin.
   */
  function handOverEarly() {
    const audio = audioRef.current;

    if (audio !== null && upcomingUrl !== null && !audio.paused && Number.isFinite(audio.duration) && audio.duration - audio.currentTime <= HANDOVER_SECONDS) {
      startTrack(upcomingUrl);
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
        onError={() => setIsPlaying(false)}
        onLoadedMetadata={() => updatePosition()}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
        onTimeUpdate={() => {
          updatePosition();
          handOverEarly();
        }}
        ref={audioRef}
      />
    </LullabyAudioContext>
  );
}
