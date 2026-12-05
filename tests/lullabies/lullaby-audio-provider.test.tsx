import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type Lullaby } from '@/app/actions/lullaby';
import { LullabyAction } from '@/components/bottom-nav-actions';
import { SECRET_HASH_KEY } from '@/components/login-guard';
import { getSelectedLullaby, getTrackAfterEnd, type LoopMode, LullabyAudioProvider, useLullabyAudio } from '@/components/lullaby-audio-provider';
import { fakeAudioPlayback } from '@/tests/lullabies/fake-audio';

vi.mock('@/app/actions/lullaby', () => ({
  getLullabiesAction: vi.fn(async () => []),
}));

const FIRST = '/api/lullabies/first.mp3';
const SECOND = '/api/lullabies/second.mp3';
const THIRD = '/api/lullabies/third.mp3';

const ONLY_LULLABY: Lullaby = { fileName: 'first.mp3', name: 'First', url: FIRST };

const LULLABIES: Lullaby[] = [ONLY_LULLABY, { fileName: 'second.mp3', name: 'Second', url: SECOND }, { fileName: 'third.mp3', name: 'Third', url: THIRD }];

/**
 * The provider's state, as the latest render saw it.
 */
let audio: ReturnType<typeof useLullabyAudio>;

function Probe({ lullabies = LULLABIES }: { readonly lullabies?: Lullaby[] }) {
  audio = useLullabyAudio();
  const { setLullabies } = audio;

  useEffect(() => {
    setLullabies(lullabies);
  }, [lullabies, setLullabies]);

  return null;
}

function getAudioElement() {
  const element = document.querySelector('audio');

  if (element === null) {
    throw new Error('The provider rendered no audio element.');
  }

  return element;
}

function renderProvider(loopMode: LoopMode, lullabies = LULLABIES) {
  window.localStorage.setItem('lullaby-loop-mode', loopMode);
  render(
    <LullabyAudioProvider>
      <Probe lullabies={lullabies} />
    </LullabyAudioProvider>,
  );
}

function endTrack() {
  act(() => {
    getAudioElement().dispatchEvent(new Event('ended'));
  });
}

describe('getTrackAfterEnd', () => {
  it('plays the next track with Loop all, and wraps from the last to the first', () => {
    expect(getTrackAfterEnd({ currentUrl: FIRST, loopMode: 'all', lullabies: LULLABIES })).toBe(SECOND);
    expect(getTrackAfterEnd({ currentUrl: THIRD, loopMode: 'all', lullabies: LULLABIES })).toBe(FIRST);
  });

  it('stops with Loop off, even with tracks left', () => {
    expect(getTrackAfterEnd({ currentUrl: FIRST, loopMode: 'off', lullabies: LULLABIES })).toBeNull();
    expect(getTrackAfterEnd({ currentUrl: THIRD, loopMode: 'off', lullabies: LULLABIES })).toBeNull();
  });

  it('stops when the track that ended is no longer in the list', () => {
    expect(getTrackAfterEnd({ currentUrl: '/api/lullabies/deleted.mp3', loopMode: 'all', lullabies: LULLABIES })).toBeNull();
  });
});

describe('getSelectedLullaby', () => {
  it('is the first track until one has been played', () => {
    expect(getSelectedLullaby(LULLABIES, null)?.url).toBe(FIRST);
  });

  it('is the track last played, playing or not', () => {
    expect(getSelectedLullaby(LULLABIES, SECOND)?.url).toBe(SECOND);
  });

  it('falls back to the first track when the one last played has been deleted', () => {
    expect(getSelectedLullaby(LULLABIES, '/api/lullabies/deleted.mp3')?.url).toBe(FIRST);
  });

  it('is nothing when there are no lullabies', () => {
    expect(getSelectedLullaby([], null)).toBeUndefined();
    expect(getSelectedLullaby(null, null)).toBeUndefined();
  });
});

