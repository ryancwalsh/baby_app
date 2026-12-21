'use client';

import { useSyncExternalStore } from 'react';

/**
 * Whether the Lullabies page is locked: the playlist shrinks to the name of the next track and the navigation gives way to a slider, so a phone left playing in the crib room cannot be changed by a stray touch. Shared by the page and the navigation, which hides itself while locked.
 *
 * A module variable rather than local storage, so a reload always comes back unlocked instead of stranding someone behind a slider they did not set.
 */
let isLocked = false;

const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
  listeners.add(onChange);

  return () => {
    listeners.delete(onChange);
  };
}

export function setLullabyLocked(next: boolean) {
  isLocked = next;

  for (const onChange of listeners) {
    onChange();
  }
}

export function useLullabyLock() {
  return useSyncExternalStore(
    subscribe,
    () => isLocked,
    () => false,
  );
}
