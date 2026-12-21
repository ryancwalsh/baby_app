'use client';

import { CheckIcon, Trash2Icon, XIcon } from 'lucide-react';
import { useState } from 'react';

import { type Lullaby, renameLullabyAction } from '@/app/actions/lullaby';

export const ROW_CLASS_NAME = 'flex items-center gap-3 rounded-lg border px-4 py-3 text-left text-sm';

/**
 * The pencil opens this, and it is the only place the trash can is offered, so a lullaby cannot be deleted by a stray tap on the list.
 */
export function RenameForm({
  lullaby,
  onChanged,
  onDelete,
  onDone,
  secretHash,
}: {
  readonly lullaby: Lullaby;
  readonly onChanged: () => Promise<void>;
  readonly onDelete: () => void;
  readonly onDone: () => void;
  readonly secretHash: string;
}) {
  const [draft, setDraft] = useState(lullaby.name);
  const [error, setError] = useState<null | string>(null);
  const [isSaving, setIsSaving] = useState(false);

  async function save() {
    if (draft.trim() === lullaby.name) {
      onDone();

      return;
    }

    setIsSaving(true);
    try {
      const result = await renameLullabyAction(secretHash, lullaby.fileName, draft);

      if (result.error === null) {
        await onChanged();
        onDone();
      } else {
        setError(result.error);
      }
    } catch (caughtError) {
      setError(caughtError instanceof Error ? caughtError.message : 'Could not rename the lullaby.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form
      className="flex flex-col gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div className={`${ROW_CLASS_NAME} border-foreground/15`}>
        <input
          aria-label={`New name for ${lullaby.name}`}
          autoFocus
          className="min-w-0 flex-1 bg-transparent outline-none"
          disabled={isSaving}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              onDone();
            }
          }}
          value={draft}
        />
        <button aria-label="Save the name" className="shrink-0 opacity-70" disabled={isSaving} type="submit">
          <CheckIcon className="size-4" />
        </button>
        <button aria-label="Cancel renaming" className="shrink-0 opacity-70" disabled={isSaving} onClick={() => onDone()} type="button">
          <XIcon className="size-4" />
        </button>
        <button aria-label={`Delete ${lullaby.name}`} className="shrink-0 opacity-70" disabled={isSaving} onClick={() => onDelete()} type="button">
          <Trash2Icon className="size-4" />
        </button>
      </div>
      {error !== null && <p className="text-sm text-accent">{error}</p>}
    </form>
  );
}
