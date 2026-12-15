import { BrowserWindow, app, dialog, safeStorage } from 'electron';
import { existsSync, readFileSync, renameSync, statSync } from 'node:fs';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { sync as writeFileAtomicSync } from 'write-file-atomic';
import { changeLanguage as changeI18nLanguage } from '../i18n';
import { CONFIGURATION_CHANNEL } from '../preload/configurationChannel';
import { DatabaseEngine } from '../sql/engine';
import { DateDisplay } from './dateDisplay';
import { DEFAULT_LOCALE } from './locale';
import { PANEL } from './panels';
import { DEFAULT_THEME } from './themes';
import { Configuration } from './type';
import { QuitToFixConfigurationError } from './unreadableConfiguration';
import {
  addConnectionToConfig,
  bindIpcMain,
  changeLanguage,
  changeTheme,
  deleteConnection,
  editConnection,
  getConfiguration,
  setActiveDatabase,
  setActivePathKey,
  setActiveTable,
  setColumnWidth,
  setColumnsDisplayAfter,
  setDateDisplay,
  setOpenTables,
  setPanelSize,
  setTableFilter,
  setTableSorting,
  testables,
} from '.';

const { getBaseConfig, resetConfiguration } = testables;

vi.mock('node:path', () => ({
  dirname: (path: string) => path.substring(0, path.lastIndexOf('/')),
  resolve: (a: string, b: string) => `${a}/${b}`,
}));

vi.mock('node:fs', () => ({
  existsSync: vi.fn(),
  readFileSync: vi.fn(),
  mkdirSync: vi.fn().mockReturnValue(true),
  renameSync: vi.fn(),
  statSync: vi.fn(),
}));

vi.mock('write-file-atomic', () => ({ sync: vi.fn() }));

const mockExistsSync = vi.mocked(existsSync);
const mockReadFileSync = vi.mocked(readFileSync);
const mockWriteFile = vi.mocked(writeFileAtomicSync);
const mockRenameSync = vi.mocked(renameSync);
const mockStatSync = vi.mocked(statSync);

const CONFIGURATION_PATH = 'userData/config/config.json';
const PREVIOUS_CONFIGURATION_PATH = 'userData/config/config.previous.json';

/** What was written to `config.json` itself, loading saving `config.previous.json` too. */
function configurationWrites(): Array<string> {
  return mockWriteFile.mock.calls
    .filter(([path]) => path === CONFIGURATION_PATH)
    .map(([, content]) => String(content));
}

function resetAllMocks(): void {
  vi.resetModules();
  mockExistsSync.mockReset();
  mockReadFileSync.mockReset();
  mockWriteFile.mockReset();
  mockRenameSync.mockReset();
  mockStatSync.mockReset();
  vi.mocked(dialog.showErrorBox).mockReset();
  vi.mocked(dialog.showMessageBoxSync).mockReset();
  vi.mocked(app.exit).mockReset();

  resetConfiguration();
}

vi.mock('../i18n', () => {
  const t = (key: string, values?: Record<string, unknown>): string =>
    values ? `${key} ${JSON.stringify(values)}` : key;

  return {
    t,
    // the language a dialog is shown in, then the key
    getFixedT: vi.fn(
      (language: string) => (key: string, values?: Record<string, unknown>) =>
        `[${language}] ${t(key, values)}`
    ),
    changeLanguage: vi.fn(),
  };
});

vi.mock('electron', () => ({
  safeStorage: {
    encryptStringAsync: vi.fn((s: string) =>
      Promise.resolve(Buffer.from(`encrypted-${s}`))
    ),
    decryptStringAsync: vi.fn((b: Buffer) =>
      Promise.resolve({
        result: b.toString().substring(10),
        shouldReEncrypt: false,
      })
    ),
    isAsyncEncryptionAvailable: vi.fn(() => Promise.resolve(true)),
    getSelectedStorageBackend: vi.fn(() => 'gnome_libsecret'),
  },
  BrowserWindow: { fromWebContents: vi.fn() },
  dialog: {
    showOpenDialog: vi.fn(),
    showErrorBox: vi.fn(),
    showMessageBox: vi.fn(() => Promise.resolve({ response: 0 })),
    showMessageBoxSync: vi.fn(),
  },
  app: {
    getPath: vi.fn((s: string) => s),
    exit: vi.fn(),
  },
}));

function mockExistingConfig(
  config: Configuration = {
    version: 1,
    theme: DEFAULT_THEME.name,
    locale: DEFAULT_LOCALE,

    connections: {
      // @ts-expect-error -- a configuration file names no engine, `loadConfiguration` decides it
      local: {
        name: 'local',
        host: 'localhost',
        user: 'root',
        port: 3306,
        password: Buffer.from('encrypted-password').toString('base64'),
        slug: 'local',
      },
      // @ts-expect-error -- a configuration file names no engine, `loadConfiguration` decides it
      prod: {
        name: 'prod',
        host: 'prod',
        user: 'root',
        port: 3306,
        password: Buffer.from('encrypted-password').toString('base64'),
        slug: 'prod',
      },
    },
  }
): void {
  mockExistsSync.mockReturnValue(true);
  mockReadFileSync.mockReturnValue(JSON.stringify(config));
}

afterEach(() => {
  resetAllMocks();
});

