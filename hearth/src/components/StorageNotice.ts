import { storageEnvironment } from '../storage/repository';

export function storageDisclosure() {
  const environment = storageEnvironment();
  return {
    ...environment,
    summary: environment.native
      ? 'Hearth stores your budget in app storage on this device.'
      : 'Hearth stores your budget in this browser on this device.',
    loss: environment.native
      ? 'Removing the app or losing this device can remove your budget.'
      : 'Clearing site data, using private browsing, or losing this device can remove your budget.',
    encryption: environment.native
      ? 'Hearth does not encrypt the active app storage.'
      : 'Hearth does not encrypt the active browser database.',
    deviceBackup: environment.native
      ? 'Device backup settings can affect app data. Hearth does not provide device backup or automatic sync.'
      : 'Device and browser backup settings can affect stored data. Hearth does not provide automatic sync.',
  };
}
