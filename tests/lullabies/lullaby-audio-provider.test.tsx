import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getSelectedLullaby, getTrackAfterEnd, type LoopMode, LullabyAudioProvider } from '@/components/lullaby-audio-provider';
import { failSource, fakeAudioPlayback, finishTrack, stopWithoutTelling } from '@/tests/lullabies/fake-audio';
import { FIRST, LULLABIES, ONLY_LULLABY, Probe, probe, SECOND, THIRD } from '@/tests/lullabies/lullaby-fixtures';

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

function endTrack() {
  act(() => {
    finishTrack(getAudioElement());
  });
}

describe('getTrackAfterEnd', () => {
  it('plays the next track with Loop all, and wraps from the last to the first', () => {
    expect(getTrackAfterEnd({ currentUrl: FIRST, loopMode: 'all', lullabies: LULLABIES })).toBe(SECOND);
    expect(getTrackAfterEnd({ currentUrl: THIRD, loopMode: 'all', lullabies: LULLABIES })).toBe(FIRST);
  });

  it('plays the next track with Loop off, but stops after the last', () => {
    expect(getTrackAfterEnd({ currentUrl: FIRST, loopMode: 'off', lullabies: LULLABIES })).toBe(SECOND);
    expect(getTrackAfterEnd({ currentUrl: SECOND, loopMode: 'off', lullabies: LULLABIES })).toBe(THIRD);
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
    act(() => probe.audio.playTrack(FIRST));
    endTrack();

    expect(probe.audio.currentUrl).toBe(SECOND);
    expect(getAudioElement().src).toContain('second.mp3');
    expect(probe.audio.isPlaying).toBe(true);
  });

  it('with Loop all, plays the first track when the last one finishes', () => {
    renderProvider('all');
    act(() => probe.audio.playTrack(THIRD));
    endTrack();

    expect(probe.audio.currentUrl).toBe(FIRST);
    expect(getAudioElement().src).toContain('first.mp3');
    expect(probe.audio.isPlaying).toBe(true);
  });

  it('with Loop all, plays in the order the list was dragged into', () => {
    renderProvider('all');
    act(() => probe.audio.reorderLullabies(['third.mp3', 'first.mp3', 'second.mp3']));
    act(() => probe.audio.playTrack(THIRD));
    endTrack();

    expect(probe.audio.currentUrl).toBe(FIRST);
  });

  it('with Loop 1, has the audio element repeat the track itself, so it never ends', () => {
    renderProvider('one');
    act(() => probe.audio.playTrack(SECOND));

    expect(getAudioElement().loop).toBe(true);
  });

  it('with Loop off, plays the next track when one finishes', () => {
    renderProvider('off');
    act(() => probe.audio.playTrack(FIRST));

    expect(getAudioElement().loop).toBe(false);

    endTrack();

    expect(probe.audio.currentUrl).toBe(SECOND);
    expect(probe.audio.isPlaying).toBe(true);
  });

  it('with Loop off, stops when the last track finishes and keeps it selected', () => {
    renderProvider('off');
    act(() => probe.audio.playTrack(THIRD));
    endTrack();

    expect(probe.audio.isPlaying).toBe(false);
    expect(probe.audio.currentUrl).toBe(THIRD);
    expect(probe.audio.selectedLullaby?.url).toBe(THIRD);
  });

  it('plays a track that stopped without saying so, rather than pausing it again', () => {
    renderProvider('off');
    act(() => probe.audio.playTrack(SECOND));
    stopWithoutTelling(getAudioElement());

    expect(probe.audio.isPlaying).toBe(true);

    act(() => probe.audio.playTrack(SECOND));

    expect(getAudioElement().paused).toBe(false);
    expect(HTMLMediaElement.prototype.pause).not.toHaveBeenCalled();
  });

  it('loads a track afresh when its source failed, instead of leaving it silent', () => {
    renderProvider('off');
    act(() => probe.audio.playTrack(SECOND));
    act(() => probe.audio.playTrack(SECOND));

    const element = getAudioElement();
    const setSource = vi.spyOn(HTMLMediaElement.prototype, 'src', 'set');

    failSource(element);
    act(() => probe.audio.playTrack(SECOND));

    expect(setSource).toHaveBeenCalledWith(SECOND);
    expect(element.paused).toBe(false);
  });

  it('loads a track afresh when resuming it is refused for anything but a missing tap', async () => {
    renderProvider('off');
    act(() => probe.audio.playTrack(SECOND));
    act(() => probe.audio.playTrack(SECOND));

    const setSource = vi.spyOn(HTMLMediaElement.prototype, 'src', 'set');

    vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValueOnce(new DOMException('The source is gone.', 'NotSupportedError'));
    await act(async () => probe.audio.playTrack(SECOND));

    expect(setSource).toHaveBeenCalledWith(SECOND);
  });

  it('does not reload a track whose resume lost to a pause', async () => {
    renderProvider('off');
    act(() => probe.audio.playTrack(SECOND));
    act(() => probe.audio.playTrack(SECOND));

    const setSource = vi.spyOn(HTMLMediaElement.prototype, 'src', 'set');

    vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValueOnce(new DOMException('Interrupted by pause.', 'AbortError'));
    await act(async () => probe.audio.playTrack(SECOND));

    expect(setSource).not.toHaveBeenCalled();
  });

  it('turns the element loop off when switching away from Loop 1', () => {
    renderProvider('one');
    act(() => probe.audio.cycleLoopMode());

    expect(probe.audio.loopMode).toBe('all');
    expect(getAudioElement().loop).toBe(false);
  });

  it('cycles Loop 1, Loop all, Loop off, and remembers the choice', () => {
    renderProvider('one');

    act(() => probe.audio.cycleLoopMode());
    expect(probe.audio.loopMode).toBe('all');
    act(() => probe.audio.cycleLoopMode());
    expect(probe.audio.loopMode).toBe('off');
    act(() => probe.audio.cycleLoopMode());
    expect(probe.audio.loopMode).toBe('one');
    expect(window.localStorage.getItem('lullaby-loop-mode')).toBe('one');
  });

  it('skips Loop all when there is only one lullaby', () => {
    renderProvider('one', [ONLY_LULLABY]);

    act(() => probe.audio.cycleLoopMode());
    expect(probe.audio.loopMode).toBe('off');
  });

  it('selects the first track before anything has played, and the paused track after', () => {
    renderProvider('off');

    expect(probe.audio.selectedLullaby?.url).toBe(FIRST);

    act(() => probe.audio.playTrack(SECOND));
    act(() => probe.audio.playTrack(SECOND));

    expect(probe.audio.isPlaying).toBe(false);
    expect(probe.audio.selectedLullaby?.url).toBe(SECOND);
  });
});
