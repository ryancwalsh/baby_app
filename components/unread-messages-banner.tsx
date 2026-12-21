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
 * At the top of every page while the other parent has written something this person has not opened yet. Checked every 30 seconds, whenever the page changes, and whenever the app comes back to the screen.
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

  return isShown ? (
    <Link className="border-accent/60 text-accent mx-6 mt-3 block rounded-2xl border px-5 py-3 text-center text-lg font-semibold underline" href={MESSAGES_HREF}>
      {unreadCount} unread {unreadCount === 1 ? 'message' : 'messages'}
    </Link>
  ) : null;
}
