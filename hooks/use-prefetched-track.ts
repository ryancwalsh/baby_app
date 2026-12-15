'use client';

import { useCallback, useEffect, useRef } from 'react';

/**
 * Keeps the whole file of the track that plays next in memory, fetched while the current one is still sounding, so that starting it needs no network. It is fetched again whenever a drag, a new loop mode, or a new track changes which track that is. A failed fetch only means the next track streams from the server as before.
 *
 * `setSource` points the audio element at a track, through its fetched copy when there is one, and lets go of the copy the element was playing before.
 */
export function usePrefetchedTrack(upcomingUrl: null | string) {
  const prefetched = useRef<null | { objectUrl: string; url: string }>(null);
  const playingObjectUrl = useRef<null | string>(null);

  useEffect(() => {
    let isCurrent = true;

    async function prefetch(url: string) {
      try {
        const response = await fetch(url);

        if (response.ok) {
          const objectUrl = URL.createObjectURL(await response.blob());

          if (isCurrent) {
            const previous = prefetched.current;

            prefetched.current = { objectUrl, url };
            if (previous !== null) {
              URL.revokeObjectURL(previous.objectUrl);
            }
          } else {
            URL.revokeObjectURL(objectUrl);
          }
        }
      } catch {
        /**
         * Nothing to do: the track will stream from the server instead.
         */
      }
    }

    if (upcomingUrl !== null && prefetched.current?.url !== upcomingUrl) {
      void prefetch(upcomingUrl);
    }

    return () => {
      isCurrent = false;
    };
  }, [upcomingUrl]);

  const setSource = useCallback((audio: HTMLAudioElement, url: string) => {
    const previousObjectUrl = playingObjectUrl.current;
    const objectUrl = prefetched.current?.url === url ? prefetched.current.objectUrl : null;

    if (objectUrl !== null) {
      prefetched.current = null;
    }

    audio.src = objectUrl ?? url;
    playingObjectUrl.current = objectUrl;

    if (previousObjectUrl !== null) {
      URL.revokeObjectURL(previousObjectUrl);
    }
  }, []);

  return { setSource };
}