describe('read configuration from file', () => {
  test('empty file', () => {
    mockExistsSync.mockReturnValue(false);

    expect(getConfiguration()).toStrictEqual(getBaseConfig());
    expect(mockReadFileSync).not.toHaveBeenCalled();
    // a first launch: nothing to recover, nothing to keep
    expect(dialog.showMessageBoxSync).not.toHaveBeenCalled();
    expect(mockWriteFile).not.toHaveBeenCalled();
  });

  test('a readable file is kept as the version to restore', () => {
    mockExistsSync.mockReturnValue(true);
    mockReadFileSync.mockReturnValue('{ "version": 1, "connections": {} }');

    getConfiguration();

    expect(mockWriteFile).toHaveBeenCalledWith(
      PREVIOUS_CONFIGURATION_PATH,
      '{ "version": 1, "connections": {} }'
    );
  });

  test('existing file without connexion key', () => {
    mockExistsSync.mockReturnValue(true);
    mockReadFileSync.mockReturnValue('{}');

    expect(getConfiguration()).toStrictEqual({
      connections: {},
    });

    expect(mockReadFileSync).toHaveBeenCalledOnce();
  });

  test('existing file without connexion', () => {
    mockExistsSync.mockReturnValue(true);
    mockReadFileSync.mockReturnValue('{ "version": 1, "connections": {}}');

    expect(getConfiguration()).toStrictEqual({
      version: 1,
      connections: {},
    });

    expect(mockReadFileSync).toHaveBeenCalledOnce();
  });

  test('a port stored as text is read as the number it is', () => {
    mockExistingConfig({
      version: 1,
      theme: DEFAULT_THEME.name,
      locale: DEFAULT_LOCALE,
      connections: {
        local: {
          name: 'local',
          engine: DatabaseEngine.MySQL,
          host: 'localhost',
          user: 'root',
          // @ts-expect-error -- what the form wrote before it had a number field
          port: '3307',
          password: Buffer.from('encrypted-password').toString('base64'),
          slug: 'local',
        },
      },
    });

    expect(getConfiguration().connections.local).toMatchObject({ port: 3307 });
  });

  test('existing file with connexions', () => {
    mockExistingConfig();

    // the passwords come back as the file holds them: decrypting is the job of whoever opens a connection
    // the engine is the one thing added on the way in: no file names one yet
    expect(getConfiguration()).toStrictEqual({
      version: 1,
      theme: DEFAULT_THEME.name,
      locale: DEFAULT_LOCALE,
      connections: {
        local: {
          name: 'local',
          host: 'localhost',
          user: 'root',
          port: 3306,
          password: Buffer.from('encrypted-password').toString('base64'),
          slug: 'local',
          engine: DatabaseEngine.MySQL,
        },
        prod: {
          name: 'prod',
          host: 'prod',
          user: 'root',
          port: 3306,
          password: Buffer.from('encrypted-password').toString('base64'),
          slug: 'prod',
          engine: DatabaseEngine.MySQL,
        },
      },
    });
  });
});

describe('add connection to config', () => {
  test('empty file', async () => {
    mockExistsSync.mockReturnValue(false);
    await addConnectionToConfig({
      name: 'local',
      engine: DatabaseEngine.MySQL,
      host: 'localhost',
      user: 'root',
      port: 3306,
      password: 'password',
    });

    expect(mockWriteFile).toHaveBeenCalledWith(
      'userData/config/config.json',
      JSON.stringify(
        {
          version: 1,
          theme: DEFAULT_THEME.name,
          locale: DEFAULT_LOCALE,
          connections: {
            local: {
              name: 'local',
              engine: DatabaseEngine.MySQL,
              host: 'localhost',
              user: 'root',
              port: 3306,
              password: Buffer.from('encrypted-password').toString('base64'),
              slug: 'local',
            },
          },
        },
        null,
        2
      )
    );
  });

  test('existing file', async () => {
    const config = {
      version: 1,
      connections: {
        local: {
          name: 'local',
          host: 'localhost',
          user: 'root',
          port: 3306,
          password: Buffer.from('encrypted-password').toString('base64'),
        },
        prod: {
          name: 'prod',
          host: 'prod',
          user: 'root',
          port: 3306,
          password: Buffer.from('encrypted-password').toString('base64'),
        },
      },
    };

    mockExistsSync.mockReturnValue(true);
    mockReadFileSync.mockReturnValue(JSON.stringify(config));

    await addConnectionToConfig({
      name: 'test',
      engine: DatabaseEngine.MySQL,
      host: 'test',
      port: 3306,
      user: 'root',
      password: 'password',
    });

    expect(mockWriteFile).toHaveBeenCalledWith(
      'userData/config/config.json',
      JSON.stringify(
        {
          version: 1,
          connections: {
            local: {
              name: 'local',
              host: 'localhost',
              user: 'root',
              port: 3306,
              password: Buffer.from('encrypted-password').toString('base64'),
              engine: DatabaseEngine.MySQL,
            },
            prod: {
              name: 'prod',
              host: 'prod',
              user: 'root',
              port: 3306,
              password: Buffer.from('encrypted-password').toString('base64'),
              engine: DatabaseEngine.MySQL,
            },
            test: {
              name: 'test',
              engine: DatabaseEngine.MySQL,
              host: 'test',
              port: 3306,
              user: 'root',
              password: Buffer.from('encrypted-password').toString('base64'),
              slug: 'test',
            },
          },
        },
        null,
        2
      )
    );

    expect(mockReadFileSync).toHaveBeenCalledOnce();
  });

  test('a name that slugifies like an existing one is suffixed', async () => {
    mockExistingConfig();

    const configuration = await addConnectionToConfig({
      name: 'LOCAL',
      engine: DatabaseEngine.MySQL,
      host: 'elsewhere',
      user: 'root',
      port: 3306,
      password: 'password',
    });

    // the connection already there is untouched
    expect(configuration.connections.local).toMatchObject({
      host: 'localhost',
    });
    expect(configuration.connections['local-2']).toMatchObject({
      name: 'LOCAL',
      host: 'elsewhere',
      slug: 'local-2',
    });
  });
});

describe('set theme', () => {
  test('set theme', async () => {
    mockExistsSync.mockReturnValue(false);

    await changeTheme('test');

    expect(mockWriteFile).toHaveBeenCalledWith(
      'userData/config/config.json',
      JSON.stringify(
        {
          version: 1,
          theme: 'test',
          locale: DEFAULT_LOCALE,
          connections: {},
        },
        null,
        2
      )
    );
  });

  test('existing file', async () => {
    const config = {
      version: 1,
      connections: {
        local: {
          name: 'local',
          host: 'localhost',
          port: 3306,
          password: Buffer.from('encrypted-password').toString('base64'),
        },
        prod: {
          name: 'prod',
          host: 'prod',
          port: 3306,
          password: Buffer.from('encrypted-password').toString('base64'),
        },
      },
    };

    mockExistsSync.mockReturnValue(true);
    mockReadFileSync.mockReturnValue(JSON.stringify(config));

    await changeTheme('test');

    expect(mockWriteFile).toHaveBeenCalledWith(
      'userData/config/config.json',
      JSON.stringify(
        {
          version: 1,
          connections: {
            local: {
              name: 'local',
              host: 'localhost',
              port: 3306,
              password: Buffer.from('encrypted-password').toString('base64'),
              engine: DatabaseEngine.MySQL,
            },
            prod: {
              name: 'prod',
              host: 'prod',
              port: 3306,
              password: Buffer.from('encrypted-password').toString('base64'),
              engine: DatabaseEngine.MySQL,
            },
          },
          theme: 'test',
        },
        null,
        2
      )
    );

    expect(mockReadFileSync).toHaveBeenCalledOnce();
  });
});

