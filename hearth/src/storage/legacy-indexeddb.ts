import { StorageError } from './contracts';

/** Detect a previous WebView database without creating a new database. */
export async function legacyDatabaseExists(
  factory: IDBFactory | undefined,
  name = 'hearth-budget-v2',
): Promise<boolean> {
  if (!factory) return false;
  if (typeof factory.databases === 'function') {
    try {
      const databases = await factory.databases();
      if (databases.every((database) => typeof database.name === 'string'))
        return databases.some((database) => database.name === name);
    } catch {
      /* Older WebViews may block enumeration but still permit a read. */
    }
  }
  return new Promise((resolve, reject) => {
    let absent = false,
      abandoned = false;
    let request: IDBOpenDBRequest;
    try {
      request = factory.open(name);
    } catch {
      reject(
        new StorageError(
          'Previous WebView storage could not be checked. Its data was not replaced.',
        ),
      );
      return;
    }
    request.onupgradeneeded = (event) => {
      if ((event as IDBVersionChangeEvent).oldVersion === 0) {
        absent = true;
        request.transaction?.abort();
      }
    };
    request.onsuccess = () => {
      request.result.close();
      if (!abandoned) resolve(!absent);
    };
    request.onerror = (event) => {
      event.preventDefault();
      if (absent) resolve(false);
      else
        reject(
          new StorageError(
            'Previous WebView storage could not be read. Its data was not replaced.',
          ),
        );
    };
    request.onblocked = () => {
      abandoned = true;
      reject(
        new StorageError(
          'Previous WebView storage is busy. Close other Hearth views and reopen the app. Its data was not replaced.',
        ),
      );
    };
  });
}
