import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TrackTileOrder } from '@/components/track-tile-order';

/**
 * Each row 40 pixels tall with 8 pixels between, the first at the top of the page, since jsdom lays nothing out.
 */
const ROW_HEIGHT = 40;
const ROW_STEP = 48;

function getTileOrder() {
  return JSON.parse(window.localStorage.getItem('baby-app-track-tile-order') ?? 'null') as unknown;
}

function getHandle(label: string) {
  return screen.getByRole('button', { name: `Drag to reorder ${label}` });
}

describe('dragging the Track tiles into order', () => {
  beforeEach(() => {
    window.localStorage.clear();
    HTMLElement.prototype.setPointerCapture = vi.fn();
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const index = [...(this.parentElement?.children ?? [])].indexOf(this);

      return {
        bottom: index * ROW_STEP + ROW_HEIGHT,
        height: ROW_HEIGHT,
        left: 0,
        right: 0,
        toJSON: () => ({}),
        top: index * ROW_STEP,
        width: 0,
        x: 0,
        y: index * ROW_STEP,
      } as DOMRect;
    });
  });

  afterEach(cleanup);

  it('moves a tile down past the rows whose middles it passes, and stores the order when the finger lifts', () => {
    render(<TrackTileOrder />);

    fireEvent.pointerDown(getHandle('Sleep'), { clientY: 20, pointerId: 1 });
    fireEvent.pointerMove(getHandle('Sleep'), { clientY: 130, pointerId: 1 });

    expect(getTileOrder()).toBeNull();

    fireEvent.pointerUp(getHandle('Sleep'), { clientY: 130, pointerId: 1 });

    expect(getTileOrder()).toEqual(['bottle', 'diaper', 'sleep', 'medicine', 'stopwatch']);
  });

  it('slides the passed rows up and has the dragged one follow the finger while it is down', () => {
    render(<TrackTileOrder />);

    fireEvent.pointerDown(getHandle('Sleep'), { clientY: 20, pointerId: 1 });
    fireEvent.pointerMove(getHandle('Sleep'), { clientY: 80, pointerId: 1 });

    expect(getHandle('Sleep').closest('li')?.style.transform).toBe('translateY(60px)');
    expect(getHandle('Bottle').closest('li')?.style.transform).toBe('translateY(-48px)');
    expect(getHandle('Diaper').closest('li')?.style.transform).toBe('translateY(0px)');
  });

  it('stays put while the finger wobbles near where it started', () => {
    render(<TrackTileOrder />);

    fireEvent.pointerDown(getHandle('Bottle'), { clientY: 68, pointerId: 1 });
    fireEvent.pointerMove(getHandle('Bottle'), { clientY: 75, pointerId: 1 });
    fireEvent.pointerMove(getHandle('Bottle'), { clientY: 61, pointerId: 1 });
    fireEvent.pointerUp(getHandle('Bottle'), { clientY: 61, pointerId: 1 });

    expect(getTileOrder()).toBeNull();
  });

  it('leaves the order alone when the drag is cancelled', () => {
    render(<TrackTileOrder />);

    fireEvent.pointerDown(getHandle('Sleep'), { clientY: 20, pointerId: 1 });
    fireEvent.pointerMove(getHandle('Sleep'), { clientY: 200, pointerId: 1 });
    fireEvent.pointerCancel(getHandle('Sleep'), { pointerId: 1 });

    expect(getTileOrder()).toBeNull();
    expect(getHandle('Sleep').closest('li')?.style.transform).toBe('');
  });
});
