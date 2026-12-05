import { useEffect } from 'react';

import { type Lullaby } from '@/app/actions/lullaby';
import { useLullabyAudio } from '@/components/lullaby-audio-provider';

export const FIRST = '/api/lullabies/first.mp3';
export const SECOND = '/api/lullabies/second.mp3';
export const THIRD = '/api/lullabies/third.mp3';

export const ONLY_LULLABY: Lullaby = { fileName: 'first.mp3', name: 'First', url: FIRST };

export const LULLABIES: Lullaby[] = [ONLY_LULLABY, { fileName: 'second.mp3', name: 'Second', url: SECOND }, { fileName: 'third.mp3', name: 'Third', url: THIRD }];

/**
 * The provider's state, as the latest render of `Probe` saw it.
 */
export const probe = { audio: null as unknown as ReturnType<typeof useLullabyAudio> };

export function Probe({ lullabies = LULLABIES }: { readonly lullabies?: Lullaby[] }) {
  probe.audio = useLullabyAudio();
  const { setLullabies } = probe.audio;

  useEffect(() => {
    setLullabies(lullabies);
  }, [lullabies, setLullabies]);

  return null;
}
