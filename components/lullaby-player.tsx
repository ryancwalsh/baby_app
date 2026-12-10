'use client';

import { CheckIcon, GripVerticalIcon, MusicIcon, PauseIcon, PencilIcon, PlayIcon, Repeat1Icon, RepeatIcon, RepeatOffIcon, Trash2Icon, XIcon } from 'lucide-react';
import { useState } from 'react';

import { type Lullaby, renameLullabyAction } from '@/app/actions/lullaby';
import { getSelectedLullaby, type LoopMode, useLullabyAudio } from '@/components/lullaby-audio-provider';
import { LullabyDeleteConfirmation } from '@/components/lullaby-delete-confirmation';
import { LullabyRecorder } from '@/components/lullaby-recorder';
import { LullabyScrubber } from '@/components/lullaby-scrubber';
import { useLullabyDrag } from '@/hooks/use-lullaby-drag';

const CARD_CLASS_NAME = 'border-foreground/15 bg-foreground/2 dark:bg-black rounded-2xl border px-5 py-4';

const ROW_CLASS_NAME = 'flex items-center gap-3 rounded-lg border px-4 py-3 text-left text-sm';

/**
 * An album on Tidal, offered under the playlist for when something other than a lullaby is wanted.
 */
const PSY_TRANCE_URL = 'https://tidal.com/album/23824360/u';

const LOOP_MODES: Record<LoopMode, { icon: typeof RepeatIcon; label: string }> = {
  all: { icon: RepeatIcon, label: 'Loop all' },
  off: { icon: RepeatOffIcon, label: 'Loop off' },
  one: { icon: Repeat1Icon, label: 'Loop 1' },
};

type LullabyPlayerProps = {
  readonly lullabies: Lullaby[];
  /**
   * Fetches the list again after a recording, a rename or a deletion changed
   * the folder.
   */
  readonly onChanged: () => Promise<void>;
  readonly secretHash: string;
};

/**
 * The pencil opens this, and it is the only place the trash can is offered, so a lullaby cannot be deleted by a stray tap on the list.
 */
