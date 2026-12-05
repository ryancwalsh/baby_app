import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LullabyAction } from '@/components/bottom-nav-actions';
import { SECRET_HASH_KEY } from '@/components/login-guard';
import { LullabyAudioProvider } from '@/components/lullaby-audio-provider';
import { fakeAudioPlayback } from '@/tests/lullabies/fake-audio';
import { FIRST, Probe, probe, SECOND } from '@/tests/lullabies/lullaby-fixtures';

vi.mock('@/app/actions/lullaby', () => ({
  getLullabiesAction: vi.fn(async () => []),
}));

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

    expect(probe.audio.currentUrl).toBe(FIRST);
    expect(probe.audio.isPlaying).toBe(true);
  });

  it('plays the selected lullaby again after it was paused, rather than the first', () => {
    renderButton();
    act(() => probe.audio.playTrack(SECOND));
    fireEvent.click(screen.getByRole('button', { name: 'Pause Second' }));
    fireEvent.click(screen.getByRole('button', { name: 'Play Second' }));

    expect(probe.audio.currentUrl).toBe(SECOND);
    expect(probe.audio.isPlaying).toBe(true);
  });
});
