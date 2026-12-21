import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { setLullabyLocked, useLullabyLock } from '@/components/lullaby-lock';
import { UnlockSlider } from '@/components/unlock-slider';

const TRACK_WIDTH = 300;
const KNOB_WIDTH = 52;

function LockState() {
  return <p>{useLullabyLock() ? 'locked' : 'unlocked'}</p>;
}

function renderSlider() {
  render(
    <>
      <UnlockSlider />
      <LockState />
    </>,
  );
  const knob = screen.getByRole('button', { name: 'Unlock' });
  /**
   * jsdom lays nothing out, so the track and knob are given the sizes a phone would.
   */
  Object.defineProperty(knob.parentElement, 'clientWidth', { configurable: true, value: TRACK_WIDTH });
  Object.defineProperty(knob, 'offsetWidth', { configurable: true, value: KNOB_WIDTH });
  knob.setPointerCapture = () => undefined;

  return knob;
}

afterEach(() => {
  cleanup();
  act(() => {
    setLullabyLocked(false);
  });
});

describe('UnlockSlider', () => {
  it('unlocks when the knob is dragged to the far end', () => {
    act(() => {
      setLullabyLocked(true);
    });
    const knob = renderSlider();

    fireEvent.pointerDown(knob, { clientX: 0, pointerId: 1 });
    fireEvent.pointerMove(knob, { clientX: TRACK_WIDTH, pointerId: 1 });
    fireEvent.pointerUp(knob, { clientX: TRACK_WIDTH, pointerId: 1 });

    expect(screen.getByText('unlocked')).toBeTruthy();
  });

  it('stays locked when the knob is let go part of the way', () => {
    act(() => {
      setLullabyLocked(true);
    });
    const knob = renderSlider();

    fireEvent.pointerDown(knob, { clientX: 0, pointerId: 1 });
    fireEvent.pointerMove(knob, { clientX: TRACK_WIDTH / 3, pointerId: 1 });
    fireEvent.pointerUp(knob, { clientX: TRACK_WIDTH / 3, pointerId: 1 });
    fireEvent.click(knob, { detail: 1 });

    expect(screen.getByText('locked')).toBeTruthy();
  });
});
