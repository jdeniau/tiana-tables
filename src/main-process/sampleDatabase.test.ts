import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { SAMPLE_DATABASE_CHANNEL } from '../preload/sampleDatabaseChannel';
import { bindIpcMainSampleDatabase } from './sampleDatabase';

const folders = vi.hoisted(() => ({ app: '', userData: '' }));

vi.mock('electron', () => ({
  app: {
    isPackaged: false,
    getAppPath: () => folders.app,
    getPath: () => folders.userData,
  },
}));

/** the handler of the channel, as main binds it */
function copy(): Promise<string> {
  let handler: () => Promise<string> = () => Promise.reject();

  bindIpcMainSampleDatabase({
    handle: (channel: string, listener: () => Promise<string>) => {
      expect(channel).toBe(SAMPLE_DATABASE_CHANNEL.COPY);
      handler = listener;
    },
  } as never);

  return handler();
}

beforeEach(() => {
  folders.app = mkdtempSync(join(tmpdir(), 'sample-app-'));
  folders.userData = mkdtempSync(join(tmpdir(), 'sample-user-'));
  mkdirSync(join(folders.app, 'build/sample'), { recursive: true });
  writeFileSync(join(folders.app, 'build/sample/le-fil.sqlite'), 'shipped');
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the sample database', () => {
  test('is copied beside the configuration, where the user can write it', async () => {
    const file = await copy();

    expect(file).toBe(join(folders.userData, 'le-fil.sqlite'));
    expect(readFileSync(file, 'utf8')).toBe('shipped');
  });

  test('keeps the copy the user already has, and what they changed in it', async () => {
    writeFileSync(join(folders.userData, 'le-fil.sqlite'), 'edited');

    expect(readFileSync(await copy(), 'utf8')).toBe('edited');
  });

  test('says so when the build left no sample to copy', async () => {
    folders.app = mkdtempSync(join(tmpdir(), 'sample-app-'));

    await expect(copy()).rejects.toMatchObject({ code: 'ENOENT' });
  });
});
