'use client';

import { GripVerticalIcon } from 'lucide-react';

import { ASL_DRAWINGS } from '@/components/asl-drawings';
import { useAslOrder } from '@/hooks/use-asl-order';
import { useDragReorder } from '@/hooks/use-drag-reorder';

/**
 * A few American Sign Language signs, each an animated drawing with a sentence on how it is made, in an order this phone chooses by dragging the handle on each card.
 */
export function AslSigns() {
  const { setSignOrder, signOrder } = useAslOrder();
  const { draggingKey, getHandleProps, getRowStyle, listRef } = useDragReorder<HTMLOListElement>({
    keys: signOrder,
    onReorder: (order) => {
      setSignOrder(order.flatMap((key) => signOrder.filter((sign) => sign === key)));
    },
  });

  return (
    <ol className="flex flex-col gap-4" ref={listRef}>
      {signOrder.map((sign) => {
        const { description, Drawing, label } = ASL_DRAWINGS[sign];

        return (
          <li
            className={`border-foreground/15 bg-background flex flex-col gap-2 rounded-2xl border p-4 ${draggingKey === sign ? 'border-accent/60' : ''}`}
            data-drag-key={sign}
            key={sign}
            style={getRowStyle(sign)}
          >
            <div className="flex items-center gap-2">
              <button aria-label={`Drag to reorder ${label}`} className="text-muted -ml-2 shrink-0 cursor-grab touch-none p-2" {...getHandleProps(sign)} type="button">
                <GripVerticalIcon className="size-5" />
              </button>
              <h2 className="text-xl font-semibold">{label}</h2>
            </div>
            <svg aria-label={`The sign for ${label.toLowerCase()}`} className="mx-auto h-48 w-48" role="img" viewBox="0 0 200 200">
              <Drawing />
            </svg>
            <p className="text-muted text-sm">{description}</p>
          </li>
        );
      })}
    </ol>
  );
}