describe('language', () => {
  test('change language', async () => {
    mockExistsSync.mockReturnValue(false);

    const newConfiguration = await changeLanguage('fr');

    expect(newConfiguration.locale).toBe('fr');

    expect(mockWriteFile).toHaveBeenCalledWith(
      'userData/config/config.json',
      JSON.stringify(
        {
          version: 1,
          theme: DEFAULT_THEME.name,
          locale: 'fr',
          connections: {},
        },
        null,
        2
      )
    );
  });

  // the main process's menu and dialogs follow the app's language
  test('translates the main process', async () => {
    mockExistsSync.mockReturnValue(false);

    await changeLanguage('fr');

    expect(changeI18nLanguage).toHaveBeenCalledWith('fr');
  });
});

describe('set connection appState', async () => {
  test('empty file', async () => {
    mockExistsSync.mockReturnValue(false);

    await setActiveDatabase('test', 'db');

    expect(configurationWrites()).toStrictEqual([]);
  });

  test('existing file, non-existing connection', async () => {
    mockExistingConfig();

    await setActiveDatabase('inexistant', 'db');

    expect(configurationWrites()).toStrictEqual([]);

    expect(mockReadFileSync).toHaveBeenCalledOnce();
  });

  test('existing file, set activeDatabase', async () => {
    mockExistingConfig({
      version: 1,
      theme: DEFAULT_THEME.name,
      locale: DEFAULT_LOCALE,

      connections: {
        // @ts-expect-error -- a configuration file names no engine, `loadConfiguration` decides it
        local: {
          name: 'local',
          host: 'localhost',
          user: 'root',
          port: 3306,
          password: Buffer.from('encrypted-password').toString('base64'),
          slug: 'local',
        },
        // @ts-expect-error -- a configuration file names no engine, `loadConfiguration` decides it
        prod: {
          name: 'prod',
          host: 'prod',
          user: 'root',
          port: 3306,
          password: Buffer.from('encrypted-password').toString('base64'),
          slug: 'prod',
          appState: {
            activeDatabase: 'db',
            configByDatabase: {},
          },
        },
      },
    });

    await setActiveDatabase('prod', 'db');

    expect(mockWriteFile).toHaveBeenCalledWith(
      'userData/config/config.json',
      JSON.stringify(
        {
          version: 1,
          theme: DEFAULT_THEME.name,
          locale: DEFAULT_LOCALE,
          connections: {
            local: {
              name: 'local',
              host: 'localhost',
              user: 'root',
              port: 3306,
              password: Buffer.from('encrypted-password').toString('base64'),
              slug: 'local',
              engine: DatabaseEngine.MySQL,
            },
            prod: {
              name: 'prod',
              host: 'prod',
              user: 'root',
              port: 3306,
              password: Buffer.from('encrypted-password').toString('base64'),
              slug: 'prod',
              appState: {
                activeDatabase: 'db',
                configByDatabase: {},
              },
              engine: DatabaseEngine.MySQL,
            },
          },
        },
        null,
        2
      )
    );

    expect(mockReadFileSync).toHaveBeenCalledOnce();
  });

  test('existing file, set activeTable', async () => {
    mockExistingConfig();

    await setActiveDatabase('prod', 'db');
    await setActiveTable('prod', 'db', 'table');
    await setActiveTable('prod', 'db2', 'table2');

    expect(mockWriteFile).toHaveBeenCalledWith(
      'userData/config/config.json',
      JSON.stringify(
        {
          version: 1,
          theme: DEFAULT_THEME.name,
          locale: DEFAULT_LOCALE,
          connections: {
            local: {
              name: 'local',
              host: 'localhost',
              user: 'root',
              port: 3306,
              password: Buffer.from('encrypted-password').toString('base64'),
              slug: 'local',
              engine: DatabaseEngine.MySQL,
            },
            prod: {
              name: 'prod',
              host: 'prod',
              user: 'root',
              port: 3306,
              password: Buffer.from('encrypted-password').toString('base64'),
              slug: 'prod',
              engine: DatabaseEngine.MySQL,
              appState: {
                activeDatabase: 'db',
                configByDatabase: {
                  db: {
                    activeTable: 'table',
                    tables: {},
                  },
                  db2: {
                    activeTable: 'table2',
                    tables: {},
                  },
                },
              },
            },
          },
        },
        null,
        2
      )
    );
  });

  test('existing file, memorise tabs then close the last one', async () => {
    mockExistingConfig();

    await setActiveDatabase('prod', 'db');
    await setOpenTables('prod', 'db', ['users', 'orders']);
    await setActiveTable('prod', 'db', 'orders');

    expect(
      getConfiguration().connections.prod?.appState?.configByDatabase.db
    ).toEqual({
      activeTable: 'orders',
      openTables: ['users', 'orders'],
      tables: {},
    });

    // the last tab was closed: the database page has nothing to reopen
    await setOpenTables('prod', 'db', []);
    await setActiveTable('prod', 'db', null);

    expect(
      getConfiguration().connections.prod?.appState?.configByDatabase.db
    ).toEqual({
      activeTable: '',
      openTables: [],
      tables: {},
    });
  });

  test('setActiveTable with appState but no configByDatabase', async () => {
    mockExistingConfig({
      version: 1,
      theme: DEFAULT_THEME.name,
      locale: DEFAULT_LOCALE,

      connections: {
        prod: {
          name: 'prod',
          host: 'prod',
          user: 'root',
          port: 3306,
          password: Buffer.from('encrypted-password').toString('base64'),
          slug: 'prod',
          // @ts-expect-error -- testing edge case with existing configuration
          appState: {
            activeDatabase: 'ticketing',
          },
        },
      },
    });

    await setActiveDatabase('prod', 'db');
    await setActiveTable('prod', 'db', 'table');

    expect(mockWriteFile).toHaveBeenCalledWith(
      'userData/config/config.json',
      JSON.stringify(
        {
          version: 1,
          theme: DEFAULT_THEME.name,
          locale: DEFAULT_LOCALE,
          connections: {
            prod: {
              name: 'prod',
              host: 'prod',
              user: 'root',
              port: 3306,
              password: Buffer.from('encrypted-password').toString('base64'),
              slug: 'prod',
              appState: {
                activeDatabase: 'db',
                configByDatabase: {
                  db: {
                    activeTable: 'table',
                    tables: {},
                  },
                },
              },
              engine: DatabaseEngine.MySQL,
            },
          },
        },
        null,
        2
      )
    );
  });
});

