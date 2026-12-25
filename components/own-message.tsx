'use client';

import { PencilIcon, Trash2Icon } from 'lucide-react';
import { useState } from 'react';

import { deleteMessageAction, editMessageAction } from '@/app/actions/messages';
import { MessageCard } from '@/components/message-card';
import { useCurrentUser } from '@/hooks/use-current-user';
import { type Message } from '@/storage/messages';

const BUTTON_CLASS_NAME = 'border-foreground/15 rounded-xl border px-4 py-2 text-sm font-semibold disabled:opacity-40';

/**
 * A message this person sent, which they can edit or delete. Deleting asks first, since it cannot be undone.
 */
export function OwnMessage({ message, onChanged, secretHash }: { readonly message: Message; readonly onChanged: () => Promise<void>; readonly secretHash: string }) {
  const { user } = useCurrentUser();
  const userId = user?.id ?? null;
  const [mode, setMode] = useState<'deleting' | 'editing' | 'reading'>('reading');
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<null | string>(null);
  const [isPending, setIsPending] = useState(false);

  function changeMode(nextMode: typeof mode) {
    setDraft(message.body);
    setError(null);
    setMode(nextMode);
  }

  async function submit() {
    if (userId !== null) {
      setIsPending(true);
      setError(null);
      try {
        let submitError: null | string = null;
        if (mode === 'editing') {
          ({ error: submitError } = await editMessageAction(secretHash, userId, message.id, draft));
        } else {
          await deleteMessageAction(secretHash, userId, message.id);
        }

        if (submitError === null) {
          await onChanged();
          setMode('reading');
        } else {
          setError(submitError);
        }
      } catch {
        setError('Could not reach the server.');
      } finally {
        setIsPending(false);
      }
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {mode === 'editing' ? (
        <textarea
          aria-label="Edit message"
          autoFocus
          className="border-foreground/15 bg-foreground/2 min-h-28 rounded-2xl border px-5 py-4 dark:bg-black"
          disabled={isPending}
          onChange={(event) => setDraft(event.target.value)}
          value={draft}
        />
      ) : (
        <MessageCard isOwn message={message}>
          {mode === 'reading' && (
            <div className="text-muted -mr-3 flex shrink-0">
              <button aria-label="Edit message" className="p-3" onClick={() => changeMode('editing')} type="button">
                <PencilIcon className="size-4" />
              </button>
              <button aria-label="Delete message" className="p-3" onClick={() => changeMode('deleting')} type="button">
                <Trash2Icon className="size-4" />
              </button>
            </div>
          )}
        </MessageCard>
      )}
      {error !== null && <p className="text-accent text-sm">{error}</p>}
      {mode !== 'reading' && (
        <div className="flex items-center justify-end gap-2">
          {mode === 'deleting' && <p className="mr-auto text-sm">Delete this message?</p>}
          <button className={BUTTON_CLASS_NAME} disabled={isPending} onClick={() => changeMode('reading')} type="button">
            Cancel
          </button>
          {mode === 'editing' ? (
            <button className={BUTTON_CLASS_NAME} disabled={isPending || draft.trim() === ''} onClick={() => submit()} type="button">
              {isPending ? 'Saving…' : 'Save'}
            </button>
          ) : (
            <button className={`${BUTTON_CLASS_NAME} text-red-600 dark:text-red-400`} disabled={isPending} onClick={() => submit()} type="button">
              {isPending ? 'Deleting…' : 'Delete'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
