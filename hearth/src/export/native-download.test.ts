import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  platform: 'ios',
  available: true,
  files: new Map<string, 'directory' | 'file'>(),
  mkdir: vi.fn(),
  readdir: vi.fn(),
  rmdir: vi.fn(),
  writeFile: vi.fn(),
  canShare: vi.fn(),
  share: vi.fn(),
}));
vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: () => mocks.platform, isPluginAvailable: () => mocks.available },
}));
vi.mock('@capacitor/filesystem', () => ({
  Directory: { Cache: 'CACHE' },
  Encoding: { UTF8: 'utf8' },
  Filesystem: {
    mkdir: mocks.mkdir,
    readdir: mocks.readdir,
    rmdir: mocks.rmdir,
    writeFile: mocks.writeFile,
  },
}));
vi.mock('@capacitor/share', () => ({ Share: { canShare: mocks.canShare, share: mocks.share } }));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-03T10:00:00Z'));
  mocks.platform = 'ios';
  mocks.available = true;
  mocks.files.clear();
  mocks.mkdir.mockImplementation(async ({ path }: { path: string }) => {
    mocks.files.set(path, 'directory');
  });
  mocks.readdir.mockImplementation(async ({ path }: { path: string }) => ({
    files: [...mocks.files]
      .filter(([name]) => name.startsWith(`${path}/`) && !name.slice(path.length + 1).includes('/'))
      .map(([name, type]) => ({ name: name.slice(path.length + 1), type })),
  }));
  mocks.rmdir.mockImplementation(async ({ path }: { path: string }) => {
    for (const name of mocks.files.keys())
      if (name === path || name.startsWith(`${path}/`)) mocks.files.delete(name);
  });
  mocks.writeFile.mockImplementation(async ({ path }: { path: string }) => {
    const parts = path.split('/');
    parts.pop();
    mocks.files.set(parts.join('/'), 'directory');
    mocks.files.set(path, 'file');
    return { uri: `file:///cache/${path}` };
  });
  mocks.canShare.mockResolvedValue({ value: true });
  mocks.share.mockResolvedValue({ activityType: 'test.destination' });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('native export lifetime', () => {
  it('keeps the iOS file until the share completion and then removes it', async () => {
    let finish!: (value: { activityType: string }) => void;
    mocks.share.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const { shareNativeBlob } = await import('./native-download');
    const pending = shareNativeBlob(new Blob(['synthetic']), 'hearth.pdf');
    await vi.waitFor(() => expect(mocks.share).toHaveBeenCalledOnce());
    expect(mocks.rmdir).not.toHaveBeenCalled();
    expect(mocks.share.mock.calls[0][0].files[0]).toMatch(/^file:\/\/\/cache\/hearth-exports\//);
    finish({ activityType: 'test.destination' });
    await pending;
    expect(mocks.rmdir).toHaveBeenCalledOnce();
    expect([...mocks.files.keys()]).toEqual(['hearth-exports']);
  });
  it('deletes a canceled export and propagates AbortError', async () => {
    mocks.share.mockRejectedValue({ message: 'Share canceled' });
    const { shareNativeBlob } = await import('./native-download');
    await expect(shareNativeBlob(new Blob(['synthetic']), 'hearth.json')).rejects.toMatchObject({
      name: 'AbortError',
    });
    expect(mocks.rmdir).toHaveBeenCalledOnce();
    expect([...mocks.files.keys()]).toEqual(['hearth-exports']);
  });
  it('starts the Android grace period when the chooser closes, even after a long chooser', async () => {
    mocks.platform = 'android';
    let finish!: (value: { activityType: string }) => void;
    mocks.share.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const { shareNativeBlob, cleanupStaleExports, ANDROID_EXPORT_RETENTION_MS } =
      await import('./native-download');
    const pending = shareNativeBlob(new Blob(['synthetic']), 'hearth.pdf');
    await vi.waitFor(() => expect(mocks.share).toHaveBeenCalledOnce());
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    await cleanupStaleExports();
    expect(mocks.rmdir).not.toHaveBeenCalled();
    finish({ activityType: 'test.destination' });
    await pending;
    await cleanupStaleExports();
    expect(mocks.rmdir).not.toHaveBeenCalled();
    const expiryNames = [...mocks.files.keys()].filter((path) => path.includes('/.expires-'));
    expect(expiryNames).toHaveLength(2);
    // A fresh module simulates a restarted app. It must use the persisted expiry.
    vi.resetModules();
    await (await import('./native-download')).cleanupStaleExports();
    expect(mocks.rmdir).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(ANDROID_EXPORT_RETENTION_MS - 1);
    expect(mocks.rmdir).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(mocks.rmdir).toHaveBeenCalledOnce();
  });
  it('does not report an unconfirmed Android result as saved', async () => {
    mocks.platform = 'android';
    mocks.share.mockResolvedValue({ activityType: '' });
    const { shareNativeBlob, ANDROID_EXPORT_RETENTION_MS } = await import('./native-download');
    await expect(shareNativeBlob(new Blob(['synthetic']), 'hearth.pdf')).rejects.toThrow(
      'could not be confirmed',
    );
    expect(mocks.rmdir).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(ANDROID_EXPORT_RETENTION_MS);
    expect(mocks.rmdir).toHaveBeenCalledOnce();
  });
  it('sweeps only expired app export directories after a crash', async () => {
    const old = `hearth-exports/${Date.now() - 600_000}-11111111-1111-1111-1111-111111111111`;
    mocks.files.set(old, 'directory');
    mocks.files.set(`${old}/hearth.json`, 'file');
    mocks.files.set('hearth-exports/other-private-files', 'directory');
    const { cleanupStaleExports } = await import('./native-download');
    await cleanupStaleExports();
    expect(mocks.rmdir).toHaveBeenCalledWith({ path: old, directory: 'CACHE', recursive: true });
    expect(mocks.files.has('hearth-exports/other-private-files')).toBe(true);
  });
  it('never writes outside its cache folder and rejects missing plugins', async () => {
    const { shareNativeBlob } = await import('./native-download');
    await shareNativeBlob(new Blob(['synthetic']), '../../hearth:report.pdf');
    expect(
      mocks.writeFile.mock.calls.every(
        ([options]) =>
          options.directory === 'CACHE' &&
          options.path.startsWith('hearth-exports/') &&
          !options.path.includes('/../'),
      ),
    ).toBe(true);
    mocks.available = false;
    await expect(shareNativeBlob(new Blob(['synthetic']), 'hearth.pdf')).rejects.toThrow(
      'missing its local export plugin',
    );
  });
});
