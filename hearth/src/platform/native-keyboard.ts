import { Capacitor } from '@capacitor/core';

/** Keep the native iOS keyboard dismissal and field navigation controls. */
export async function initializeNativeKeyboard(): Promise<void> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'ios') return;
  const { Keyboard } = await import('@capacitor/keyboard');
  await Keyboard.setAccessoryBarVisible({ isVisible: true });
}
