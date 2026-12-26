import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

import { getEnvironment } from '@/constants/environment';
import { MILLISECONDS_PER_MINUTE } from '@/constants/time';
import { getAccessToken, getFirstCamera, TOKEN_LIFETIME_MILLISECONDS } from '@/services/nanit/auth';
import { MINIMUM_BRIGHTNESS } from '@/services/nanit/brightness';
import { type CameraConnection, connectToCamera, type TemperatureReading } from '@/services/nanit/camera';
import { waitAtMost } from '@/services/nanit/deadline';
import { recordDeviceState } from '@/storage/device-state';

const STATE_DIRECTORY = 'secrets';
const STATE_FILE_PATH = `${STATE_DIRECTORY}/nanit-night-light.json`;
const RECONNECT_DELAY_MILLISECONDS = 5_000;
/**
 * Slower than after a drop, because a camera that is off can stay off for hours, and each attempt also asks Nanit's API for the camera.
 */
const RETRY_AFTER_FAILURE_MILLISECONDS = 30_000;
/**
 * How long a press or a page waits for a connection before giving up. A press must fail rather than wait: one held until the camera came back would change the light minutes after anybody meant it to.
 */
const CONNECTION_WAIT_MILLISECONDS = 10_000;
/**
 * How often to re-read brightness and temperature. The camera announces on/off
 * the moment it changes but says nothing about brightness, so that one value
 * has to be asked for. It does push temperature on its own, but how often is
 * its business, and a reading that goes quiet is shown as unknown — so asking
 * keeps the reading fresh rather than leaving it to the camera's schedule.
 * Each is one frame on an already-open socket, not a new connection, and it
 * happens once for the whole server no matter how many pages are open.
 */
const POLL_MILLISECONDS = 30_000;
/**
 * How long to hold one socket before replacing it. The camera authorises a
 * connection once, with the access token it was opened with, and then goes on
 * announcing state whether or not that token is still good — so a socket held
 * past its token looks perfectly healthy while quietly answering nothing. That
 * is what left every press timing out until the process was restarted.
 *
 * Just past the point where `getAccessToken` mints a new one, so the reconnect
 * is guaranteed a fresh token rather than the tail of the old one.
 */
const RECYCLE_MILLISECONDS = TOKEN_LIFETIME_MILLISECONDS + 60_000;

export type NightLightState = {
  brightness: number;
  /**
   * Whether the server is part way through a fade. It belongs in the state the
   * camera's own values travel in because that is what reaches every open page:
   * a fade is owned by this process, so a phone that locked, backgrounded the
   * app or reloaded finds the fade still running and its button still lit.
   */
  isFading: boolean;
  isOn: boolean;
};

/**
 * One connection for the whole server process, held open.
 *
 * This is what makes the night light quick and its state knowable. A per-request
 * socket cost a token check, a REST call and a TLS handshake before it could
 * send anything, and it closed before the camera got round to announcing
 * on/off — which is why that state used to be unknown. Held open, a button
 * press is one frame on an existing socket, and every announcement the camera
 * makes (including changes made from the phone app) lands in `state`.
 */
type StateListener = (state: NightLightState) => void;

type TemperatureListener = (reading: TemperatureReading) => void;

type SharedConnection = {
  camera: CameraConnection | null;
  connecting: null | Promise<CameraConnection>;
  /**
   * Open SSE streams, told the moment the camera announces anything.
   */
  listeners: Set<StateListener>;
  pollTimer: NodeJS.Timeout | null;
  reconnectTimer: NodeJS.Timeout | null;
  /**
   * Closes this socket before its token expires — see RECYCLE_MILLISECONDS.
   */
  recycleTimer: NodeJS.Timeout | null;
  state: NightLightState;
  /**
   * Memory only, never saved: a temperature read before a restart is stale by
   * the time anything could show it.
   */
  temperature: null | TemperatureReading;
  temperatureListeners: Set<TemperatureListener>;
};

/**
 * Parked on `globalThis` because `next dev` re-evaluates modules on every edit,
 * and a module-level singleton would leak a socket per hot reload.
 */
const globalForNanit = globalThis as typeof globalThis & {
  nanitConnection?: SharedConnection;
};

type SavedState = Omit<NightLightState, 'isFading'>;

function readSavedState(): null | SavedState {
  let state: null | SavedState = null;
  if (existsSync(STATE_FILE_PATH)) {
    state = JSON.parse(readFileSync(STATE_FILE_PATH, 'utf8')) as SavedState;
  }

  return state;
}

