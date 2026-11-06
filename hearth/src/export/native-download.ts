import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

const EXPORT_FOLDER = 'hearth-exports';
export const ANDROID_EXPORT_RETENTION_MS = 5 * 60_000;
const activeFolders = new Set<string>();
const receiverExpiry = new Map<string, number>();
let sharing = false;

function safeFileName(name: string): string {
  return (
    name
      .normalize('NFKC')
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
      .replace(/^\.+/, '')
      .slice(0, 180) || 'hearth-export'
  );
}

async function removeFolder(path: string): Promise<void> {
  if (!/^hearth-exports\/\d{13}-[a-f0-9-]{36}$/.test(path))
    throw new Error('Invalid temporary export path.');
  try {
    await Filesystem.rmdir({ path, directory: Directory.Cache, recursive: true });
  } catch (error) {
    if ((error as { code?: string })?.code !== 'OS-PLUG-FILE-0008') throw error;
  }
  receiverExpiry.delete(path);
}

async function recordExpiry(path: string, expiry: number): Promise<void> {
  receiverExpiry.set(path, expiry);
  // An empty marker preserves the receiving app's grace period across an app
  // restart. Adding a marker leaves the already shared file URI unchanged.
  await Filesystem.writeFile({
    path: `${path}/.expires-${expiry}`,
    data: '',
    encoding: Encoding.UTF8,
    directory: Directory.Cache,
    recursive: true,
  });
}

export async function cleanupStaleExports(): Promise<void> {
  try {
    await Filesystem.mkdir({ path: EXPORT_FOLDER, directory: Directory.Cache, recursive: true });
  } catch (error) {
    if ((error as { code?: string })?.code !== 'OS-PLUG-FILE-0010') throw error;
  }
  const { files } = await Filesystem.readdir({ path: EXPORT_FOLDER, directory: Directory.Cache });
  for (const file of files) {
    if (file.type !== 'directory' || !/^\d{13}-[a-f0-9-]{36}$/.test(file.name)) continue;
    const path = `${EXPORT_FOLDER}/${file.name}`;
    if (activeFolders.has(path)) continue;
    const contents = await Filesystem.readdir({ path, directory: Directory.Cache });
    const markers = contents.files
      .map((item) => /^\.expires-(\d{13})$/.exec(item.name))
      .filter(Boolean)
      .map((match) => Number(match![1]));
    const expires = Math.max(
      Number(file.name.slice(0, 13)) + ANDROID_EXPORT_RETENTION_MS,
      receiverExpiry.get(path) ?? 0,
      ...markers,
    );
    if (Date.now() >= expires) {
      try {
        await removeFolder(path);
      } catch {
        throw new Error(
          'A temporary export could not be removed. Close and reopen Hearth before making another export.',
        );
      }
    }
  }
}

function scheduleRemoval(path: string): void {
  setTimeout(() => {
    void removeFolder(path).catch(() => {
      // A user-visible event carries no path or financial information.
      if (typeof window !== 'undefined')
        window.dispatchEvent(new Event('hearth:export-cleanup-error'));
    });
  }, ANDROID_EXPORT_RETENTION_MS);
}

export async function shareNativeBlob(blob: Blob, fileName: string): Promise<void> {
  if (sharing) throw new Error('Finish the open export dialog before starting another export.');
  sharing = true;
  let folder: string | undefined;
  let retainForReceiver = false;
  let shareError: unknown;
  try {
    if (!Capacitor.isPluginAvailable('Filesystem') || !Capacitor.isPluginAvailable('Share'))
      throw new Error('This native build is missing its local export plugin.');
    if (!(await Share.canShare()).value)
      throw new Error('This device cannot open a file export dialog.');
    await cleanupStaleExports();
    folder = `${EXPORT_FOLDER}/${Date.now()}-${crypto.randomUUID()}`;
    activeFolders.add(folder);
    await recordExpiry(folder, Date.now() + ANDROID_EXPORT_RETENTION_MS);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = '';
    for (let index = 0; index < bytes.length; index += 8192)
      binary += String.fromCharCode(...bytes.subarray(index, index + 8192));
    const written = await Filesystem.writeFile({
      path: `${folder}/${safeFileName(fileName)}`,
      data: btoa(binary),
      directory: Directory.Cache,
      recursive: true,
    });
    const result = await Share.share({
      title: 'Hearth export',
      dialogTitle: 'Save or share your Hearth file',
      files: [written.uri],
    });
    if (Capacitor.getPlatform() === 'android') {
      // Android chooser completion does not confirm that the receiver has read
      // its content URI. Keep only this private cache copy for a bounded time.
      retainForReceiver = true;
      await recordExpiry(folder, Date.now() + ANDROID_EXPORT_RETENTION_MS);
      if (!result.activityType)
        throw new Error(
          'The share result could not be confirmed. Check the chosen destination before trying again.',
        );
    }
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : String((error as { message?: unknown })?.message ?? '');
    shareError = /cancel(?:ed|led)?|dismiss|abort/i.test(message)
      ? new DOMException('Export canceled.', 'AbortError')
      : error;
  } finally {
    sharing = false;
    if (folder) {
      activeFolders.delete(folder);
      if (retainForReceiver) scheduleRemoval(folder);
      else {
        try {
          await removeFolder(folder);
        } catch {
          shareError = new Error(
            'The export dialog closed, but a temporary file could not be removed. Close and reopen Hearth before making another export.',
          );
        }
      }
    }
  }
  if (shareError) throw shareError;
}