function RenameForm({
  lullaby,
  onChanged,
  onDelete,
  onDone,
  secretHash,
}: Omit<LullabyPlayerProps, 'lullabies'> & { readonly lullaby: Lullaby; readonly onDelete: () => void; readonly onDone: () => void }) {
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

/**
 * The playing is `LullabyAudioProvider`'s, above the router; this is the list
 * that drives it and the state it reports back.
 */
export function LullabyPlayer({ lullabies, onChanged, secretHash }: LullabyPlayerProps) {
  const { currentUrl, cycleLoopMode, isPlaying, loopMode, nextLoopMode, playTrack } = useLullabyAudio();
  const [renamingFileName, setRenamingFileName] = useState<null | string>(null);
  const [deletingFileName, setDeletingFileName] = useState<null | string>(null);
  const { draggingFileName, getHandleProps, getRowStyle, listRef, orderError } = useLullabyDrag({ lullabies, onChanged, secretHash });
  const currentLullaby = lullabies.find((lullaby) => lullaby.url === currentUrl);
  const selectedLullaby = getSelectedLullaby(lullabies, currentUrl);

  const LoopIcon = LOOP_MODES[loopMode].icon;

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-muted flex items-center gap-2 text-lg font-semibold">
        <MusicIcon className="size-5 opacity-60" />
        Lullabies
      </h2>

      <LullabyRecorder onSaved={onChanged} secretHash={secretHash} />

      {lullabies.length === 0 ? (
        <p className={`${CARD_CLASS_NAME} text-sm opacity-70`}>No lullabies yet. Record one, or add mp3 files to the lullabies folder.</p>
      ) : (
        <div className={`${CARD_CLASS_NAME} flex flex-col gap-3`}>
          <div className="flex items-center justify-between gap-4">
            <span className="flex-1 text-sm opacity-70">{selectedLullaby?.name}</span>
            <button
              aria-label={`${LOOP_MODES[loopMode].label}. Switch to ${LOOP_MODES[nextLoopMode].label}.`}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${loopMode === 'off' ? 'border-foreground/15' : 'border-accent/60 font-semibold text-accent'}`}
              onClick={() => cycleLoopMode()}
              type="button"
            >
              <LoopIcon className="size-4" />
              {LOOP_MODES[loopMode].label}
            </button>
          </div>

          {currentLullaby !== undefined && <LullabyScrubber name={currentLullaby.name} />}

          {orderError !== null && <p className="text-sm text-accent">{orderError}</p>}

          <div className="flex flex-col gap-2" ref={listRef}>
            {lullabies.map((lullaby) => {
              /**
               * The amber border marks sound: a paused track goes back to a dim border so nothing glows in a dark room once the music has stopped. The selected track, which a press of play would start, keeps only a brighter border and a small amber icon.
               */
              const isSelected = lullaby.url === selectedLullaby?.url;
              const isSounding = lullaby.url === currentUrl && isPlaying;
              let rowClassName = 'border-foreground/15';

              if (isSounding) {
                rowClassName = 'border-accent/60 text-accent';
              } else if (isSelected) {
                rowClassName = 'border-foreground/40';
              }

              let row = (
                <div className="flex items-center gap-2">
                  {/* Only the handle starts a drag, so a scroll or a tap on the row still does what it always did. */}
                  <button
                    aria-label={`Drag to reorder ${lullaby.name}`}
                    className="-ml-2 shrink-0 cursor-grab touch-none p-2 opacity-50"
                    {...getHandleProps(lullaby.fileName)}
                    type="button"
                  >
                    <GripVerticalIcon className="size-4" />
                  </button>
                  <button aria-current={isSelected} className={`${ROW_CLASS_NAME} flex-1 ${rowClassName}`} onClick={() => playTrack(lullaby.url)} type="button">
                    {isSounding ? <PauseIcon className="size-4 shrink-0" /> : <PlayIcon className={`size-4 shrink-0 ${isSelected ? 'text-accent' : ''}`} />}
                    <span className="flex-1 break-all">{lullaby.name}</span>
                  </button>
                  {/* A playing track cannot be renamed or deleted: the audio element is still reading it, and would stop. */}
                  <button
                    aria-label={isSounding ? `Pause ${lullaby.name} to rename or delete it` : `Rename or delete ${lullaby.name}`}
                    className="border-foreground/15 shrink-0 rounded-lg border p-3 opacity-70 disabled:opacity-30"
                    disabled={isSounding}
                    onClick={() => {
                      setDeletingFileName(null);
                      setRenamingFileName(lullaby.fileName);
                    }}
                    type="button"
                  >
                    <PencilIcon className="size-4" />
                  </button>
                </div>
              );

              if (lullaby.fileName === renamingFileName) {
                row = (
                  <RenameForm
                    lullaby={lullaby}
                    onChanged={onChanged}
                    onDelete={() => {
                      setRenamingFileName(null);
                      setDeletingFileName(lullaby.fileName);
                    }}
                    onDone={() => setRenamingFileName(null)}
                    secretHash={secretHash}
                  />
                );
              } else if (lullaby.fileName === deletingFileName) {
                row = <LullabyDeleteConfirmation lullaby={lullaby} onChanged={onChanged} onDone={() => setDeletingFileName(null)} secretHash={secretHash} />;
              }

              return (
                <div
                  className={lullaby.fileName === draggingFileName ? 'bg-background rounded-lg' : ''}
                  data-drag-key={lullaby.fileName}
                  key={lullaby.url}
                  style={getRowStyle(lullaby.fileName)}
                >
                  {row}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <a className="text-accent self-start text-sm underline" href={PSY_TRANCE_URL} rel="noopener noreferrer" target="_blank">
        Psy Trance
      </a>
    </section>
  );
}
