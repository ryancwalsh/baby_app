'use client';

import { type CSSProperties, type PointerEvent, useRef, useState } from 'react';

import { getDragLayout, type MeasuredRow } from '@/components/drag-layout';

/**
 * How long the rows that make way for the dragged one take to slide.
 */
const SLIDE_MILLISECONDS = 150;

type Drag = {
  readonly key: string;
  readonly offsetY: number;
  readonly rows: MeasuredRow[];
  readonly startY: number;
};

/**
 * Reordering a list by dragging a handle on each row. The dragged row follows the finger and the others slide out of its way; `onReorder` hears the new order once the finger lifts, and only if it changed.
 *
 * The list is not reordered while the finger is down, only moved about with transforms (see `getDragLayout`). Reordering it mid-drag moved the very button holding the pointer capture, which lost the capture and stranded the drag.
 *
 * Each row must be a direct child of the element given `listRef`, carrying `data-drag-key` and the style from `getRowStyle`.
 */
export function useDragReorder<ListElement extends HTMLElement>({ keys, onReorder }: { readonly keys: readonly string[]; readonly onReorder: (order: string[]) => void }) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const listRef = useRef<ListElement>(null);

  const offsets = drag === null ? null : getDragLayout({ draggedKey: drag.key, offsetY: drag.offsetY, rows: drag.rows }).offsets;

  function getHandleProps(key: string) {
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
          const rows = [...list.querySelectorAll<HTMLElement>(':scope > [data-drag-key]')].map((row) => {
            const box = row.getBoundingClientRect();

            return { height: box.height, key: row.dataset.dragKey ?? '', top: box.top };
          });

          setDrag({ key, offsetY: 0, rows, startY: event.clientY });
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
          const finalOrder = getDragLayout({ draggedKey: drag.key, offsetY: event.clientY - drag.startY, rows: drag.rows }).order;

          if (finalOrder.join('/') !== keys.join('/')) {
            onReorder(finalOrder);
          }
        }

        setDrag(null);
      },
    };
  }

  /**
   * The dragged row sits above the others and follows the finger exactly; the rest slide.
   */
  function getRowStyle(key: string): CSSProperties | undefined {
    const offset = offsets?.get(key);
    const isDragged = drag?.key === key;

    return offset === undefined
      ? undefined
      : {
          position: 'relative',
          transform: `translateY(${offset}px)`,
          transition: isDragged ? undefined : `transform ${SLIDE_MILLISECONDS}ms ease`,
          zIndex: isDragged ? 1 : undefined,
        };
  }

  return { draggingKey: drag?.key ?? null, getHandleProps, getRowStyle, listRef };
}
