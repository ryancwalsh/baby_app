'use client';

import { useLocalStorage } from '@/hooks/use-local-storage';

const ASL_ORDER_KEY = 'baby-app-asl-order';

export const ASL_SIGNS = ['outside', 'walk', 'sleepy', 'hungry'] as const;

export type AslSign = (typeof ASL_SIGNS)[number];

function isAslSign(value: unknown): value is AslSign {
  return ASL_SIGNS.includes(value as AslSign);
}

/**
 * Keeps the stored signs in their stored order, drops any that no longer exist, and puts any it does not mention at the end, so a sign added later still shows up.
 */
export function parseAslOrder(value: null | string | undefined): AslSign[] {
  let stored: AslSign[] = [];
  if (value !== null && value !== undefined) {
    try {
      const parsed: unknown = JSON.parse(value);
      if (Array.isArray(parsed)) {
        stored = parsed.filter((sign): sign is AslSign => isAslSign(sign));
      }
    } catch {
      stored = [];
    }
  }

  const unique = [...new Set(stored)];

  return [...unique, ...ASL_SIGNS.filter((sign) => !unique.includes(sign))];
}

/**
 * The order of the signs on the ASL page, per phone like the Track tile order.
 */
export function useAslOrder() {
  const { store, value } = useLocalStorage(ASL_ORDER_KEY);

  return {
    setSignOrder: (next: AslSign[]) => {
      store(JSON.stringify(next));
    },
    signOrder: parseAslOrder(value),
  };
}
