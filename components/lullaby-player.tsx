'use client';

import { GripVerticalIcon, MusicIcon, PauseIcon, PencilIcon, PlayIcon } from 'lucide-react';
import { useState } from 'react';

import { type Lullaby } from '@/app/actions/lullaby';
import { getSelectedLullaby, useLullabyAudio } from '@/components/lullaby-audio-provider';
import { LullabyDeleteConfirmation } from '@/components/lullaby-delete-confirmation';
import { useLullabyLock } from '@/components/lullaby-lock';
import { LullabyLockButton } from '@/components/lullaby-lock-button';
import { LullabyLoopButton } from '@/components/lullaby-loop-button';
import { LullabyNext } from '@/components/lullaby-next';
import { LullabyRecorder } from '@/components/lullaby-recorder';
import { RenameForm, ROW_CLASS_NAME } from '@/components/lullaby-rename-form';
import { LullabyScrubber } from '@/components/lullaby-scrubber';
import { LullabySkipButtons } from '@/components/lullaby-skip-buttons';
import { useLullabyDrag } from '@/hooks/use-lullaby-drag';

const CARD_CLASS_NAME = 'border-foreground/15 bg-foreground/2 dark:bg-black rounded-2xl border px-5 py-4';

/**
 * An album on Tidal, offered under the playlist for when something other than a lullaby is wanted.
 */
const PSY_TRANCE_URL = 'https://tidal.com/album/23824360/u';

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
 * The playing is `LullabyAudioProvider`'s, above the router; this is the list
 * that drives it and the state it reports back.
 */
export function LullabyPlayer({ lullabies, onChanged, secretHash }: LullabyPlayerProps) {
  const { currentUrl, isPlaying, playTrack } = useLullabyAudio();
  const isLocked = useLullabyLock();
  const [renamingFileName, setRenamingFileName] = useState<null | string>(null);
  const [deletingFileName, setDeletingFileName] = useState<null | string>(null);
  const { draggingFileName, getHandleProps, getRowStyle, listRef, orderError } = useLullabyDrag({ lullabies, onChanged, secretHash });
  const currentLullaby = lullabies.find((lullaby) => lullaby.url === currentUrl);
  const selectedLullaby = getSelectedLullaby(lullabies, currentUrl);

  return (
    <section className="flex flex-col gap-3">
      {/* Stays at the top while only the playlist scrolls underneath, painted with the page background so the list does not show through. */}
      <div className="bg-background sticky top-0 z-10 -mx-6 flex flex-col gap-3 px-6 py-2">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-muted flex items-center gap-2 text-lg font-semibold">
            <MusicIcon className="size-5 opacity-60" />
            Lullabies
          </h2>
          <LullabyLockButton />
        </div>

        {lullabies.length > 0 && (
          <div className={`${CARD_CLASS_NAME} flex flex-col gap-3`}>
            <div className="flex items-center justify-between gap-4">
              <span className="flex-1 text-sm opacity-70">{selectedLullaby?.name}</span>
              <div className="flex items-center gap-2">
                <LullabySkipButtons lullabies={lullabies} />
                <LullabyLoopButton />
              </div>
            </div>

            {currentLullaby !== undefined && <LullabyScrubber name={currentLullaby.name} />}

            {orderError !== null && <p className="text-sm text-accent">{orderError}</p>}
          </div>
        )}
      </div>

      {isLocked && lullabies.length > 0 && <LullabyNext className={CARD_CLASS_NAME} lullabies={lullabies} />}

      {isLocked ? null : lullabies.length === 0 ? (
        <p className={`${CARD_CLASS_NAME} text-sm opacity-70`}>No lullabies yet. Record one, or add mp3 files to the lullabies folder.</p>
      ) : (
        <div className={`${CARD_CLASS_NAME} flex flex-col gap-3`}>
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

      {!isLocked && (
        <>
          <a className="text-accent self-start text-sm underline" href={PSY_TRANCE_URL} rel="noopener noreferrer" target="_blank">
            Psy Trance
          </a>

          <LullabyRecorder onSaved={onChanged} secretHash={secretHash} />
        </>
      )}
    </section>
  );
}