/**
 * Only what the camera told us. `isFading` is this process's own doing and dies
 * with it, so persisting it would have a restart claim a fade that nothing is
 * running.
 *
 * Also recorded in the database, for pages to show when the laptop is off.
 */
function saveState(state: NightLightState, previous: NightLightState) {
  mkdirSync(STATE_DIRECTORY, { recursive: true });
  writeFileSync(STATE_FILE_PATH, JSON.stringify({ brightness: state.brightness, isOn: state.isOn }, null, 2), {
    mode: 0o600,
  });

  if (state.isOn !== previous.isOn || state.brightness !== previous.brightness) {
    recordDeviceState('night-light', { brightness: state.brightness, isOn: state.isOn });
  }
}

/**
 * A reading arrives about every 30 seconds; the database only needs one now and then.
 */
const TEMPERATURE_RECORD_MILLISECONDS = MILLISECONDS_PER_MINUTE;

let lastTemperatureRecordedAt = 0;

/**
 * Persisted so a restart does not throw away what the camera told us. It is
 * last-known rather than verified: the light can only be read back while
 * something is listening, so a change made while this process was down is
 * invisible until the camera next announces one.
 */
function getShared(): SharedConnection {
  globalForNanit.nanitConnection ??= {
    camera: null,
    connecting: null,
    listeners: new Set(),
    pollTimer: null,
    reconnectTimer: null,
    recycleTimer: null,
    state: {
      brightness: MINIMUM_BRIGHTNESS,
      isOn: false,
      ...readSavedState(),
      isFading: false,
    },
    temperature: null,
    temperatureListeners: new Set(),
  };

  return globalForNanit.nanitConnection;
}

function updateState(changes: Partial<NightLightState>) {
  const shared = getShared();
  const updated = { ...shared.state, ...changes };

  if (updated.isOn !== shared.state.isOn || updated.brightness !== shared.state.brightness || updated.isFading !== shared.state.isFading) {
    const previous = shared.state;
    shared.state = updated;
    saveState(updated, previous);

    /**
     * Told only on a real change, so a browser is not woken for a repeat of
     * what it already shows. This is what makes a change made in the Nanit app
     * appear here without a refresh.
     */
    for (const listener of shared.listeners) {
      listener(updated);
    }
  }
}

/**
 * Every reading is told, not only a changed one, because a repeat still says
 * the reading is current — that is what keeps a page from showing it as stale.
 *
 * Never dated later than now: a camera clock running fast would otherwise make
 * an old reading look fresh, which is the one mistake this must not make.
 */
function updateTemperature(reading: TemperatureReading) {
  const shared = getShared();
  shared.temperature = { celsius: reading.celsius, measuredAt: Math.min(reading.measuredAt, Date.now()) };

  if (Date.now() - lastTemperatureRecordedAt >= TEMPERATURE_RECORD_MILLISECONDS) {
    lastTemperatureRecordedAt = Date.now();
    recordDeviceState('temperature', { celsius: shared.temperature.celsius, measuredAt: new Date(shared.temperature.measuredAt).toISOString() });
  }

  for (const listener of shared.temperatureListeners) {
    listener(shared.temperature);
  }
}

export function getTemperature(): null | TemperatureReading {
  return getShared().temperature;
}

/**
 * Like `subscribeToNightLight`, the stream must call what this returns.
 */
export function subscribeToTemperature(listener: TemperatureListener): () => void {
  const shared = getShared();
  shared.temperatureListeners.add(listener);

  return () => {
    shared.temperatureListeners.delete(listener);
  };
}

/**
 * Told to every open page, like a brightness change, so the fade button on a
 * phone that was not the one that started it is right too.
 */
export function setNightLightFading(isFading: boolean) {
  updateState({ isFading });
}

/**
 * The state as last known, with no network involved, so callers stay cheap.
 */
export function getNightLightState(): NightLightState {
  return getShared().state;
}

/**
 * Reconnects unprompted: an idle socket is what keeps app-driven changes visible, so it is worth holding even when nobody is pressing anything.
 */
function scheduleReconnect(delayMilliseconds: number) {
  getShared().reconnectTimer ??= setTimeout(() => {
    getShared().reconnectTimer = null;

    // eslint-disable-next-line promise/prefer-await-to-then -- Fire and forget from a timer; a failed attempt logs itself and schedules the next one.
    connect().catch(() => {});
  }, delayMilliseconds);
}

