import { describe, expect, it } from 'vitest';

import { parseAslOrder } from '@/hooks/use-asl-order';
import { parseNavigationTabOrder } from '@/hooks/use-navigation-tabs';

describe('parseNavigationTabOrder', () => {
  it('uses the default order when nothing is stored', () => {
    expect(parseNavigationTabOrder(null)).toEqual(['switches', 'monitor', 'track', 'lullabies', 'noise']);
  });

  it('keeps the stored order, drops unknown and repeated tabs, and adds missing ones at the end', () => {
    expect(parseNavigationTabOrder(JSON.stringify(['noise', 'settings', 'noise', 'track']))).toEqual(['noise', 'track', 'switches', 'monitor', 'lullabies']);
    expect(parseNavigationTabOrder('not json')).toEqual(['switches', 'monitor', 'track', 'lullabies', 'noise']);
  });
});

describe('parseAslOrder', () => {
  it('keeps the stored order and adds signs it does not mention at the end', () => {
    expect(parseAslOrder(undefined)).toEqual(['outside', 'walk', 'sleepy', 'hungry']);
    expect(parseAslOrder(JSON.stringify(['hungry', 'gone', 'sleepy']))).toEqual(['hungry', 'sleepy', 'outside', 'walk']);
  });
});
