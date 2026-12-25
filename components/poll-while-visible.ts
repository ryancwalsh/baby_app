/**
 * Runs `poll` now, then on an interval, but only while the page is on screen, and at once when it comes back on screen. Returns the function that stops it, for an effect to return.
 */
export function pollWhileVisible(poll: () => void, intervalMilliseconds: number): () => void {
  function pollIfVisible() {
    if (document.visibilityState === 'visible') {
      poll();
    }
  }

  pollIfVisible();
  const interval = window.setInterval(pollIfVisible, intervalMilliseconds);
  document.addEventListener('visibilitychange', pollIfVisible);

  return () => {
    window.clearInterval(interval);
    document.removeEventListener('visibilitychange', pollIfVisible);
  };
}