describe('setActivePathKey', () => {
  test('stores the page of the database, beside its active table', () => {
    mockExistingConfig();

    setActiveTable('prod', 'db', 'users');
    setActivePathKey('prod', 'db', 'Sql');

    expect(
      getConfiguration().connections.prod?.appState?.configByDatabase.db
    ).toEqual({ activeTable: 'users', activePathKey: 'Sql', tables: {} });
  });

  test('ignores a connection that is not in the configuration', () => {
    mockExistingConfig();

    setActivePathKey('inexistant', 'db', 'Sql');

    expect(configurationWrites()).toStrictEqual([]);
  });
});

describe('setTableFilter', () => {
  test('leaves the column order of the table alone', () => {
    mockExistingConfig();

    setColumnsDisplayAfter('prod', 'db', 'sometable', {
      lastname: 'firstname',
    });
    setTableFilter('prod', 'db', 'sometable', 'id = 1');

    expect(writtenTableConfig('sometable')).toEqual({
      currentFilter: 'id = 1',
      filterHistory: ['id = 1'],
      displayAfterByColumn: { lastname: 'firstname' },
    });
  });

  test('with basic configuration', async () => {
    mockExistingConfig();

    await setTableFilter('prod', 'db', 'sometable', 'id = 1');

    expect(mockWriteFile).toHaveBeenCalledWith(
      'userData/config/config.json',
      JSON.stringify(
        {
          version: 1,
          theme: DEFAULT_THEME.name,
          locale: DEFAULT_LOCALE,

          connections: {
            local: {
              name: 'local',
              host: 'localhost',
              user: 'root',
              port: 3306,
              password: Buffer.from('encrypted-password').toString('base64'),
              slug: 'local',
              engine: DatabaseEngine.MySQL,
            },
            prod: {
              name: 'prod',
              host: 'prod',
              user: 'root',
              port: 3306,
              password: Buffer.from('encrypted-password').toString('base64'),
              slug: 'prod',
              engine: DatabaseEngine.MySQL,
              appState: {
                activeDatabase: '',
                configByDatabase: {
                  db: {
                    activeTable: '',
                    tables: {
                      sometable: {
                        currentFilter: 'id = 1',
                        filterHistory: ['id = 1'],
                      },
                    },
                  },
                },
              },
            },
          },
        },
        null,
        2
      )
    );
  });

  test('accumulates the filters used, most recent first', () => {
    mockExistingConfig();

    setTableFilter('prod', 'db', 'sometable', 'id = 1');
    setTableFilter('prod', 'db', 'sometable', 'id = 2');
    setTableFilter('prod', 'db', 'sometable', 'id = 1');

    // clearing the filter is a state of the table, not a filter to remember
    const history = setTableFilter('prod', 'db', 'sometable', '');

    expect(history).toEqual(['id = 1', 'id = 2']);

    const written = JSON.parse(String(mockWriteFile.mock.lastCall?.[1]));

    expect(
      written.connections.prod.appState.configByDatabase.db.tables.sometable
    ).toEqual({
      currentFilter: '',
      filterHistory: ['id = 1', 'id = 2'],
    });
  });
});

/** the config of one table of `db`, as the last write left it on disk */
function writtenTableConfig(tableName: string) {
  const written = JSON.parse(
    mockWriteFile.mock.calls.at(-1)?.[1] as string
  ) as Configuration;

  return written.connections.prod.appState?.configByDatabase.db.tables[
    tableName
  ];
}

describe('setColumnsDisplayAfter', () => {
  test('records the column a column is displayed after', () => {
    mockExistingConfig();

    setColumnsDisplayAfter('prod', 'db', 'sometable', {
      lastname: 'firstname',
    });

    expect(writtenTableConfig('sometable')).toEqual({
      displayAfterByColumn: { lastname: 'firstname' },
    });
  });

  test('adds to what was already recorded', () => {
    mockExistingConfig();

    setColumnsDisplayAfter('prod', 'db', 'sometable', {
      lastname: 'firstname',
    });
    setColumnsDisplayAfter('prod', 'db', 'sometable', { email: 'id' });

    expect(writtenTableConfig('sometable')).toEqual({
      displayAfterByColumn: { lastname: 'firstname', email: 'id' },
    });
  });

  test('forgets a column put back in its place', () => {
    mockExistingConfig();

    setColumnsDisplayAfter('prod', 'db', 'sometable', {
      lastname: 'firstname',
    });
    setColumnsDisplayAfter('prod', 'db', 'sometable', { lastname: null });

    expect(writtenTableConfig('sometable')).toEqual({
      displayAfterByColumn: {},
    });
  });

  test('writes the anchors a dragged column changes in one go', () => {
    mockExistingConfig();

    setColumnsDisplayAfter('prod', 'db', 'sometable', {
      lastname: 'id',
      email: 'lastname',
    });
    setColumnsDisplayAfter('prod', 'db', 'sometable', {
      email: 'id',
      lastname: null,
      firstname: 'email',
    });

    expect(configurationWrites()).toHaveLength(2);
    expect(writtenTableConfig('sometable')).toEqual({
      displayAfterByColumn: { email: 'id', firstname: 'email' },
    });
  });

  test('answers the anchors of the table once written', () => {
    mockExistingConfig();

    setColumnsDisplayAfter('prod', 'db', 'sometable', { lastname: 'id' });

    expect(
      setColumnsDisplayAfter('prod', 'db', 'sometable', { email: 'lastname' })
    ).toEqual({ lastname: 'id', email: 'lastname' });
  });

  test('leaves the filter of the table alone', () => {
    mockExistingConfig();

    setTableFilter('prod', 'db', 'sometable', 'id = 1');
    setColumnsDisplayAfter('prod', 'db', 'sometable', {
      lastname: 'firstname',
    });

    expect(writtenTableConfig('sometable')).toEqual({
      currentFilter: 'id = 1',
      filterHistory: ['id = 1'],
      displayAfterByColumn: { lastname: 'firstname' },
    });
  });

  test('leaves the other tables alone', () => {
    mockExistingConfig();

    setColumnsDisplayAfter('prod', 'db', 'sometable', {
      lastname: 'firstname',
    });
    setColumnsDisplayAfter('prod', 'db', 'othertable', { email: 'id' });

    expect(writtenTableConfig('sometable')).toEqual({
      displayAfterByColumn: { lastname: 'firstname' },
    });
  });
});

