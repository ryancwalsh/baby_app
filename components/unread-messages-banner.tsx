'use client';

import { CheckIcon } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import { listUnreadMessagesAction, markMessageReadAction } from '@/app/actions/messages';
import { SECRET_HASH_KEY } from '@/components/login-guard';
import { MessageCard } from '@/components/message-card';
import { useCurrentUser } from '@/hooks/use-current-user';
import { useLocalStorage } from '@/hooks/use-local-storage';
import { type Message } from '@/storage/messages';

export const MESSAGES_HREF = '/messages';

const POLL_MILLISECONDS = 30_000;

/**
 * How long a message marked read takes to slide away, matching `duration-300` below.
 */
const DISMISS_MILLISECONDS = 300;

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
  const router = useRouter();
  const { value: secretHash } = useLocalStorage(SECRET_HASH_KEY);
  const { user } = useCurrentUser();
  const userId = user?.id ?? null;
  const [unreadMessages, setUnreadMessages] = useState<Message[]>([]);
  /**
   * Marked read on this phone: sliding away, and then gone, even if a poll answers before the server has recorded it.
   */
  const [dismissingIds, setDismissingIds] = useState<number[]>([]);
  const [dismissedIds, setDismissedIds] = useState<number[]>([]);

  const refresh = useCallback(async () => {
    if (secretHash !== null && secretHash !== undefined && userId !== null) {
      try {
        const messages = await listUnreadMessagesAction(secretHash, userId);
        setUnreadMessages(messages);
        /**
         * Once the server agrees a message is read, forget it was dismissed here, because editing it makes the same message unread again.
         */
        const keepUnread = (ids: number[]) => ids.filter((id) => messages.some((message) => message.id === id));
        setDismissingIds(keepUnread);
        setDismissedIds(keepUnread);
      } catch {
        /**
         * A list that cannot be fetched keeps the last one; the next poll tries again.
         */
      }
    }
  }, [secretHash, userId]);

  useEffect(() => {
    /**
     * The list is set after an await, once the server has answered, so this is fetching rather than a synchronous cascade.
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

  async function dismiss(messageId: number) {
    if (secretHash !== null && secretHash !== undefined && userId !== null) {
      setDismissingIds((current) => [...current, messageId]);
      const slideAway = new Promise<void>((resolve) => {
        setTimeout(() => {
          setDismissedIds((current) => [...current, messageId]);
          resolve();
        }, DISMISS_MILLISECONDS);
      });
      try {
        await markMessageReadAction(secretHash, userId, messageId);
        await slideAway;
        await refresh();
      } catch {
        /**
         * Not recorded, so it comes back rather than being lost.
         */
        await slideAway;
        setDismissingIds((current) => current.filter((id) => id !== messageId));
        setDismissedIds((current) => current.filter((id) => id !== messageId));
      }
    }
  }

  const shownMessages = unreadMessages.filter((message) => !dismissedIds.includes(message.id));
  const isShown = shownMessages.length > 0 && pathname !== MESSAGES_HREF && secretHash !== null && secretHash !== undefined;

  /**
   * A drawer pulled down from the top over a dimmed page, which takes every tap until each message is read, so one cannot be scrolled past. Tapping a message opens the messages page, and its check marks only that one read. It sits under the full-screen modes (the clock, the stopwatch, and the webcam camera, all `z-50`), so a phone left as the camera in the nursery stays black.
   */
  return isShown ? (
    <div aria-labelledby="unread-messages-title" aria-modal="true" className="fixed inset-0 z-40 touch-none bg-black/70" role="dialog">
      <div className="animate-drawer-down border-accent/60 bg-background mx-auto flex max-h-[85dvh] w-full max-w-md flex-col rounded-b-3xl border-x border-b px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-4 shadow-2xl">
        <p className="text-accent mb-3 px-2 text-lg font-semibold" id="unread-messages-title">
          {shownMessages.length} unread {shownMessages.length === 1 ? 'message' : 'messages'}
        </p>
        <ol className="touch-pan-y overflow-y-auto overscroll-contain">
          {shownMessages.map((message) => {
            const isDismissing = dismissingIds.includes(message.id);

            return (
              <li className={`grid transition-all duration-300 ease-in ${isDismissing ? 'translate-x-full grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr]'}`} key={message.id}>
                <div className="overflow-hidden">
                  <div className="pb-3">
                    <MessageCard message={message} onClick={() => router.push(MESSAGES_HREF)}>
                      <button
                        aria-label="Mark as read"
                        className="border-accent/60 text-accent shrink-0 self-center rounded-full border p-3"
                        disabled={isDismissing}
                        onClick={(event) => {
                          event.stopPropagation();
                          dismiss(message.id);
                        }}
                        type="button"
                      >
                        <CheckIcon className="size-5" />
                      </button>
                    </MessageCard>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  ) : null;
}
