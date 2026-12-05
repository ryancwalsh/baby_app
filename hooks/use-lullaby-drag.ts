'use client';

import { type CSSProperties, type PointerEvent, useRef, useState } from 'react';

import { type Lullaby, saveLullabyOrderAction } from '@/app/actions/lullaby';
import { getDragLayout, type MeasuredRow } from '@/components/drag-layout';
import { useLullabyAudio } from '@/components/lullaby-audio-provider';

/**
 * How long the rows that make way for the dragged one take to slide.
 */
const SLIDE_MILLISECONDS = 150;

type Drag = {
  readonly fileName: string;
  readonly offsetY: number;
  readonly rows: MeasuredRow[];
  readonly startY: number;
};

/**
 * Reordering the lullabies by dragging the handle on the left of each one. The dragged row follows the finger and the others slide out of its way; the new order is handed to the player as soon as the finger lifts, so that it plays in the order shown, and saved for every phone.
 *
 * The list is not reordered while the finger is down, only moved about with transforms (see `getDragLayout`). Reordering it mid-drag moved the very button holding the pointer capture, which lost the capture and stranded the drag.
 *
 * Each row of the list must carry `data-file-name`, whether it is showing its buttons, its rename form, or its delete confirmation.
 */
export function useLullabyDrag({ lullabies, onChanged, secretHash }: { readonly lullabies: Lullaby[]; readonly onChanged: () => Promise<void>; readonly secretHash: string }) {
  const { reorderLullabies } = useLullabyAudio();
  const [drag, setDrag] = useState<Drag | null>(null);
  const [orderError, setOrderError] = useState<null | string>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const offsets = drag === null ? null : getDragLayout({ draggedKey: drag.fileName, offsetY: drag.offsetY, rows: drag.rows }).offsets;

  async function saveOrder(finalOrder: string[]) {
    reorderLullabies(finalOrder);
    setOrderError(null);

    try {
      const result = await saveLullabyOrderAction(secretHash, finalOrder);

      if (result.error !== null) {
        setOrderError(result.error);
        await onChanged();
      }
    } catch (caughtError) {
      setOrderError(caughtError instanceof Error ? caughtError.message : 'Could not save the order.');
      await onChanged();
    }
  }

  function getHandleProps(fileName: string) {
    return {
      /**
       * A cancelled drag (the browser took the gesture, or a call came in) leaves the order as it was.
       */
      onPointerCancel: () => {
        setDrag(null);
      },
      onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
        const list = listRef.current;

        if (list !== null) {
          event.currentTarget.setPointerCapture(event.pointerId);
          const rows = [...list.querySelectorAll<HTMLElement>(':scope > [data-file-name]')].map((row) => {
            const box = row.getBoundingClientRect();

            return { height: box.height, key: row.dataset.fileName ?? '', top: box.top };
          });

          setDrag({ fileName, offsetY: 0, rows, startY: event.clientY });
        }
      },
      onPointerMove: (event: PointerEvent<HTMLButtonElement>) => {
        const { clientY } = event;

        setDrag((previous) => (previous === null ? null : { ...previous, offsetY: clientY - previous.startY }));
      },
      /**
       * The order is worked out from where the finger lifted rather than from the last move, which may not have rendered yet.
       */
      onPointerUp: (event: PointerEvent<HTMLButtonElement>) => {
        if (drag !== null) {
          const finalOrder = getDragLayout({ draggedKey: drag.fileName, offsetY: event.clientY - drag.startY, rows: drag.rows }).order;
          const originalOrder = lullabies.map((lullaby) => lullaby.fileName);

          if (finalOrder.join('/') !== originalOrder.join('/')) {
            void saveOrder(finalOrder);
          }
        }

        setDrag(null);
      },
    };
  }

  /**
   * The dragged row sits above the others and follows the finger exactly; the rest slide.
   */
  function getRowStyle(fileName: string): CSSProperties | undefined {
    const offset = offsets?.get(fileName);
    const isDragged = drag?.fileName === fileName;

    return offset === undefined
      ? undefined
      : {
          position: 'relative',
          transform: `translateY(${offset}px)`,
          transition: isDragged ? undefined : `transform ${SLIDE_MILLISECONDS}ms ease`,
          zIndex: isDragged ? 1 : undefined,
        };
  }

  return { draggingFileName: drag?.fileName ?? null, getHandleProps, getRowStyle, listRef, orderError };
}
