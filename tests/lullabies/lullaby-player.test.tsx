import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type Lullaby } from '@/app/actions/lullaby';
import { LullabyAudioProvider } from '@/components/lullaby-audio-provider';
import { LullabyPlayer } from '@/components/lullaby-player';
import { fakeAudioPlayback } from '@/tests/lullabies/fake-audio';

vi.mock('@/app/actions/lullaby', () => ({
  deleteLullabyAction: vi.fn(async () => ({ error: null })),
  renameLullabyAction: vi.fn(async () => ({ error: null })),
  saveLullabyOrderAction: vi.fn(async () => ({ error: null })),
}));

vi.mock('@/components/lullaby-recorder', () => ({ LullabyRecorder: () => null }));

const LULLABIES: Lullaby[] = [
  { fileName: 'first.mp3', name: 'First', url: '/api/lullabies/first.mp3' },
  { fileName: 'second.mp3', name: 'Second', url: '/api/lullabies/second.mp3' },
];

function renderPlayer() {
  render(
    <LullabyAudioProvider>
      <LullabyPlayer lullabies={LULLABIES} onChanged={async () => {}} secretHash="hash" />
    </LullabyAudioProvider>,
  );
}

describe('the lullabies list', () => {
  beforeEach(() => {
    window.localStorage.clear();
    fakeAudioPlayback();
  });

  afterEach(cleanup);

  it('offers no trash can until the pencil is tapped, and then only for that lullaby', () => {
    renderPlayer();

    expect(screen.queryByRole('button', { name: /^Delete/u })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Rename or delete Second' }));

    expect(screen.getByRole('button', { name: 'Delete Second' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Delete First' })).toBeNull();
  });

  it('asks for confirmation when the trash can is tapped', () => {
    renderPlayer();
    fireEvent.click(screen.getByRole('button', { name: 'Rename or delete Second' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete Second' }));

    expect(screen.getByText('Delete Second forever?')).toBeTruthy();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('marks the first lullaby as selected before anything has played', () => {
    renderPlayer();

    expect(screen.getByRole('button', { current: true }).textContent).toBe('First');
  });

  it('keeps a paused lullaby selected', () => {
    renderPlayer();
    fireEvent.click(screen.getByRole('button', { name: 'Second' }));
    fireEvent.click(screen.getByRole('button', { name: 'Second' }));

    expect(screen.getByRole('button', { current: true }).textContent).toBe('Second');
  });

  it('crosses out the loop icon when looping is off', () => {
    window.localStorage.setItem('lullaby-loop-mode', 'off');
    renderPlayer();

    const loopButton = screen.getByRole('button', { name: /^Loop off\./u });

    expect(loopButton.querySelector('svg.lucide-repeat-off')).not.toBeNull();
  });
});