describe('setTableSorting', () => {
  test('replaces the columns the table is sorted on', () => {
    mockExistingConfig();

    setTableSorting('prod', 'db', 'sometable', [{ id: 'email', desc: false }]);
    setTableSorting('prod', 'db', 'sometable', [
      { id: 'lastname', desc: true },
      { id: 'id', desc: false },
    ]);

    expect(writtenTableConfig('sometable')).toEqual({
      sorting: [
        { id: 'lastname', desc: true },
        { id: 'id', desc: false },
      ],
    });
  });

  test('leaves the filter and the column widths of the table alone', () => {
    mockExistingConfig();

    setTableFilter('prod', 'db', 'sometable', 'id = 1');
    setColumnWidth('prod', 'db', 'sometable', 'lastname', 320);
    setTableSorting('prod', 'db', 'sometable', []);

    expect(writtenTableConfig('sometable')).toEqual({
      currentFilter: 'id = 1',
      filterHistory: ['id = 1'],
      columnWidthByColumn: { lastname: 320 },
      sorting: [],
    });
  });
});

describe('setColumnWidth', () => {
  test('records the width a column was dragged to', () => {
    mockExistingConfig();

    setColumnWidth('prod', 'db', 'sometable', 'lastname', 320);

    expect(writtenTableConfig('sometable')).toEqual({
      columnWidthByColumn: { lastname: 320 },
    });
  });

  test('adds to what was already recorded, and replaces its own', () => {
    mockExistingConfig();

    setColumnWidth('prod', 'db', 'sometable', 'lastname', 320);
    setColumnWidth('prod', 'db', 'sometable', 'email', 240);
    setColumnWidth('prod', 'db', 'sometable', 'lastname', 180);

    expect(writtenTableConfig('sometable')).toEqual({
      columnWidthByColumn: { lastname: 180, email: 240 },
    });
  });

  test('leaves the filter and the column order of the table alone', () => {
    mockExistingConfig();

    setTableFilter('prod', 'db', 'sometable', 'id = 1');
    setColumnsDisplayAfter('prod', 'db', 'sometable', {
      lastname: 'firstname',
    });
    setColumnWidth('prod', 'db', 'sometable', 'lastname', 320);

    expect(writtenTableConfig('sometable')).toEqual({
      currentFilter: 'id = 1',
      filterHistory: ['id = 1'],
      displayAfterByColumn: { lastname: 'firstname' },
      columnWidthByColumn: { lastname: 320 },
    });
  });

  test('leaves the other tables alone', () => {
    mockExistingConfig();

    setColumnWidth('prod', 'db', 'sometable', 'lastname', 320);
    setColumnWidth('prod', 'db', 'othertable', 'email', 240);

    expect(writtenTableConfig('sometable')).toEqual({
      columnWidthByColumn: { lastname: 320 },
    });
  });
});

/** two names that slugify the same, as they end up stored */
const twoNamesOneSlug = {
  version: 1,
  theme: DEFAULT_THEME.name,
  locale: DEFAULT_LOCALE,
  connections: {
    // @ts-expect-error -- a configuration file names no engine, `loadConfiguration` decides it
    'docker-dev': {
      name: 'docker (dev)',
      host: 'localhost',
      user: 'root',
      port: 13306,
      password: Buffer.from('encrypted-password').toString('base64'),
      slug: 'docker-dev',
    },
    // @ts-expect-error -- a configuration file names no engine, `loadConfiguration` decides it
    'docker-dev-2': {
      name: 'Docker-Dev',
      host: 'localhost',
      user: 'root',
      port: 13307,
      password: Buffer.from('encrypted-password').toString('base64'),
      slug: 'docker-dev-2',
    },
  },
} satisfies Configuration;