async function openConnection(): Promise<CameraConnection> {
  /**
   * `proxy.ts` already keeps the cloud away from every Nanit route; this is the backstop, because a socket from the cloud would be a second one against the camera's connection limit.
   */
  if (getEnvironment().APP_ROLE === 'cloud') {
    throw new Error('The cloud never connects to the Nanit; only the worker does.');
  }

  try {
    return await openCameraSocket();
  } catch (error) {
    console.error('Could not connect to the Nanit; trying again shortly.', error);
    scheduleReconnect(RETRY_AFTER_FAILURE_MILLISECONDS);
    throw error;
  }
}

async function openCameraSocket(): Promise<CameraConnection> {
  const shared = getShared();
  const accessToken = await getAccessToken();
  const { cameraUid } = await getFirstCamera(accessToken);

  const camera = await connectToCamera(cameraUid, accessToken, {
    onBrightness: (brightness) => updateState({ brightness }),
    onClose: () => {
      shared.camera = null;

      if (shared.pollTimer !== null) {
        clearInterval(shared.pollTimer);
        shared.pollTimer = null;
      }

      if (shared.recycleTimer !== null) {
        clearTimeout(shared.recycleTimer);
        shared.recycleTimer = null;
      }

      scheduleReconnect(RECONNECT_DELAY_MILLISECONDS);
    },
    onNightLight: (isOn) => updateState({ isOn }),
    onTemperature: updateTemperature,
  });

  shared.camera = camera;

  function readTemperature() {
    // eslint-disable-next-line promise/prefer-await-to-then -- Fire and forget; the answer arrives through `onTemperature`, and a failed read just waits for the next tick.
    camera.sendRequest('GET_SENSOR_DATA', { getSensorData: { all: true } }).catch(() => {});
  }

  /**
   * Straight away, so a page does not wait a whole poll for its first reading.
   */
  readTemperature();

  /**
   * Started once per connection, so brightness changed from the Nanit app is
   * picked up and pushed to any open page. Announcements cover on/off already.
   */
  shared.pollTimer ??= setInterval(() => {
    // eslint-disable-next-line promise/prefer-await-to-then -- Fire and forget from a timer; a failed read just waits for the next tick.
    camera.sendRequest('GET_SETTINGS', { getSettings: { all: true } }).catch(() => {});
    readTemperature();
  }, POLL_MILLISECONDS);

  /**
   * Closing is all this has to do: `onClose` clears the timers and reconnects,
   * which is where the fresh token comes from.
   */
  shared.recycleTimer ??= setTimeout(() => {
    camera.close();
  }, RECYCLE_MILLISECONDS);

  return camera;
}

/**
 * Subscribes to state changes. Returns the function that unsubscribes, which
 * the stream must call when the browser goes away, or listeners accumulate for
 * the life of the process.
 */
export function subscribeToNightLight(listener: StateListener): () => void {
  const shared = getShared();
  shared.listeners.add(listener);

  return () => {
    shared.listeners.delete(listener);
  };
}

/**
 * Asks the camera for its brightness and waits for the answer, so a caller that
 * is about to render gets the camera's value rather than yesterday's cache.
 * Read-only. Failure leaves the cache alone rather than throwing: a page should
 * still load when the camera is unreachable.
 */
export async function syncFromCamera(): Promise<NightLightState> {
  try {
    const camera = await connectWithinWait();
    await camera.sendRequest('GET_SETTINGS', { getSettings: { all: true } });
  } catch {
    /**
     * Kept as last known — see the note on the state file above.
     */
  }

  return getNightLightState();
}

/**
 * Idempotent, and safe to call concurrently: overlapping callers await the same
 * in-flight connection rather than opening a socket each.
 */
export function connect(): Promise<CameraConnection> {
  const shared = getShared();

  if (shared.camera !== null) {
    return Promise.resolve(shared.camera);
  }

  // eslint-disable-next-line promise/prefer-await-to-then -- This function is synchronous on purpose, so overlapping callers share one in-flight promise.
  shared.connecting ??= openConnection().finally(() => {
    shared.connecting = null;
  });

  return shared.connecting;
}

/**
 * `connect`, for a caller somebody is waiting on. The attempt itself carries on after this gives up.
 */
function connectWithinWait(): Promise<CameraConnection> {
  return waitAtMost(connect(), CONNECTION_WAIT_MILLISECONDS, 'Could not reach the camera.');
}

export async function sendToCamera(type: string, payload: Record<string, unknown>, changes: Partial<NightLightState>): Promise<NightLightState> {
  const camera = await connectWithinWait();
  await camera.sendRequest(type, payload);
  /**
   * The camera acknowledged the write, so the new value is known even if it
   * never announces one. Announcements refine this; they are not needed for it.
   */
  updateState(changes);
  return getNightLightState();
}
