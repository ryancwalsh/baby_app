import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LullabyScrubber } from '@/components/lullaby-scrubber';

const audio = vi.hoisted(() => ({ seek: vi.fn() }));

vi.mock('@/components/lullaby-audio-provider', () => ({
  useLullabyAudio: () => ({ position: { durationSeconds: 102, elapsedSeconds: 46 }, seek: audio.seek }),
}));

describe('the lullaby scrubber', () => {
  afterEach(cleanup);

  it('shows what is left of the track as a negative beside its length', () => {
    render(<LullabyScrubber name="First" />);

    expect(screen.getByText('(-0:56) 1:42')).toBeTruthy();
  });

  it('jumps to the point tapped, even on the times under the bar', () => {
    render(<LullabyScrubber name="First" />);
    const slider = screen.getByRole('slider');
    slider.setPointerCapture = vi.fn();
    slider.getBoundingClientRect = () => ({ bottom: 40, height: 40, left: 0, right: 200, toJSON: () => ({}), top: 0, width: 200, x: 0, y: 0 });

    fireEvent.pointerDown(screen.getByText('(-0:56) 1:42'), { clientX: 50, pointerId: 1 });

    expect(audio.seek).toHaveBeenCalledWith(25.5);
  });
});