describe('edit', () => {
  test('edit connexion', async () => {
    mockExistingConfig();

    const configuration = await editConnection('prod', {
      name: 'prod',
      engine: DatabaseEngine.MySQL,
      host: 'prod2',
      user: 'root2',
      port: 3306,
      password: 'password',
    });

    expect(configuration.connections.prod).toMatchObject({ host: 'prod2' });

    expect(mockWriteFile).toHaveBeenCalledWith(
      'userData/config/config.json',
      JSON.stringify(
        {
          version: 1,
          theme: DEFAULT_THEME.name,
          locale: DEFAULT_LOCALE,
          connections: {
            local: {
              name: 'local',
              host: 'localhost',
              user: 'root',
              port: 3306,
              password: Buffer.from('encrypted-password').toString('base64'),
              slug: 'local',
              engine: DatabaseEngine.MySQL,
            },
            prod: {
              name: 'prod',
              engine: DatabaseEngine.MySQL,
              host: 'prod2',
              user: 'root2',
              port: 3306,
              password: Buffer.from('encrypted-password').toString('base64'),
              slug: 'prod',
            },
          },
        },
        null,
        2
      )
    );

    expect(mockReadFileSync).toHaveBeenCalledOnce();
  });

  test('rename connexion', async () => {
    mockExistingConfig();

    const configuration = await editConnection('local', {
      name: 'my new local connection',
      engine: DatabaseEngine.MySQL,
      host: 'local2',
      user: 'root2',
      port: 3306,
      password: 'password',
    });

    expect(Object.keys(configuration.connections)).toEqual([
      'prod',
      'my-new-local-connection',
    ]);
    expect(configuration.connections.local).toBeUndefined();
    expect(configuration.connections['my-new-local-connection']).toMatchObject({
      host: 'local2',
    });

    expect(mockWriteFile).toHaveBeenCalledWith(
      'userData/config/config.json',
      JSON.stringify(
        {
          version: 1,
          theme: DEFAULT_THEME.name,
          locale: DEFAULT_LOCALE,
          connections: {
            prod: {
              name: 'prod',
              host: 'prod',
              user: 'root',
              port: 3306,
              password: Buffer.from('encrypted-password').toString('base64'),
              slug: 'prod',
              engine: DatabaseEngine.MySQL,
            },
            'my-new-local-connection': {
              name: 'my new local connection',
              engine: DatabaseEngine.MySQL,
              host: 'local2',
              user: 'root2',
              port: 3306,
              password: Buffer.from('encrypted-password').toString('base64'),
              slug: 'my-new-local-connection',
            },
          },
        },
        null,
        2
      )
    );

    expect(mockReadFileSync).toHaveBeenCalledOnce();
  });

  test('renaming onto the name of another connection suffixes the slug', async () => {
    mockExistingConfig();

    const configuration = await editConnection('prod', {
      name: 'Local',
      engine: DatabaseEngine.MySQL,
      host: 'prod',
      user: 'root',
      port: 3306,
      password: 'password',
    });

    // the connection that already held `local` is still there
    expect(configuration.connections.local.name).toBe('local');
    expect(configuration.connections.prod).toBeUndefined();
    expect(configuration.connections['local-2']).toMatchObject({
      name: 'Local',
      slug: 'local-2',
    });
  });

  test('a suffixed connection edited without a rename keeps its slug', async () => {
    // @ts-expect-error -- a configuration file names no engine, `loadConfiguration` decides it
    mockExistingConfig(twoNamesOneSlug);

    const configuration = await editConnection('docker-dev-2', {
      name: 'Docker-Dev',
      engine: DatabaseEngine.MySQL,
      host: 'localhost',
      user: 'root',
      port: 13308,
      password: 'password',
    });

    expect(Object.keys(configuration.connections)).toEqual([
      'docker-dev',
      'docker-dev-2',
    ]);
    expect(configuration.connections['docker-dev-2']).toMatchObject({
      port: 13308,
    });
  });

  test('a group is saved, and an edit without one removes it from the file', async () => {
    mockExistingConfig();
    const local = {
      name: 'local',
      engine: DatabaseEngine.MySQL as const,
      host: 'localhost',
      user: 'root',
      port: 3306,
      password: '',
    };
    const lastWrittenLocal = () =>
      (
        JSON.parse(
          String(vi.mocked(mockWriteFile).mock.lastCall?.[1])
        ) as Configuration
      ).connections.local;

    await editConnection('local', { ...local, group: 'Client A' });
    expect(lastWrittenLocal().group).toBe('Client A');

    await editConnection('local', { ...local, group: undefined });
    expect(lastWrittenLocal()).not.toHaveProperty('group');
  });
});

describe('a connection to a file', () => {
  const notes = {
    name: 'notes',
    engine: DatabaseEngine.SQLite as const,
    file: '/data/notes.db',
  };

  test('is stored with its file, and no password to encrypt', async () => {
    mockExistsSync.mockReturnValue(false);

    await addConnectionToConfig(notes);

    expect(
      (JSON.parse(configurationWrites()[0]) as Configuration).connections
    ).toStrictEqual({ notes: { ...notes, slug: 'notes' } });
    expect(safeStorage.encryptStringAsync).not.toHaveBeenCalled();
  });

  test('is read back as it was stored, with no port', () => {
    mockExistingConfig({
      version: 1,
      theme: DEFAULT_THEME.name,
      locale: DEFAULT_LOCALE,
      connections: { notes: { ...notes, slug: 'notes' } },
    });

    expect(getConfiguration().connections.notes).toStrictEqual({
      ...notes,
      slug: 'notes',
    });
  });

  test('replaces a server and its password, keeping what the app remembers', async () => {
    mockExistingConfig();
    setActiveDatabase('local', 'main');

    await editConnection('local', { ...notes, name: 'local' });

    expect(getConfiguration().connections.local).toStrictEqual({
      ...notes,
      name: 'local',
      slug: 'local',
      appState: { activeDatabase: 'main', configByDatabase: {} },
    });
  });
});

describe('picking a database file', () => {
  type Handler = (event: { sender: object }, payload: unknown) => unknown;
  const handlers = new Map<string, Handler>();
  const window = {};

  bindIpcMain({
    handle: (channel: string, handler: Handler) => {
      handlers.set(channel, handler);
    },
  } as unknown as Electron.IpcMain);

  function pick(defaultPath: unknown): unknown {
    return handlers.get(CONFIGURATION_CHANNEL.PICK_DATABASE_FILE)?.(
      { sender: {} },
      defaultPath
    );
  }

  afterEach(() => {
    vi.mocked(dialog.showOpenDialog).mockReset();
  });

  test('answers the file picked, the dialog opening on the one typed', async () => {
    vi.mocked(BrowserWindow.fromWebContents).mockReturnValue(
      window as BrowserWindow
    );
    vi.mocked(dialog.showOpenDialog).mockResolvedValue({
      canceled: false,
      filePaths: ['/data/notes.db'],
    });

    await expect(pick('/data/old.db')).resolves.toBe('/data/notes.db');
    expect(dialog.showOpenDialog).toHaveBeenCalledWith(
      window,
      expect.objectContaining({
        defaultPath: '/data/old.db',
        properties: ['openFile'],
      })
    );
  });

  test('answers null when the dialog is cancelled', async () => {
    vi.mocked(dialog.showOpenDialog).mockResolvedValue({
      canceled: true,
      filePaths: [],
    });

    await expect(pick(undefined)).resolves.toBeNull();
  });

  test('refuses a starting point that is not a path', () => {
    expect(() => pick({ path: '/data' })).toThrow();
    expect(dialog.showOpenDialog).not.toHaveBeenCalled();
  });
});

