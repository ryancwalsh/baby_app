'use client';

import { ChevronsRightIcon, LockOpenIcon } from 'lucide-react';
import { type PointerEvent, useRef, useState } from 'react';

import { setLullabyLocked } from '@/components/lullaby-lock';

/**
 * How far along the track, as a share of the whole way, the knob has to be let go to unlock. Short of the end, so a slightly early lift still counts.
 */
const UNLOCK_SHARE = 0.85;

type Drag = {
  readonly maximumOffset: number;
  readonly startX: number;
};

/**
 * Takes the place of the navigation while the Lullabies page is locked. A knob has to be dragged from the left end of the track to the right, which a cheek or a palm resting on the screen does not do, and a knob let go too early slides back.
 */
export function UnlockSlider() {
  const trackRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLButtonElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [offset, setOffset] = useState(0);

  function onPointerDown(event: PointerEvent<HTMLButtonElement>) {
    const track = trackRef.current;
    const knob = knobRef.current;

    if (track !== null && knob !== null) {
      event.currentTarget.setPointerCapture(event.pointerId);
      const trackStyle = getComputedStyle(track);
      const padding = Number.parseFloat(trackStyle.paddingLeft) + Number.parseFloat(trackStyle.paddingRight);
      setDrag({ maximumOffset: track.clientWidth - padding - knob.offsetWidth, startX: event.clientX });
    }
  }

  function onPointerMove(event: PointerEvent<HTMLButtonElement>) {
    if (drag !== null) {
      setOffset(Math.min(drag.maximumOffset, Math.max(0, event.clientX - drag.startX)));
    }
  }

  function onPointerUp() {
    if (drag !== null && offset >= drag.maximumOffset * UNLOCK_SHARE) {
      setLullabyLocked(false);
    }

    setDrag(null);
    setOffset(0);
  }

  return (
    <div className="mx-auto flex max-w-md flex-col gap-1 px-6 pb-2">
      <div className="border-foreground/15 relative flex h-16 items-center rounded-full border p-1.5" ref={trackRef}>
        <span aria-hidden className="text-muted pointer-events-none absolute inset-0 flex items-center justify-center gap-1 pl-12 text-sm select-none">
          Slide to unlock
          <ChevronsRightIcon className="size-4" />
        </span>
        <button
          aria-label="Unlock"
          className="border-accent/60 text-accent bg-background relative flex size-13 shrink-0 cursor-grab touch-none items-center justify-center rounded-full border"
          onClick={(event) => {
            /**
             * A keyboard or a screen reader cannot drag, so for them a press is enough. A finger's tap ends as a pointer up first and is ignored here.
             */
            if (event.detail === 0) {
              setLullabyLocked(false);
            }
          }}
          onPointerCancel={() => {
            setDrag(null);
            setOffset(0);
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          ref={knobRef}
          style={{ transform: `translateX(${offset}px)`, transition: drag === null ? 'transform 200ms ease' : undefined }}
          type="button"
        >
          <LockOpenIcon className="size-5" />
        </button>
      </div>
    </div>
  );
}
