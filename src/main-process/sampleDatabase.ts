import { app } from 'electron';
import { constants } from 'node:fs';
import { copyFile } from 'node:fs/promises';
import { join } from 'node:path';
import { SAMPLE_DATABASE_CHANNEL } from '../preload/sampleDatabaseChannel';

/** The file forge.config.ts builds and ships as an extra resource. */
const FILE_NAME = 'le-fil.sqlite';

function bundledPath(): string {
  return app.isPackaged
    ? join(process.resourcesPath, FILE_NAME)
    : join(app.getAppPath(), 'build/sample', FILE_NAME);
}

function isAlreadyThere(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'EEXIST';
}

/**
 * The user's own copy of the sample database, beside the configuration:
 * the shipped file is read-only once installed, and an edit the user made is kept.
 */
async function copy(): Promise<string> {
  const target = join(app.getPath('userData'), FILE_NAME);

  try {
    await copyFile(bundledPath(), target, constants.COPYFILE_EXCL);
  } catch (error) {
    if (!isAlreadyThere(error)) {
      throw error;
    }
  }

  return target;
}

export function bindIpcMainSampleDatabase(ipcMain: Electron.IpcMain): void {
  ipcMain.handle(SAMPLE_DATABASE_CHANNEL.COPY, () => copy());
}