describe('deleteConnection', () => {
  test('removes the connection and writes the others as they were', () => {
    mockExistingConfig();

    const configuration = deleteConnection('prod');

    expect(Object.keys(configuration.connections)).toEqual(['local']);
    expect(
      Object.keys(JSON.parse(configurationWrites().at(-1)!).connections)
    ).toEqual(['local']);
  });

  test('an unknown slug writes nothing', () => {
    mockExistingConfig();

    deleteConnection('staging');

    expect(configurationWrites()).toEqual([]);
  });
});

describe('set panel size', () => {
  test('stores the size of a panel', async () => {
    mockExistsSync.mockReturnValue(false);

    await setPanelSize(PANEL.TABLE_LIST, '32.5%');

    expect(mockWriteFile).toHaveBeenCalledWith(
      'userData/config/config.json',
      JSON.stringify(
        {
          version: 1,
          theme: DEFAULT_THEME.name,
          locale: DEFAULT_LOCALE,
          connections: {},
          panelSizes: {
            [PANEL.TABLE_LIST]: '32.5%',
          },
        },
        null,
        2
      )
    );
  });

  test('keeps the size of the other panels, and answers with the new config', async () => {
    mockExistsSync.mockReturnValue(false);

    await setPanelSize(PANEL.TABLE_LIST, '32.5%');
    const config = await setPanelSize(PANEL.SQL_EDITOR, '40%');

    const expected = {
      [PANEL.TABLE_LIST]: '32.5%',
      [PANEL.SQL_EDITOR]: '40%',
    };

    expect(config.panelSizes).toEqual(expected);
    expect(getConfiguration().panelSizes).toEqual(expected);
  });
});

describe('setDateDisplay', () => {
  test('stores the zone dates are shown in, and answers with the new config', async () => {
    mockExistsSync.mockReturnValue(false);

    const configuration = setDateDisplay(DateDisplay.Local);

    expect(configuration.dateDisplay).toBe('local');
    expect(mockWriteFile).toHaveBeenCalledWith(
      'userData/config/config.json',
      expect.stringContaining('"dateDisplay": "local"')
    );
  });
});

describe('stored passwords', () => {
  afterEach(() => {
    vi.mocked(safeStorage.encryptStringAsync).mockImplementation(
      (plain: string) => Promise.resolve(Buffer.from(`encrypted-${plain}`))
    );
  });

  const STORED_CIPHERTEXT =
    Buffer.from('encrypted-password').toString('base64');

  /** a locked keyring: it hands out no key, so nothing can be encrypted */
  function mockLockedKeyring(): void {
    vi.mocked(safeStorage.encryptStringAsync).mockRejectedValue(
      new Error('OSCrypt is temporarily unavailable')
    );
  }

  /** the configuration as the first write left it on disk */
  function writtenConfig(): Configuration {
    return JSON.parse(configurationWrites()[0]) as Configuration;
  }

  test('the configuration holds the ciphertext, and never decrypts it', () => {
    mockExistingConfig();

    expect(getConfiguration().connections.local).toMatchObject({
      password: STORED_CIPHERTEXT,
    });
    expect(safeStorage.decryptStringAsync).not.toHaveBeenCalled();
  });

  test('a locked keyring leaves the file exactly as it is', async () => {
    mockExistingConfig();
    mockLockedKeyring();

    // a window move, a theme change: writes that have nothing to do with a password
    await changeTheme('dracula');

    expect(dialog.showErrorBox).not.toHaveBeenCalled();
    expect(writtenConfig().theme).toBe('dracula');
    expect(writtenConfig().connections.local).toMatchObject({
      password: STORED_CIPHERTEXT,
    });
  });

  test('adding a connection is the write that needs to encrypt, and says so', async () => {
    mockExistsSync.mockReturnValue(false);
    mockLockedKeyring();

    await addConnectionToConfig({
      name: 'local',
      engine: DatabaseEngine.MySQL,
      host: 'localhost',
      user: 'root',
      port: 3306,
      password: 'password',
    });

    expect(configurationWrites()).toStrictEqual([]);
    expect(dialog.showErrorBox).toHaveBeenCalledWith(
      'config.encryption.unavailable.title',
      'config.encryption.unavailable.message'
    );
  });

  test('a refused write leaves nothing behind in memory', async () => {
    mockExistingConfig();
    mockLockedKeyring();

    await editConnection('local', {
      name: 'local',
      engine: DatabaseEngine.MySQL,
      host: 'somewhere-else',
      user: 'root',
      port: 3306,
      password: 'password',
    });

    expect(configurationWrites()).toStrictEqual([]);

    // the edit was refused, so it must not ride along the next unrelated write
    expect(getConfiguration().connections.local).toMatchObject({
      host: 'localhost',
    });

    await changeTheme('dracula');

    expect(writtenConfig().connections.local).toMatchObject({
      host: 'localhost',
    });
  });

  test('an empty password field keeps the stored ciphertext', async () => {
    mockExistingConfig();
    // the electron mock is shared by the whole file and never reset
    vi.mocked(safeStorage.encryptStringAsync).mockClear();

    await editConnection('local', {
      name: 'local',
      engine: DatabaseEngine.MySQL,
      host: 'somewhere-else',
      user: 'root',
      port: 3306,
      password: '',
    });

    const written = writtenConfig().connections.local;

    expect(written).toMatchObject({ host: 'somewhere-else' });
    expect(written).toMatchObject({ password: STORED_CIPHERTEXT });
    expect(safeStorage.encryptStringAsync).not.toHaveBeenCalled();
  });

  test('editing a connection keeps the app state it had', async () => {
    mockExistingConfig();
    await setActiveDatabase('local', 'some-database');
    vi.mocked(mockWriteFile).mockClear();

    await editConnection('local', {
      name: 'local',
      engine: DatabaseEngine.MySQL,
      host: 'somewhere-else',
      user: 'root',
      port: 3306,
      password: '',
    });

    // the form knows nothing of the app state, and must not drop it
    expect(writtenConfig().connections.local.appState?.activeDatabase).toBe(
      'some-database'
    );
  });

  test('a password typed again is the one that gets encrypted', async () => {
    mockExistingConfig();

    await editConnection('local', {
      name: 'local',
      engine: DatabaseEngine.MySQL,
      host: 'localhost',
      user: 'root',
      port: 3306,
      password: 'new-password',
    });

    expect(writtenConfig().connections.local).toMatchObject({
      password: Buffer.from('encrypted-new-password').toString('base64'),
    });
  });
});

