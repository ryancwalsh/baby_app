'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import { countUnreadMessagesAction } from '@/app/actions/messages';
import { SECRET_HASH_KEY } from '@/components/login-guard';
import { useCurrentUser } from '@/hooks/use-current-user';
import { useLocalStorage } from '@/hooks/use-local-storage';

export const MESSAGES_HREF = '/messages';

const POLL_MILLISECONDS = 30_000;

/**
 * Dispatched by the messages page once it has marked them read, so the banner goes away without waiting for its next poll.
 */
const MESSAGES_READ_EVENT = 'baby-app-messages-read';

export function announceMessagesRead() {
  window.dispatchEvent(new Event(MESSAGES_READ_EVENT));
}

/**
 * Over every page while the other parent has written something this person has not opened yet. Checked every 30 seconds, whenever the page changes, and whenever the app comes back to the screen.
 */
export function UnreadMessagesBanner() {
  const pathname = usePathname();
  const { value: secretHash } = useLocalStorage(SECRET_HASH_KEY);
  const { user } = useCurrentUser();
  const userId = user?.id ?? null;
  const [unreadCount, setUnreadCount] = useState(0);

  const refresh = useCallback(async () => {
    if (secretHash !== null && secretHash !== undefined && userId !== null) {
      try {
        setUnreadCount(await countUnreadMessagesAction(secretHash, userId));
      } catch {
        /**
         * A count that cannot be fetched keeps the last one; the next poll tries again.
         */
      }
    }
  }, [secretHash, userId]);

  useEffect(() => {
    /**
     * The count is set after an await, once the server has answered, so this is fetching rather than a synchronous cascade.
     */
    refresh();
  }, [pathname, refresh]);

  useEffect(() => {
    const interval = setInterval(refresh, POLL_MILLISECONDS);
    function onVisibilityChange() {
      if (document.visibilityState === 'visible') {
        refresh();
      }
    }

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener(MESSAGES_READ_EVENT, refresh);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener(MESSAGES_READ_EVENT, refresh);
    };
  }, [refresh]);

  const isShown = unreadCount > 0 && pathname !== MESSAGES_HREF && secretHash !== null && secretHash !== undefined;

  /**
   * A drawer pulled down from the top over a dimmed page, which takes every tap until it is opened, so a message cannot be scrolled past. It sits under the full-screen modes (the clock, the stopwatch, and the webcam camera, all `z-50`), so a phone left as the camera in the nursery stays black.
   */
  return isShown ? (
    <div aria-labelledby="unread-messages-title" aria-modal="true" className="fixed inset-0 z-40 touch-none bg-black/70" role="dialog">
      <div className="animate-drawer-down border-accent/60 bg-background mx-auto w-full max-w-md rounded-b-3xl border-x border-b px-6 pt-[max(1.5rem,env(safe-area-inset-top))] pb-6 text-center shadow-2xl">
        <p className="text-accent text-xl font-semibold" id="unread-messages-title">
          {unreadCount} unread {unreadCount === 1 ? 'message' : 'messages'}
        </p>
        <Link autoFocus className="border-accent/60 text-accent mt-4 block rounded-2xl border px-5 py-4 text-lg font-semibold" href={MESSAGES_HREF}>
          Read {unreadCount === 1 ? 'it' : 'them'}
        </Link>
      </div>
    </div>
  ) : null;
}
