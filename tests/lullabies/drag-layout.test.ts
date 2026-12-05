import { describe, expect, it } from 'vitest';

import { getDragLayout } from '@/components/drag-layout';

/**
 * Three rows 40 pixels tall with 8 pixels between them, the first at the top of the list.
 */
const ROWS = [
  { height: 40, key: 'a', top: 100 },
  { height: 40, key: 'b', top: 148 },
  { height: 40, key: 'c', top: 196 },
];

describe('getDragLayout', () => {
  it('keeps the order until the dragged row passes the middle of its neighbour', () => {
    expect(getDragLayout({ draggedKey: 'a', offsetY: 0, rows: ROWS }).order).toEqual(['a', 'b', 'c']);
    expect(getDragLayout({ draggedKey: 'a', offsetY: 47, rows: ROWS }).order).toEqual(['a', 'b', 'c']);
    expect(getDragLayout({ draggedKey: 'a', offsetY: 49, rows: ROWS }).order).toEqual(['b', 'a', 'c']);
  });

  it('does not flip back and forth around its own starting place', () => {
    for (const offsetY of [-3, -1, 0, 1, 3, 20, -20]) {
      expect(getDragLayout({ draggedKey: 'b', offsetY, rows: ROWS }).order).toEqual(['a', 'b', 'c']);
    }
  });

  it('moves a row up as well as down', () => {
    expect(getDragLayout({ draggedKey: 'c', offsetY: -60, rows: ROWS }).order).toEqual(['a', 'c', 'b']);
    expect(getDragLayout({ draggedKey: 'c', offsetY: -200, rows: ROWS }).order).toEqual(['c', 'a', 'b']);
  });

  it('goes to the end when dragged past the last row, and to the start when dragged above the first', () => {
    expect(getDragLayout({ draggedKey: 'a', offsetY: 1_000, rows: ROWS }).order).toEqual(['b', 'c', 'a']);
    expect(getDragLayout({ draggedKey: 'c', offsetY: -1_000, rows: ROWS }).order).toEqual(['c', 'a', 'b']);
  });

  it('moves the dragged row with the finger and slides the passed rows into the space it left', () => {
    const { offsets } = getDragLayout({ draggedKey: 'a', offsetY: 60, rows: ROWS });

    expect(offsets.get('a')).toBe(60);
    expect(offsets.get('b')).toBe(-48);
    expect(offsets.get('c')).toBe(0);
  });

  it('leaves every row where it is when the finger has not moved', () => {
    const { offsets } = getDragLayout({ draggedKey: 'b', offsetY: 0, rows: ROWS });

    expect([...offsets.values()]).toEqual([0, 0, 0]);
  });

  it('copes with rows of different heights, such as one showing its rename form', () => {
    const rows = [
      { height: 80, key: 'a', top: 0 },
      { height: 40, key: 'b', top: 88 },
    ];
    const { offsets, order } = getDragLayout({ draggedKey: 'b', offsetY: -70, rows });

    expect(order).toEqual(['b', 'a']);
    expect(offsets.get('a')).toBe(48);
  });
});