describe('the lullaby player', () => {
  beforeEach(() => {
    window.localStorage.clear();
    fakeAudioPlayback();
  });

  afterEach(cleanup);

  it('with Loop all, plays the next track when one finishes', () => {
    renderProvider('all');
    act(() => audio.playTrack(FIRST));
    endTrack();

    expect(audio.currentUrl).toBe(SECOND);
    expect(getAudioElement().src).toContain('second.mp3');
    expect(audio.isPlaying).toBe(true);
  });

  it('with Loop all, plays the first track when the last one finishes', () => {
    renderProvider('all');
    act(() => audio.playTrack(THIRD));
    endTrack();

    expect(audio.currentUrl).toBe(FIRST);
    expect(getAudioElement().src).toContain('first.mp3');
    expect(audio.isPlaying).toBe(true);
  });

  it('with Loop all, plays in the order the list was dragged into', () => {
    renderProvider('all');
    act(() => audio.reorderLullabies(['third.mp3', 'first.mp3', 'second.mp3']));
    act(() => audio.playTrack(THIRD));
    endTrack();

    expect(audio.currentUrl).toBe(FIRST);
  });

  it('with Loop 1, has the audio element repeat the track itself, so it never ends', () => {
    renderProvider('one');
    act(() => audio.playTrack(SECOND));

    expect(getAudioElement().loop).toBe(true);
  });

  it('with Loop off, stops when the track finishes and keeps it selected', () => {
    renderProvider('off');
    act(() => audio.playTrack(FIRST));

    expect(getAudioElement().loop).toBe(false);

    endTrack();

    expect(audio.isPlaying).toBe(false);
    expect(audio.currentUrl).toBe(FIRST);
    expect(audio.selectedLullaby?.url).toBe(FIRST);
  });

  it('turns the element loop off when switching away from Loop 1', () => {
    renderProvider('one');
    act(() => audio.cycleLoopMode());

    expect(audio.loopMode).toBe('all');
    expect(getAudioElement().loop).toBe(false);
  });

  it('cycles Loop 1, Loop all, Loop off, and remembers the choice', () => {
    renderProvider('one');

    act(() => audio.cycleLoopMode());
    expect(audio.loopMode).toBe('all');
    act(() => audio.cycleLoopMode());
    expect(audio.loopMode).toBe('off');
    act(() => audio.cycleLoopMode());
    expect(audio.loopMode).toBe('one');
    expect(window.localStorage.getItem('lullaby-loop-mode')).toBe('one');
  });

  it('skips Loop all when there is only one lullaby', () => {
    renderProvider('one', [ONLY_LULLABY]);

    act(() => audio.cycleLoopMode());
    expect(audio.loopMode).toBe('off');
  });

  it('selects the first track before anything has played, and the paused track after', () => {
    renderProvider('off');

    expect(audio.selectedLullaby?.url).toBe(FIRST);

    act(() => audio.playTrack(SECOND));
    act(() => audio.playTrack(SECOND));

    expect(audio.isPlaying).toBe(false);
    expect(audio.selectedLullaby?.url).toBe(SECOND);
  });
});

describe('the lullaby button in the navigation', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem(SECRET_HASH_KEY, 'hash');
    fakeAudioPlayback();
  });

  afterEach(cleanup);

  function renderButton() {
    render(
      <LullabyAudioProvider>
        <Probe />
        <LullabyAction />
      </LullabyAudioProvider>,
    );
  }

  it('plays the first lullaby when none has been played', () => {
    renderButton();
    fireEvent.click(screen.getByRole('button', { name: 'Play First' }));

    expect(audio.currentUrl).toBe(FIRST);
    expect(audio.isPlaying).toBe(true);
  });

  it('plays the selected lullaby again after it was paused, rather than the first', () => {
    renderButton();
    act(() => audio.playTrack(SECOND));
    fireEvent.click(screen.getByRole('button', { name: 'Pause Second' }));
    fireEvent.click(screen.getByRole('button', { name: 'Play Second' }));

    expect(audio.currentUrl).toBe(SECOND);
    expect(audio.isPlaying).toBe(true);
  });
});
