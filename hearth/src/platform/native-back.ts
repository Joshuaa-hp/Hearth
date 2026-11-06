import { Capacitor } from '@capacitor/core';

/** The UI owns dialog, unsaved-change, and exit decisions. */
export async function registerNativeBackEvents(): Promise<() => Promise<void>> {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return async () => {};
  const { App } = await import('@capacitor/app');
  const listener = await App.addListener('backButton', () => {
    window.dispatchEvent(new Event('hearth:native-back'));
  });
  return async () => {
    await listener.remove();
  };
}

export async function exitNativeApp(): Promise<void> {
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    const { App } = await import('@capacitor/app');
    await App.exitApp();
  }
}
