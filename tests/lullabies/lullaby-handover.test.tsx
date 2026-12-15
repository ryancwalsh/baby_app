import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type LoopMode, LullabyAudioProvider } from '@/components/lullaby-audio-provider';
import { fakeAudioPlayback, finishTrack } from '@/tests/lullabies/fake-audio';
import { FIRST, LULLABIES, Probe, probe, SECOND, THIRD } from '@/tests/lullabies/lullaby-fixtures';

vi.mock('@/app/actions/lullaby', () => ({
  getLullabiesAction: vi.fn(async () => []),
}));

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

/**
 * What a browser reports as a track nears its end: a `timeupdate` with this many seconds left.
 */
function reachSecondsLeft(secondsLeft: number) {
  const element = getAudioElement();
  const durationSeconds = 100;

  Object.defineProperty(element, 'duration', { configurable: true, value: durationSeconds });
  Object.defineProperty(element, 'currentTime', { configurable: true, value: durationSeconds - secondsLeft, writable: true });
  act(() => {
    element.dispatchEvent(new Event('timeupdate'));
  });
}

function endTrack() {
  act(() => {
    finishTrack(getAudioElement());
  });
}

/**
 * A track hands over to the next while it is still playing, from a copy fetched into memory, because on a Pixel 6 with the screen off a track left to end went silent.
 */
describe('handing over to the next lullaby', () => {
  beforeEach(() => {
    window.localStorage.clear();
    fakeAudioPlayback();
  });

  afterEach(cleanup);

  it('with Loop all, starts the next track a moment before this one ends, while it is still playing', () => {
    renderProvider('all');
    act(() => probe.audio.playTrack(FIRST));
    reachSecondsLeft(5);

    expect(probe.audio.currentUrl).toBe(FIRST);

    reachSecondsLeft(0.3);

    expect(probe.audio.currentUrl).toBe(SECOND);
    expect(probe.audio.isPlaying).toBe(true);
  });

  it('hands over early to the track that follows in the dragged order', () => {
    renderProvider('all');
    act(() => probe.audio.playTrack(FIRST));
    act(() => probe.audio.reorderLullabies(['first.mp3', 'third.mp3', 'second.mp3']));
    reachSecondsLeft(0.3);

    expect(probe.audio.currentUrl).toBe(THIRD);
  });

  it('does not hand over early with Loop 1, or after the last track with Loop off', () => {
    renderProvider('one');
    act(() => probe.audio.playTrack(FIRST));
    reachSecondsLeft(0.3);

    expect(probe.audio.currentUrl).toBe(FIRST);

    cleanup();
    renderProvider('off');
    act(() => probe.audio.playTrack(THIRD));
    reachSecondsLeft(0.3);

    expect(probe.audio.currentUrl).toBe(THIRD);
  });

  it('plays the next track from the copy fetched while this one played, with no network at the handover', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(new Blob(['mp3'])));
    URL.createObjectURL = vi.fn(() => 'blob:second');
    URL.revokeObjectURL = vi.fn();
    renderProvider('all');
    await act(async () => probe.audio.playTrack(FIRST));

    expect(fetchSpy).toHaveBeenCalledWith(SECOND);

    endTrack();

    expect(probe.audio.currentUrl).toBe(SECOND);
    expect(getAudioElement().src).toBe('blob:second');
  });
});
