'use client';

import { type Lullaby } from '@/app/actions/lullaby';
import { getSelectedLullaby, getTrackAfterEnd, useLullabyAudio } from '@/components/lullaby-audio-provider';

/**
 * What stands in for the playlist while the Lullabies page is locked: only the name of the track that plays next.
 *
 * Before anything has played, the next track is the one play would start. A track looping on its own is its own next.
 */
export function LullabyNext({ className, lullabies }: { readonly className: string; readonly lullabies: Lullaby[] }) {
  const { currentUrl, loopMode } = useLullabyAudio();
  let nextUrl = getTrackAfterEnd({ currentUrl, loopMode, lullabies });

  if (currentUrl === null) {
    nextUrl = getSelectedLullaby(lullabies, currentUrl)?.url ?? null;
  } else if (loopMode === 'one') {
    nextUrl = currentUrl;
  }

  const nextLullaby = lullabies.find((lullaby) => lullaby.url === nextUrl);

  return (
    <p className={`${className} text-muted text-sm`}>
      Next: <span className="text-foreground">{nextLullaby?.name ?? 'nothing. Playing stops after this one.'}</span>
    </p>
  );
}
