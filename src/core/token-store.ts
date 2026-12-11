import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { promisify } from 'node:util';
import { BniError } from './errors.js';
import { OperationQueue } from './operation-queue.js';

export interface StoredSession {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  expiresAt: string;
  raw?: Record<string, unknown>;
}

export interface TokenStore {
  get(namespace?: string): Promise<StoredSession | undefined>;
  set(session: StoredSession, namespace?: string): Promise<void>;
  clear(namespace?: string): Promise<void>;
}

const defaultNamespace = 'identity';

export class MemoryTokenStore implements TokenStore {
  private readonly sessions = new Map<string, StoredSession>();

  async get(namespace = defaultNamespace): Promise<StoredSession | undefined> {
    const session = this.sessions.get(namespace);
    return session && structuredClone(session);
  }

  async set(session: StoredSession, namespace = defaultNamespace): Promise<void> {
    this.sessions.set(namespace, structuredClone(session));
  }

  async clear(namespace = defaultNamespace): Promise<void> {
    this.sessions.delete(namespace);
  }
}

const fileOperations = new OperationQueue<string>();

export class FileTokenStore implements TokenStore {
  readonly path: string;

  constructor(path: string) {
    this.path = resolve(path);
  }

  async get(namespace = defaultNamespace): Promise<StoredSession | undefined> {
    const sessions = await this.read();
    return Object.hasOwn(sessions, namespace) ? sessions[namespace] : undefined;
  }

  async set(session: StoredSession, namespace = defaultNamespace): Promise<void> {
    await fileOperations.run(this.path, async () => {
      const sessions = await this.read();
      await this.write({ ...sessions, [namespace]: session });
    });
  }

  async clear(namespace = defaultNamespace): Promise<void> {
    await fileOperations.run(this.path, async () => {
      const sessions = await this.read();
      if (Object.hasOwn(sessions, namespace)) {
        delete sessions[namespace];
        await this.write(sessions);
      }
    });
  }

  private async read(): Promise<Record<string, StoredSession>> {
    try {
      return JSON.parse(await readFile(this.path, 'utf8')) as Record<string, StoredSession>;
    } catch (error) {
      if (hasErrorCode(error, 'ENOENT')) return {};
      if (error instanceof SyntaxError) throw new BniError('The session file contains invalid JSON.');
      throw error;
    }
  }

  private async write(sessions: Record<string, StoredSession>): Promise<void> {
    await mkdir(dirname(this.path), { recursive: true, mode: 0o700 });
    const temporaryPath = `${this.path}.${randomUUID()}.local`;

    // Replace atomically so readers only see complete records with private permissions.
    try {
      await writeFile(temporaryPath, JSON.stringify(sessions), { mode: 0o600, flag: 'wx' });
      await rename(temporaryPath, this.path);
    } finally {
      await rm(temporaryPath, { force: true });
    }
  }
}

const execute = promisify(execFile);

export class MacOSKeychainTokenStore implements TokenStore {
  constructor(public readonly service = 'bni-connect-sdk') {}

  async get(namespace = defaultNamespace): Promise<StoredSession | undefined> {
    const password = await this.security('find-generic-password', namespace, ['-w']);
    if (password === undefined) return undefined;
    try {
      return JSON.parse(password) as StoredSession;
    } catch {
      throw new BniError('The macOS Keychain entry contains invalid session JSON.');
    }
  }

  async set(session: StoredSession, namespace = defaultNamespace): Promise<void> {
    await this.security('add-generic-password', namespace, ['-U', '-w', JSON.stringify(session)]);
  }

  async clear(namespace = defaultNamespace): Promise<void> {
    await this.security('delete-generic-password', namespace);
  }

  private async security(command: string, namespace: string, options: string[] = []): Promise<string | undefined> {
    if (process.platform !== 'darwin') {
      throw new BniError('MacOSKeychainTokenStore requires macOS.');
    }
    try {
      const { stdout } = await execute('/usr/bin/security', [
        command, '-s', this.service, '-a', namespace, ...options,
      ], { encoding: 'utf8' });
      return stdout;
    } catch (error) {
      // security returns 44 for errSecItemNotFound. Exec errors can include the token arguments.
      if (command !== 'add-generic-password' && hasErrorCode(error, 44)) return undefined;
      throw new BniError(`macOS Keychain command ${command} failed.`);
    }
  }
}

function hasErrorCode(error: unknown, code: string | number): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}
