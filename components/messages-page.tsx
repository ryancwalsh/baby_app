'use client';

import { SendIcon } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { readMessagesAction, sendMessageAction } from '@/app/actions/messages';
import { MessageCard } from '@/components/message-card';
import { OwnMessage } from '@/components/own-message';
import { announceMessagesRead } from '@/components/unread-messages-banner';
import { useCurrentUser } from '@/hooks/use-current-user';
import { type Message } from '@/storage/messages';

/**
 * How often the list is fetched again while it is on screen, so a reply shows up without a reload.
 */
const REFRESH_MILLISECONDS = 30_000;

/**
 * Messages between the two parents, oldest first like a conversation, with a box to write to the other one held at the bottom of the screen above the tabs. Opening the page marks what was sent to this person as read.
 */
export function MessagesPage({ secretHash }: { readonly secretHash: string }) {
  const { user } = useCurrentUser();
  const userId = user?.id ?? null;
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<null | string>(null);
  const [isSending, setIsSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const hasScrolledRef = useRef(false);

  const reload = useCallback(async () => {
    if (userId !== null) {
      try {
        setMessages(await readMessagesAction(secretHash, userId));
        announceMessagesRead();
      } catch (caughtError) {
        setError(caughtError instanceof Error ? caughtError.message : 'Could not load the messages.');
      }
    }
  }, [secretHash, userId]);

  useEffect(() => {
    reload();
    const interval = setInterval(reload, REFRESH_MILLISECONDS);

    return () => clearInterval(interval);
  }, [reload]);

  /**
   * The newest message is at the bottom, so the page opens there, once, rather than jumping back down on every refresh.
   */
  useEffect(() => {
    if (messages !== null && !hasScrolledRef.current) {
      hasScrolledRef.current = true;
      endRef.current?.scrollIntoView({ block: 'end' });
    }
  }, [messages]);

  async function send() {
    if (userId !== null) {
      setIsSending(true);
      setError(null);
      try {
        const result = await sendMessageAction(secretHash, userId, draft);
        if (result.error === null) {
          setDraft('');
          await reload();
          endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
        } else {
          setError(result.error);
        }
      } catch {
        setError('Could not reach the server.');
      } finally {
        setIsSending(false);
      }
    }
  }

  return user?.role === 'parent' ? (
    <div className="flex flex-col gap-4">
      <p className="text-muted text-sm">Messages are deleted 48 hours after they are read.</p>
      {messages === null ? (
        <p className="text-muted text-sm">Loading the messages…</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {messages.map((message) => (
            <li key={message.id}>
              {message.senderUserId === user.id ? <OwnMessage message={message} onChanged={reload} secretHash={secretHash} /> : <MessageCard message={message} />}
            </li>
          ))}
          {messages.length === 0 && <p className="text-muted text-sm">No messages yet.</p>}
        </ol>
      )}
      {/* Held just above the tabs, whose height the bottom navigation publishes as a CSS variable. */}
      <form
        className="bg-background sticky bottom-(--bottom-navigation-height,0px) flex flex-col gap-2 py-3"
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        <textarea
          aria-label={`Message to ${user.name === 'Ryan' ? 'Katie' : 'Ryan'}`}
          className="border-foreground/15 bg-foreground/2 min-h-20 rounded-2xl border px-5 py-4 dark:bg-black"
          disabled={isSending}
          onChange={(event) => setDraft(event.target.value)}
          placeholder={`Write to ${user.name === 'Ryan' ? 'Katie' : 'Ryan'}…`}
          value={draft}
        />
        {error !== null && <p className="text-sm text-accent">{error}</p>}
        <button
          className="border-foreground/15 flex items-center justify-center gap-2 self-end rounded-2xl border px-5 py-3 font-semibold disabled:opacity-40"
          disabled={isSending || draft.trim() === ''}
          type="submit"
        >
          <SendIcon className="size-4" />
          {isSending ? 'Sending…' : 'Send'}
        </button>
      </form>
      <div className="scroll-mb-(--bottom-navigation-height,0px)" ref={endRef} />
    </div>
  ) : (
    <p className="text-muted text-sm">Messages are only between Ryan and Katie.</p>
  );
}