describe('unreadable configuration file', () => {
  const PREVIOUS = JSON.stringify({
    version: 1,
    locale: 'fr',
    connections: { local: { name: 'local', port: '3306', slug: 'local' } },
  });

  /** the files of the configuration folder, by path */
  function mockFiles(files: Record<string, string>): void {
    mockExistsSync.mockImplementation((path) => String(path) in files);
    mockReadFileSync.mockImplementation((path) => files[String(path)]);
    // @ts-expect-error -- only `mtime` is read
    mockStatSync.mockReturnValue({ mtime: new Date('2026-11-08T10:00:00Z') });
  }

  function dialogOptions(): Electron.MessageBoxSyncOptions {
    const [options] = vi.mocked(dialog.showMessageBoxSync).mock.calls[0];

    return options as Electron.MessageBoxSyncOptions;
  }

  test.each([
    ['an empty file', '', 'config.unreadable.empty'],
    ['blank lines', '\n  \n', 'config.unreadable.empty'],
    ['invalid JSON', '{\n  "a": 1\n  "b": 2\n}', 'line 3 column 3'],
    ['a truncated file', '{"connections":', 'Unexpected end of JSON input'],
    ['null', 'null', 'config.unreadable.notAnObject'],
    ['an array', '[]', 'config.unreadable.notAnObject'],
  ])('%s asks what to do, and says why', (_, content, cause) => {
    mockFiles({ [CONFIGURATION_PATH]: content });
    vi.mocked(dialog.showMessageBoxSync).mockReturnValue(1);

    getConfiguration();

    expect(dialogOptions().detail).toContain(cause);
  });

  test('starting blank keeps the unreadable file aside', () => {
    mockFiles({ [CONFIGURATION_PATH]: '' });
    // no previous version: quit, blank
    vi.mocked(dialog.showMessageBoxSync).mockReturnValue(1);

    expect(getConfiguration()).toStrictEqual(getBaseConfig());

    expect(dialogOptions().buttons).toStrictEqual([
      '[en] config.unreadable.quit',
      '[en] config.unreadable.blank',
    ]);
    expect(mockRenameSync).toHaveBeenCalledWith(
      CONFIGURATION_PATH,
      expect.stringMatching(
        /^userData\/config\/config\.json\.bak-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z$/
      )
    );
    // the backup path is told before the choice is made
    expect(dialogOptions().detail).toContain(
      String(mockRenameSync.mock.calls[0][1])
    );
    expect(mockWriteFile).not.toHaveBeenCalled();
  });

  test('restoring brings the previous version back as the configuration file', () => {
    mockFiles({
      [CONFIGURATION_PATH]: '',
      [PREVIOUS_CONFIGURATION_PATH]: PREVIOUS,
    });
    vi.mocked(dialog.showMessageBoxSync).mockReturnValue(0);

    const configuration = getConfiguration();

    expect(dialogOptions().buttons).toHaveLength(3);
    // the dialog speaks the language the previous version names
    expect(dialogOptions().buttons?.[0]).toBe(
      '[fr] config.unreadable.restore {"date":"2026-11-08T10:00:00.000Z"}'
    );
    expect(mockRenameSync).toHaveBeenCalledWith(
      CONFIGURATION_PATH,
      expect.stringContaining('config.json.bak-')
    );
    expect(configurationWrites()).toStrictEqual([PREVIOUS]);
    expect(configuration.locale).toBe('fr');
    // restored, then read as any file is
    expect(configuration.connections.local).toMatchObject({ port: 3306 });
    expect(configuration.connections.local.engine).toBe(DatabaseEngine.MySQL);
  });

  test('quitting leaves every file as it is', () => {
    mockFiles({
      [CONFIGURATION_PATH]: '',
      [PREVIOUS_CONFIGURATION_PATH]: PREVIOUS,
    });
    // restore, quit, blank: closing the dialog is quitting too
    vi.mocked(dialog.showMessageBoxSync).mockReturnValue(1);

    // app.exit only posts the shutdown: the startup stops on this error
    expect(() => getConfiguration()).toThrow(QuitToFixConfigurationError);

    expect(dialogOptions().cancelId).toBe(1);
    expect(app.exit).toHaveBeenCalledWith(0);
    expect(mockRenameSync).not.toHaveBeenCalled();
    expect(mockWriteFile).not.toHaveBeenCalled();
  });

  test('an unreadable previous version is not offered', () => {
    mockFiles({
      [CONFIGURATION_PATH]: '',
      [PREVIOUS_CONFIGURATION_PATH]: '{',
    });
    // quit, blank: start blank
    vi.mocked(dialog.showMessageBoxSync).mockReturnValue(1);

    getConfiguration();

    expect(dialogOptions().buttons).toStrictEqual([
      '[en] config.unreadable.quit',
      '[en] config.unreadable.blank',
    ]);
  });
});

describe('failed write', () => {
  function failWrites(): void {
    mockWriteFile.mockImplementation(() => {
      throw new Error('EACCES: permission denied');
    });
  }

  test('is told once until a write succeeds again', () => {
    mockExistsSync.mockReturnValue(false);
    failWrites();

    changeTheme('a');
    changeTheme('b');

    expect(dialog.showErrorBox).toHaveBeenCalledOnce();
    expect(dialog.showErrorBox).toHaveBeenCalledWith(
      'config.writeFailed.title',
      'config.writeFailed.message {"reason":"EACCES: permission denied"}'
    );

    mockWriteFile.mockReset();
    changeTheme('c');
    failWrites();
    changeTheme('d');

    expect(dialog.showErrorBox).toHaveBeenCalledTimes(2);
  });

  test('keeps the change in memory, for the next write to carry', () => {
    mockExistsSync.mockReturnValue(false);
    failWrites();

    changeTheme('a');

    expect(getConfiguration().theme).toBe('a');
  });
});
