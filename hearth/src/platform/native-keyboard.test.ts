import { beforeEach, describe, expect, it, vi } from 'vitest';
import { initializeNativeKeyboard } from './native-keyboard';

const native = vi.hoisted(() => ({ platform: 'ios', setAccessoryBarVisible: vi.fn() }));
vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => native.platform !== 'web',
    getPlatform: () => native.platform,
  },
}));
vi.mock('@capacitor/keyboard', () => ({
  Keyboard: { setAccessoryBarVisible: native.setAccessoryBarVisible },
}));

beforeEach(() => {
  native.platform = 'ios';
  native.setAccessoryBarVisible.mockReset().mockResolvedValue(undefined);
});

describe('native keyboard startup', () => {
  it('preserves iOS field navigation and keyboard dismissal controls', async () => {
    await initializeNativeKeyboard();
    expect(native.setAccessoryBarVisible).toHaveBeenCalledWith({ isVisible: true });
  });

  it('does not call the iOS-only API on Android or web', async () => {
    for (const platform of ['android', 'web']) {
      native.platform = platform;
      await initializeNativeKeyboard();
    }
    expect(native.setAccessoryBarVisible).not.toHaveBeenCalled();
  });

  it('reports initialization failure to the startup boundary', async () => {
    native.setAccessoryBarVisible.mockRejectedValue(new Error('Native setup failed'));
    await expect(initializeNativeKeyboard()).rejects.toThrow('Native setup failed');
  });
});
