import { chmod, mkdir, mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { FileTokenStore, MacOSKeychainTokenStore, MemoryTokenStore } from '../../src/index.js';
import type { StoredSession } from '../../src/index.js';

const { execFile } = vi.hoisted(() => ({ execFile: vi.fn() }));
vi.mock('node:child_process', async () => {
  const { promisify } = await import('node:util');
  Object.defineProperty(execFile, promisify.custom, {
    value: (...args: unknown[]) => execFile(...args),
  });
  return { execFile };
});

const fixture: StoredSession = {
  accessToken: 'fixture-access',
  refreshToken: 'fixture-refresh',
  expiresIn: 7199,
  expiresAt: '2030-01-01T00:00:00.000Z',
};

describe('MemoryTokenStore', () => {
  it('round-trips cloned sessions and clears only the requested namespace', async () => {
    const store = new MemoryTokenStore();
    const session = { ...fixture };
    await store.set(session);
    await store.set({ ...fixture, accessToken: 'fixture-visitor' }, 'visitor');

    session.accessToken = 'fixture-mutated';
    expect(await store.get()).toEqual(fixture);
    const fromStore = await store.get();
    fromStore!.accessToken = 'fixture-mutated-again';
    expect(await store.get()).toEqual(fixture);

    await store.clear();
    expect(await store.get()).toBeUndefined();
    expect(await store.get('visitor')).toMatchObject({ accessToken: 'fixture-visitor' });
  });
});

describe('FileTokenStore', () => {
  it('reopens persisted sessions and writes with 0600 permissions', async () => {
    const root = join(process.cwd(), '.test-artifacts.local');
    await mkdir(root, { recursive: true });
    const directory = await mkdtemp(join(root, 'tokens-'));
    const path = join(directory, 'sessions.json');
    try {
      const first = new FileTokenStore(path);
      const second = new FileTokenStore(path);
      expect(await first.get()).toBeUndefined();

      await Promise.all([first.set(fixture), second.set({ ...fixture, accessToken: 'fixture-visitor' }, 'visitor')]);
      expect(await second.get()).toEqual(fixture);
      expect(await first.get('visitor')).toMatchObject({ accessToken: 'fixture-visitor' });
      expect((await stat(path)).mode & 0o777).toBe(0o600);

      await chmod(path, 0o644);
      await first.clear();
      expect(await second.get()).toBeUndefined();
      expect(await second.get('visitor')).toMatchObject({ accessToken: 'fixture-visitor' });
      expect(await readFile(path, 'utf8')).not.toContain('"identity"');
      expect((await stat(path)).mode & 0o777).toBe(0o600);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});

describe('MacOSKeychainTokenStore', () => {
  it.runIf(process.platform === 'darwin')('uses service and namespace with the macOS security commands', async () => {
    execFile
      .mockResolvedValueOnce({ stdout: '' })
      .mockResolvedValueOnce({ stdout: JSON.stringify(fixture) })
      .mockResolvedValueOnce({ stdout: '' })
      .mockRejectedValueOnce(Object.assign(new Error('fixture absent'), { code: 44 }));

    const store = new MacOSKeychainTokenStore('fixture-sdk');
    await store.set(fixture, 'visitor');
    await expect(store.get('visitor')).resolves.toEqual(fixture);
    await store.clear('visitor');
    await expect(store.get('visitor')).resolves.toBeUndefined();

    expect(execFile.mock.calls.map(([command, args]) => [command, args])).toEqual([
      ['/usr/bin/security', ['add-generic-password', '-s', 'fixture-sdk', '-a', 'visitor', '-U', '-w', JSON.stringify(fixture)]],
      ['/usr/bin/security', ['find-generic-password', '-s', 'fixture-sdk', '-a', 'visitor', '-w']],
      ['/usr/bin/security', ['delete-generic-password', '-s', 'fixture-sdk', '-a', 'visitor']],
      ['/usr/bin/security', ['find-generic-password', '-s', 'fixture-sdk', '-a', 'visitor', '-w']],
    ]);
  });
});
