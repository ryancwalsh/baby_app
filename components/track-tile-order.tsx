'use client';

import { GripVerticalIcon } from 'lucide-react';

import { useDragReorder } from '@/hooks/use-drag-reorder';
import { TRACK_TILES, useTrackTileOrder } from '@/hooks/use-track-tile-order';

/**
 * Reordering the Track page's tiles on this phone by dragging the handle on each row. The dragged row follows the finger and the others slide out of its way (see `useDragReorder`); the new order is stored when it lifts.
 */
export function TrackTileOrder() {
  const { setTileOrder, tileOrder } = useTrackTileOrder();
  const { draggingKey, getHandleProps, getRowStyle, listRef } = useDragReorder<HTMLOListElement>({
    keys: tileOrder,
    onReorder: (order) => {
      setTileOrder(order.flatMap((key) => tileOrder.filter((tile) => tile === key)));
    },
  });

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-muted mb-1 text-sm">Order of the Track tiles on this phone</legend>
      <ol className="flex flex-col gap-2" ref={listRef}>
        {tileOrder.map((tile) => {
          const label = TRACK_TILES.find((option) => option.tile === tile)?.label ?? tile;

          return (
            <li
              className={`border-foreground/15 flex items-center gap-2 rounded-lg border pr-4 text-sm ${draggingKey === tile ? 'text-accent border-accent/60 bg-background' : ''}`}
              data-drag-key={tile}
              key={tile}
              style={getRowStyle(tile)}
            >
              <button aria-label={`Drag to reorder ${label}`} className="text-muted shrink-0 cursor-grab touch-none p-3" {...getHandleProps(tile)} type="button">
                <GripVerticalIcon className="size-4" />
              </button>
              <span>{label}</span>
            </li>
          );
        })}
      </ol>
    </fieldset>
  );
}
