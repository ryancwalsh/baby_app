'use client';

import { type ReactNode, useState } from 'react';

import { formatAgo, formatClockTime, formatDate } from '@/components/tracking-format';
import { useClockFormat } from '@/hooks/use-clock-format';
import { useDateFormat } from '@/hooks/use-date-format';
import { useNow } from '@/hooks/use-now';
import { type Message } from '@/storage/messages';

/**
 * Pinkish for Katie and bluish for Ryan, kept to a dim border so the page stays dark at night.
 */
const BORDER_CLASS_NAME_BY_SENDER: Record<string, string> = {
  Katie: 'border-pink-400/60',
  Ryan: 'border-sky-400/60',
};

/**
 * How long ago, which is what matters at a glance, and the full date and time once tapped.
 */
function MessageTime({ time: storedTime }: { readonly time: string }) {
  const { is24Hour } = useClockFormat();
  const { dateFormat } = useDateFormat();
  const now = useNow();
  const [isFull, setIsFull] = useState(false);
  const time = new Date(storedTime).getTime();
  const full = `${formatDate(time, dateFormat)} ${formatClockTime(time, is24Hour)}`;

  return (
    <button
      className="text-faint text-xs underline decoration-dotted underline-offset-2"
      onClick={(event) => {
        /**
         * Inside a card that opens the messages page, a tap here only changes the time.
         */
        event.stopPropagation();
        setIsFull((current) => !current);
      }}
      title={full}
      type="button"
    >
      {isFull || now === null ? full : formatAgo(now - time)}
    </button>
  );
}

/**
 * `isOwn` is for a message this person sent, which says when the other parent read it.
 */
export function MessageCard({
  children,
  isOwn = false,
  message,
  onClick,
}: {
  readonly children?: ReactNode;
  readonly isOwn?: boolean;
  readonly message: Message;
  readonly onClick?: () => void;
}) {
  return (
    <div
      className={`flex items-start gap-3 rounded-2xl border px-5 py-3 ${BORDER_CLASS_NAME_BY_SENDER[message.senderName] ?? 'border-foreground/15'} ${onClick === undefined ? '' : 'cursor-pointer'}`}
      onClick={onClick}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-faint text-xs">
          {message.senderName}, <MessageTime time={message.createdAt} />
        </p>
        <p className="break-words whitespace-pre-wrap">{message.body}</p>
        {isOwn && (
          <p className="text-faint text-xs">
            {message.readAt === null ? (
              'Not read yet'
            ) : (
              <>
                Read <MessageTime time={message.readAt} />
              </>
            )}
          </p>
        )}
      </div>
      {children}
    </div>
  );
}
