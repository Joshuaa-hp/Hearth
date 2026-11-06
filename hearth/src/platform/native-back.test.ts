import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  native: false,
  platform: 'web',
  addListener: vi.fn(),
  remove: vi.fn(),
  exitApp: vi.fn(),
}));
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => mocks.native, getPlatform: () => mocks.platform },
}));
vi.mock('@capacitor/app', () => ({
  App: { addListener: mocks.addListener, exitApp: mocks.exitApp },
}));
beforeEach(() => {
  vi.clearAllMocks();
  mocks.native = false;
  mocks.platform = 'web';
  mocks.addListener.mockResolvedValue({ remove: mocks.remove });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it('leaves browser and iOS navigation to their host', async () => {
  const { registerNativeBackEvents, exitNativeApp } = await import('./native-back');
  await (
    await registerNativeBackEvents()
  )();
  await exitNativeApp();
  mocks.native = true;
  mocks.platform = 'ios';
  await (
    await registerNativeBackEvents()
  )();
  await exitNativeApp();
  expect(mocks.addListener).not.toHaveBeenCalled();
  expect(mocks.exitApp).not.toHaveBeenCalled();
});

it('dispatches Android Back to the UI and removes the native listener', async () => {
  mocks.native = true;
  mocks.platform = 'android';
  const events: Event[] = [];
  vi.stubGlobal('window', { dispatchEvent: (event: Event) => events.push(event) });
  const { registerNativeBackEvents, exitNativeApp } = await import('./native-back');
  const remove = await registerNativeBackEvents();
  expect(mocks.addListener.mock.calls[0][0]).toBe('backButton');
  mocks.addListener.mock.calls[0][1]();
  expect(events[0].type).toBe('hearth:native-back');
  await remove();
  expect(mocks.remove).toHaveBeenCalledOnce();
  await exitNativeApp();
  expect(mocks.exitApp).toHaveBeenCalledOnce();
});
