'use client';

import { LockIcon } from 'lucide-react';

import { setLullabyLocked, useLullabyLock } from '@/components/lullaby-lock';

/**
 * In the corner of the Lullabies page. It hides itself once pressed, since the slider that replaces the navigation is the way back.
 */
export function LullabyLockButton() {
  const isLocked = useLullabyLock();

  return isLocked ? null : (
    <button aria-label="Lock the screen" className="border-foreground/15 text-muted shrink-0 rounded-lg border p-2" onClick={() => setLullabyLocked(true)} type="button">
      <LockIcon className="size-4" />
    </button>
  );
}
