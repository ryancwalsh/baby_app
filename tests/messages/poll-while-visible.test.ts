import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { pollWhileVisible } from '@/components/poll-while-visible';

const INTERVAL_MILLISECONDS = 30_000;

function setVisibility(visibility: DocumentVisibilityState) {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(visibility);
  document.dispatchEvent(new Event('visibilitychange'));
}

describe('pollWhileVisible', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('pauses while hidden, polls at once on return, and stops when told', () => {
    setVisibility('visible');
    const poll = vi.fn();
    const stop = pollWhileVisible(poll, INTERVAL_MILLISECONDS);
    expect(poll).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(INTERVAL_MILLISECONDS);
    expect(poll).toHaveBeenCalledTimes(2);

    setVisibility('hidden');
    vi.advanceTimersByTime(10 * INTERVAL_MILLISECONDS);
    expect(poll).toHaveBeenCalledTimes(2);

    setVisibility('visible');
    expect(poll).toHaveBeenCalledTimes(3);

    stop();
    vi.advanceTimersByTime(10 * INTERVAL_MILLISECONDS);
    setVisibility('visible');
    expect(poll).toHaveBeenCalledTimes(3);
  });
});
