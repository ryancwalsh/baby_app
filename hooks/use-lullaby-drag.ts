'use client';

import { useState } from 'react';

import { type Lullaby, saveLullabyOrderAction } from '@/app/actions/lullaby';
import { useLullabyAudio } from '@/components/lullaby-audio-provider';
import { useDragReorder } from '@/hooks/use-drag-reorder';

/**
 * Reordering the lullabies by dragging the handle on the left of each one (see `useDragReorder`). The new order is handed to the player as soon as the finger lifts, so that it plays in the order shown, and saved for every phone.
 *
 * Each row of the list must carry `data-drag-key` with its file name, whether it is showing its buttons, its rename form, or its delete confirmation.
 */
export function useLullabyDrag({ lullabies, onChanged, secretHash }: { readonly lullabies: Lullaby[]; readonly onChanged: () => Promise<void>; readonly secretHash: string }) {
  const { reorderLullabies } = useLullabyAudio();
  const [orderError, setOrderError] = useState<null | string>(null);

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

  const { draggingKey, getHandleProps, getRowStyle, listRef } = useDragReorder<HTMLDivElement>({
    keys: lullabies.map((lullaby) => lullaby.fileName),
    onReorder: (finalOrder) => {
      void saveOrder(finalOrder);
    },
  });

  return { draggingFileName: draggingKey, getHandleProps, getRowStyle, listRef, orderError };
}
