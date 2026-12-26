// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type CameraConnection, type CameraHandlers, connectToCamera } from '@/services/nanit/camera';
import { connect, sendToCamera, syncFromCamera } from '@/services/nanit/connection';

/**
 * Everything that could reach the real camera, the token file, or the database is replaced here.
 */
vi.mock('@/constants/environment', () => ({ getEnvironment: () => ({ APP_ROLE: 'worker' }) }));
vi.mock('@/services/nanit/auth', () => ({
  getAccessToken: vi.fn(async () => 'token'),
  getFirstCamera: vi.fn(async () => ({ babyName: 'baby', babyUid: 'baby', cameraUid: 'camera' })),
  TOKEN_LIFETIME_MILLISECONDS: 3_300_000,
}));
vi.mock('@/services/nanit/camera', () => ({ connectToCamera: vi.fn() }));
vi.mock('@/storage/device-state', () => ({ recordDeviceState: vi.fn() }));
vi.mock('node:fs', () => ({ existsSync: () => false, mkdirSync: vi.fn(), readFileSync: vi.fn(), writeFileSync: vi.fn() }));

const CONNECTION_WAIT_MILLISECONDS = 10_000;
const RETRY_AFTER_FAILURE_MILLISECONDS = 30_000;
const RECONNECT_DELAY_MILLISECONDS = 5_000;

const connectToCameraMock = vi.mocked(connectToCamera);

function makeCamera() {
  return { close: vi.fn(), sendRequest: vi.fn(async () => ({})) } satisfies CameraConnection;
}

describe('the shared Nanit connection', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    connectToCameraMock.mockReset();
    delete (globalThis as { nanitConnection?: unknown }).nanitConnection;
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('keeps trying after a failed attempt, with nobody asking', async () => {
    connectToCameraMock.mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(makeCamera());

    await expect(connect()).rejects.toThrow('offline');
    await vi.advanceTimersByTimeAsync(RETRY_AFTER_FAILURE_MILLISECONDS);
    expect(connectToCameraMock).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(RETRY_AFTER_FAILURE_MILLISECONDS);
    expect(connectToCameraMock).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(RETRY_AFTER_FAILURE_MILLISECONDS);
    expect(connectToCameraMock).toHaveBeenCalledTimes(3);
  });

  it('reconnects when an attempt after a dropped socket fails', async () => {
    let handlers: CameraHandlers | undefined;
    connectToCameraMock.mockImplementationOnce(async (_cameraUid, _accessToken, given) => {
      handlers = given;
      return makeCamera();
    });
    connectToCameraMock.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(makeCamera());

    await connect();
    handlers?.onClose();
    await vi.advanceTimersByTimeAsync(RECONNECT_DELAY_MILLISECONDS);
    expect(connectToCameraMock).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(RETRY_AFTER_FAILURE_MILLISECONDS);
    expect(connectToCameraMock).toHaveBeenCalledTimes(3);
  });

  it('fails a press that waited too long, and never sends it later', async () => {
    const camera = makeCamera();
    connectToCameraMock.mockReturnValueOnce(
      new Promise((resolve) => {
        setTimeout(resolve, 2 * CONNECTION_WAIT_MILLISECONDS, camera);
      }),
    );

    const press = expect(sendToCamera('PUT_CONTROL', {}, { isOn: true })).rejects.toThrow('Could not reach the camera.');
    await vi.advanceTimersByTimeAsync(CONNECTION_WAIT_MILLISECONDS);
    await press;

    await vi.advanceTimersByTimeAsync(CONNECTION_WAIT_MILLISECONDS);
    await expect(connect()).resolves.toBe(camera);
    expect(camera.sendRequest).not.toHaveBeenCalledWith('PUT_CONTROL', expect.anything());
  });

  it('answers a page with the last known state when connecting hangs', async () => {
    connectToCameraMock.mockReturnValueOnce(new Promise(() => {}));

    const state = syncFromCamera();
    await vi.advanceTimersByTimeAsync(CONNECTION_WAIT_MILLISECONDS);
    await expect(state).resolves.toMatchObject({ isOn: false });
  });
});
