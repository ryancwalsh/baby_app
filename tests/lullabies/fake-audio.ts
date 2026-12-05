import { vi } from 'vitest';

const pausedByElement = new WeakMap<HTMLMediaElement, boolean>();
const failedElements = new WeakSet<HTMLMediaElement>();

/**
 * `MediaError.MEDIA_ERR_NETWORK`, which jsdom does not define.
 */
const MEDIA_ERROR_NETWORK = 2;

/**
 * jsdom cannot play audio, so play and pause only report what a browser would, and `paused` follows them. jsdom has no `error` at all, so it is added, null until `failSource`; setting a new source clears it, as a browser does.
 */
export function fakeAudioPlayback() {
  Object.defineProperty(HTMLMediaElement.prototype, 'error', {
    configurable: true,
    get(this: HTMLMediaElement) {
      return failedElements.has(this) ? ({ code: MEDIA_ERROR_NETWORK } as MediaError) : null;
    },
  });
  const sourceDescriptor = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'src');

  Object.defineProperty(HTMLMediaElement.prototype, 'src', {
    ...sourceDescriptor,
    get(this: HTMLMediaElement) {
      return sourceDescriptor?.get?.call(this) as string;
    },
    set(this: HTMLMediaElement, value: string) {
      failedElements.delete(this);
      sourceDescriptor?.set?.call(this, value);
    },
  });
  vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockImplementation(function (this: HTMLMediaElement) {
    return pausedByElement.get(this) ?? true;
  });
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(async function (this: HTMLMediaElement) {
    pausedByElement.set(this, false);
    this.dispatchEvent(new Event('play'));
  });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (this: HTMLMediaElement) {
    pausedByElement.set(this, true);
    this.dispatchEvent(new Event('pause'));
  });
}

/**
 * Stops the element without the `pause` event a browser normally fires, which is how a page could believe it was still playing.
 */
export function stopWithoutTelling(element: HTMLMediaElement) {
  pausedByElement.set(element, true);
}

/**
 * What a browser does at the end of a track that does not loop: pause, then end.
 */
export function finishTrack(element: HTMLMediaElement) {
  element.pause();
  element.dispatchEvent(new Event('ended'));
}

/**
 * What a browser is left with when a source stops loading: an element that refuses to play it again.
 */
export function failSource(element: HTMLMediaElement) {
  failedElements.add(element);
}
