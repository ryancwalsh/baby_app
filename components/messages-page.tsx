'use client';

import { SendIcon } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { readMessagesAction, sendMessageAction } from '@/app/actions/messages';
import { formatClockTime, formatDate } from '@/components/tracking-format';
import { announceMessagesRead } from '@/components/unread-messages-banner';
import { useClockFormat } from '@/hooks/use-clock-format';
import { useCurrentUser } from '@/hooks/use-current-user';
import { useDateFormat } from '@/hooks/use-date-format';
import { type Message } from '@/storage/messages';

/**
 * How often the list is fetched again while it is on screen, so a reply shows up without a reload.
 */
const REFRESH_MILLISECONDS = 30_000;

/**
 * Pinkish for Katie and bluish for Ryan, kept to a dim border so the page stays dark at night.
 */
const BORDER_CLASS_NAME_BY_SENDER: Record<string, string> = {
  Katie: 'border-pink-400/60',
  Ryan: 'border-sky-400/60',
};

function MessageCard({ message }: { readonly message: Message }) {
  const { is24Hour } = useClockFormat();
  const { dateFormat } = useDateFormat();
  const time = new Date(message.createdAt).getTime();

  return (
    <li className={`flex flex-col gap-1 rounded-2xl border px-5 py-3 ${BORDER_CLASS_NAME_BY_SENDER[message.senderName] ?? 'border-foreground/15'}`}>
      <p className="text-faint text-xs">
        {message.senderName}, {formatDate(time, dateFormat)} {formatClockTime(time, is24Hour)}
      </p>
      <p className="break-words whitespace-pre-wrap">{message.body}</p>
    </li>
  );
}

/**
 * Messages between the two parents: a box to write to the other one, and every message so far, newest first. Opening the page marks what was sent to this person as read.
 */
export function MessagesPage({ secretHash }: { readonly secretHash: string }) {
  const { user } = useCurrentUser();
  const userId = user?.id ?? null;
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<null | string>(null);
  const [isSending, setIsSending] = useState(false);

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

  async function send() {
    if (userId !== null) {
      setIsSending(true);
      setError(null);
      try {
        const result = await sendMessageAction(secretHash, userId, draft);
        if (result.error === null) {
          setDraft('');
          await reload();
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
      <form
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        <textarea
          aria-label={`Message to ${user.name === 'Ryan' ? 'Katie' : 'Ryan'}`}
          className="border-foreground/15 bg-foreground/2 min-h-24 rounded-2xl border px-5 py-4 dark:bg-black"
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
      {messages === null ? (
        <p className="text-muted text-sm">Loading the messages…</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {messages.map((message) => (
            <MessageCard key={message.id} message={message} />
          ))}
          {messages.length === 0 && <p className="text-muted text-sm">No messages yet.</p>}
        </ol>
      )}
    </div>
  ) : (
    <p className="text-muted text-sm">Messages are only between Ryan and Katie.</p>
  );
}
