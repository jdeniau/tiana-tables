import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  type Mock,
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vitest';
import { ConnectionFailure } from './connectionError';
import { RelationKind } from './dialect/metadata';
import { DatabaseEngine } from './engine';
import { FieldKind } from './resultField';
import { SslMode } from './sslMode';
import { UpdateCellStatus } from './updateCell';
import connectionStack from './index';

const mocks = vi.hoisted(() => ({
  connections: {} as Record<string, unknown>,
  createConnection: vi.fn(),
  pgClient: vi.fn(),
  openTunnel: vi.fn(),
  forTunnel: vi.fn(),
  releaseAskpass: vi.fn(),
}));

vi.mock('electron-log', () => ({
  default: { debug: vi.fn(), error: vi.fn() },
}));

vi.mock('../configuration', () => ({
  getConfiguration: () => ({ connections: mocks.connections }),
}));

vi.mock('../ssh/tunnel', () => ({ openTunnel: mocks.openTunnel }));

vi.mock('../ssh/askpass/ipc', () => ({
  askpassServer: { forTunnel: mocks.forTunnel },
}));

// the configuration holds the ciphertext: `safeStorage` is the real thing here, and there is no keyring behind it
vi.mock('../configuration/encryption', () => ({
  decryptPassword: (stored: string) =>
    Promise.resolve(
      stored === 'locked-away'
        ? { status: 'locked' }
        : stored === 'unreadable'
          ? { status: 'unreadable' }
          : { status: 'ok', password: stored.replace(/^encrypted-/, '') }
    ),
}));

vi.mock('mysql2/promise', () => ({
  createConnection: mocks.createConnection,
}));

// the real module but its client: the driver reads `types` and `DatabaseError` off it
vi.mock('pg', async (importOriginal) => {
  const { default: pg } = await importOriginal<typeof import('pg')>();

  return { default: { ...pg, Client: mocks.pgClient } };
});

/**
 * Every database-scoped query names its database. Nothing here announces a
 * "current database" first: that is the point — the announcement and the query
 * come from loaders that run in parallel, so a handler that read the announced
 * name would query whatever the last event happened to leave behind.
 */
describe('database-scoped queries', () => {
  let query: ReturnType<typeof vi.fn>;

  /** what the dialect's questions put on the socket */
  function statementsSent(): Array<string> {
    return query.mock.calls.map(([statement]) => statement.sql);
  }

  beforeEach(() => {
    vi.restoreAllMocks();
    mocks.createConnection.mockReset();

    mocks.connections = {
      'my-connection': {
        slug: 'my-connection',
        engine: DatabaseEngine.MySQL,
        host: 'db.example.org',
        port: 3306,
        user: 'root',
        password: 'encrypted-secret',
      },
    };
    connectionStack.onConnectionSlugChanged('my-connection', undefined);

    query = vi.fn().mockResolvedValue([[], []]);
    mocks.createConnection.mockResolvedValue({
      on: vi.fn(),
      end: vi.fn().mockResolvedValue(undefined),
      query,
    });
  });

  afterEach(async () => {
    await connectionStack.closeAllConnections();
  });

  /**
   * The routing, which is all this layer owns:
   * what each statement says is tested with its dialect.
   */
  test.each([
    [
      'the databases',
      () => connectionStack.listDatabases(),
      'INFORMATION_SCHEMA.SCHEMATA',
    ],
    [
      'the tables',
      () => connectionStack.listTables('some-database'),
      'INFORMATION_SCHEMA.TABLES',
    ],
    [
      'the columns',
      () => connectionStack.getAllColumns('some-database'),
      'INFORMATION_SCHEMA.COLUMNS',
    ],
    [
      'the foreign keys',
      () => connectionStack.getForeignKeys('some-database'),
      'INFORMATION_SCHEMA.KEY_COLUMN_USAGE',
    ],
    [
      'the primary key',
      () => connectionStack.getPrimaryKeyColumns('some-database', 'some-table'),
      'INFORMATION_SCHEMA.STATISTICS',
    ],
    [
      'the structure of a table',
      () => connectionStack.getTableStructure('some-database', 'some-table'),
      'INFORMATION_SCHEMA.COLUMNS',
    ],
    [
      'the time zone',
      () => connectionStack.getServerTimeZone(),
      '@@session.time_zone',
    ],
  ])(
    '%s is asked of the dialect of the connection',
    async (_label, ask, marker) => {
      await ask();

      expect(statementsSent().join('\n')).toContain(marker);
    }
  );

  // otherwise a summary object would reach a reader expecting rows, as one nonsense row
  test('a question answered with a write summary is refused', async () => {
    query.mockResolvedValue([{ affectedRows: 1, insertId: null }, []]);

    const { result, error } = await connectionStack.listTables('some-database');

    expect(result).toBeUndefined();
    expect(error?.message).toContain('read query');
  });

  // two questions, one page: the dialect's description, then the database's foreign keys
  test('the structure of a table joins its columns to their references', async () => {
    query.mockImplementation(({ sql }: { sql: string }) =>
      Promise.resolve([
        sql.includes('KEY_COLUMN_USAGE')
          ? [
              {
                CONSTRAINT_NAME: 'fk_some-table_auteur',
                TABLE_NAME: 'some-table',
                COLUMN_NAME: 'auteur_id',
                REFERENCED_TABLE_SCHEMA: 'some-database',
                REFERENCED_TABLE_NAME: 'auteur',
                REFERENCED_COLUMN_NAME: 'id',
              },
            ]
          : [
              {
                COLUMN_NAME: 'auteur_id',
                COLUMN_TYPE: 'int(11)',
                IS_NULLABLE: 'NO',
                COLUMN_KEY: 'MUL',
                COLUMN_DEFAULT: null,
                EXTRA: '',
                COLLATION_NAME: null,
                COLUMN_COMMENT: '',
              },
            ],
        [],
      ])
    );

    const { result } = await connectionStack.getTableStructure(
      'some-database',
      'some-table'
    );

    expect(result?.[0]).toEqual([
      expect.objectContaining({ Column: 'auteur_id', References: 'auteur.id' }),
    ]);
    expect(result?.[1].map((field) => field.name)).toContain('References');
  });

  // a server's collation would answer `user, users, user_role`
  test('the databases are listed as `SHOW` listed them', async () => {
    query.mockResolvedValue([
      ['users', 'user_role', 'alpha', 'Zeta', 'user'].map((name) => ({
        SCHEMA_NAME: name,
      })),
      [],
    ]);

    const { result } = await connectionStack.listDatabases();

    expect(result).toEqual(['Zeta', 'alpha', 'user', 'user_role', 'users']);
  });

  test('the tables are listed as `SHOW` listed them, each with its kind', async () => {
    query.mockResolvedValue([
      [
        { TABLE_NAME: 'users', TABLE_TYPE: 'BASE TABLE' },
        { TABLE_NAME: 'user_role', TABLE_TYPE: 'VIEW' },
        { TABLE_NAME: 'alpha', TABLE_TYPE: 'BASE TABLE' },
        { TABLE_NAME: 'Zeta', TABLE_TYPE: 'SEQUENCE' },
        { TABLE_NAME: 'user', TABLE_TYPE: 'BASE TABLE' },
      ],
      [],
    ]);

    const { result } = await connectionStack.listTables('some-database');

    expect(result).toEqual([
      { name: 'Zeta', kind: RelationKind.Sequence },
      { name: 'alpha', kind: RelationKind.Table },
      { name: 'user', kind: RelationKind.Table },
      { name: 'user_role', kind: RelationKind.View },
      { name: 'users', kind: RelationKind.Table },
    ]);
  });

  describe('writing a cell', () => {
    const request = {
      database: 'shop',
      table: 'orders',
      column: 'label',
      primaryKey: [{ column: 'id', value: 42 }],
      newValue: 'new label',
      originalValue: 'old label',
    };

    test('writes, then reads the cell back for the outcome', async () => {
      query
        .mockResolvedValueOnce([{ affectedRows: 1, insertId: 0 }, []])
        .mockResolvedValueOnce([[{ value: 'new label', guardMatches: 0 }], []]);

      const { result } = await connectionStack.updateCell(request);

      expect(statementsSent()).toEqual([
        expect.stringMatching(/^UPDATE /),
        expect.stringMatching(/^SELECT /),
      ]);
      expect(result).toEqual({
        status: UpdateCellStatus.Updated,
        value: 'new label',
      });
    });

    test('a write the server refused is encoded, and nothing is read back', async () => {
      query.mockRejectedValueOnce(new Error('ER_DATA_TOO_LONG'));

      const { result, error } = await connectionStack.updateCell(request);

      expect(result).toBeUndefined();
      expect(error).toMatchObject({ message: 'ER_DATA_TOO_LONG' });
      expect(query).toHaveBeenCalledTimes(1);
    });
  });

  describe('inserting a row', () => {
    const request = {
      database: 'shop',
      table: 'orders',
      values: [{ column: 'label', value: 'first' }],
      primaryKey: ['id'],
    };
    // as mysql2 describes an `INT` column
    const fields = [
      { name: 'id', db: 'shop', orgTable: 'orders', orgName: 'id', type: 3 },
    ];

    test('reads the row back by the key AUTO_INCREMENT gave it', async () => {
      query
        .mockResolvedValueOnce([{ affectedRows: 1, insertId: 7 }, []])
        .mockResolvedValueOnce([[{ id: 7, label: 'first' }], fields]);

      const { result } = await connectionStack.insertRow(request);

      expect(statementsSent()).toEqual([
        'INSERT INTO `shop`.`orders` (`label`) VALUES (:value0)',
        'SELECT * FROM `shop`.`orders` WHERE `id` = :key0 LIMIT 1',
      ]);
      expect(query.mock.calls[1][0].values).toEqual({ key0: 7 });
      expect(result).toEqual({
        fields: [
          {
            name: 'id',
            origin: { database: 'shop', table: 'orders', column: 'id' },
            kind: FieldKind.Number,
          },
        ],
        row: { id: 7, label: 'first' },
      });
    });

    test('a table without a key answers no row, and reads nothing back', async () => {
      query.mockResolvedValueOnce([{ affectedRows: 1, insertId: 0 }, []]);

      const { result } = await connectionStack.insertRow({
        ...request,
        primaryKey: [],
      });

      expect(query).toHaveBeenCalledTimes(1);
      expect(result).toEqual({ fields: [], row: null });
    });

    test('a refused INSERT is encoded', async () => {
      query.mockRejectedValueOnce(new Error('ER_NO_DEFAULT_FOR_FIELD'));

      const { error } = await connectionStack.insertRow(request);

      expect(error).toMatchObject({ message: 'ER_NO_DEFAULT_FOR_FIELD' });
      expect(query).toHaveBeenCalledTimes(1);
    });
  });

  describe('deleting rows', () => {
    test('sends one DELETE and answers how many rows it deleted', async () => {
      query.mockResolvedValueOnce([{ affectedRows: 1, insertId: 0 }, []]);

      const { result } = await connectionStack.deleteRows({
        database: 'shop',
        table: 'orders',
        rows: [[{ column: 'id', value: 42 }], [{ column: 'id', value: 43 }]],
      });

      expect(statementsSent()).toEqual([
        expect.stringMatching(/^DELETE FROM `shop`.`orders` WHERE /),
      ]);
      expect(result).toBe(1);
    });

    // an empty key would leave a WHERE matching the whole table
    test('a request naming no key is refused rather than sent', async () => {
      await expect(
        connectionStack.deleteRows({
          database: 'shop',
          table: 'orders',
          rows: [[]],
        })
      ).rejects.toThrow();

      expect(query).not.toHaveBeenCalled();
    });
  });

  describe('selecting the row a key points at', () => {
    const request = {
      database: 'tiana_dev',
      table: 'auteur',
      key: [{ column: 'id', value: '32' }],
    };
    // as mysql2 describes a `VARCHAR` column
    const fields = [
      {
        name: 'nom',
        db: 'tiana_dev',
        orgTable: 'auteur',
        orgName: 'nom',
        type: 253,
        characterSet: 224,
      },
    ];

    test('sends one SELECT and answers its first row, with its fields', async () => {
      query.mockResolvedValueOnce([[{ id: 32, nom: 'Bourgeois' }], fields]);

      const { result } = await connectionStack.selectRow(request);

      expect(statementsSent()).toEqual([
        expect.stringMatching(/^SELECT \* FROM `tiana_dev`.`auteur` WHERE /),
      ]);
      expect(result).toEqual({
        fields: [
          {
            name: 'nom',
            origin: { database: 'tiana_dev', table: 'auteur', column: 'nom' },
            kind: FieldKind.String,
          },
        ],
        row: { id: 32, nom: 'Bourgeois' },
      });
    });

    test('a key no row holds answers no row, and the fields still', async () => {
      query.mockResolvedValueOnce([[], fields]);

      const { result } = await connectionStack.selectRow(request);

      expect(result).toEqual({
        fields: [
          {
            name: 'nom',
            origin: { database: 'tiana_dev', table: 'auteur', column: 'nom' },
            kind: FieldKind.String,
          },
        ],
        row: null,
      });
    });

    // an empty key would leave a WHERE matching the whole table
    test('a request naming no key is refused rather than sent', async () => {
      await expect(
        connectionStack.selectRow({ ...request, key: [] })
      ).rejects.toThrow();

      expect(query).not.toHaveBeenCalled();
    });
  });

  describe('counting the rows a key points at one row with', () => {
    const request = {
      database: 'tiana_dev',
      table: 'article',
      key: [{ column: 'auteur_id', value: 4 }],
    };

    test('sends one COUNT and answers its number', async () => {
      query.mockResolvedValueOnce([[[4]], []]);

      const { result } = await connectionStack.countRows(request);

      expect(statementsSent()).toEqual([
        '/*M!100102 SET STATEMENT max_statement_time=1 FOR */ ' +
          'SELECT /*+ MAX_EXECUTION_TIME(1000) */ COUNT(*) FROM `tiana_dev`.`article` WHERE `auteur_id` = :key0',
      ]);
      // read by position: PostgreSQL names the column `count`, MySQL `COUNT(*)`
      expect(query.mock.calls[0][0]).toMatchObject({ rowsAsArray: true });
      expect(result).toBe(4);
    });

    // its text bounds it, which leaves the session as it was
    test("shares the editor's connection", async () => {
      query.mockResolvedValue([[[4]], []]);

      await connectionStack.executeQueryAndRetry('SELECT 1');
      await connectionStack.countRows(request);

      expect(mocks.createConnection).toHaveBeenCalledTimes(1);
    });

    // `pg` hands a `bigint` over as its text
    test('reads a count answered as text', async () => {
      query.mockResolvedValueOnce([[['9']], []]);

      const { result } = await connectionStack.countRows(request);

      expect(result).toBe(9);
    });

    // an empty key would count the whole table
    test('a request naming no key is refused rather than sent', async () => {
      await expect(
        connectionStack.countRows({ ...request, key: [] })
      ).rejects.toThrow();

      expect(query).not.toHaveBeenCalled();
    });
  });

  describe('selecting the labels of the rows some keys point at', () => {
    const request = {
      database: 'tiana_dev',
      table: 'article',
      keyColumn: 'id',
      labelColumn: 'publie_le',
      keys: [9, 12],
    };

    // the label is read as text, so its kind comes from the column alone
    test('reads the kind of the label column, then splits each row into its key and its label', async () => {
      query
        .mockResolvedValueOnce([
          [],
          // as mysql2 describes a `DATETIME` column
          [{ name: 'publie_le', orgTable: 'article', type: 12 }],
        ])
        .mockResolvedValueOnce([[[9, '2024-09-09 14:02:15']], []]);

      const { result } = await connectionStack.selectLabels(request);

      expect(statementsSent()).toEqual([
        'SELECT `publie_le` FROM `tiana_dev`.`article` LIMIT 0',
        expect.stringMatching(
          /^SELECT `id`, LEFT\(`publie_le`, 100\) FROM `tiana_dev`.`article` WHERE /
        ),
      ]);
      expect(query.mock.calls[1][0]).toMatchObject({ rowsAsArray: true });
      expect(result).toEqual({
        kind: FieldKind.DateTime,
        labels: [{ key: 9, label: '2024-09-09 14:02:15' }],
      });
    });

    test('no key is refused rather than sent', async () => {
      await expect(
        connectionStack.selectLabels({ ...request, keys: [] })
      ).rejects.toThrow();

      expect(query).not.toHaveBeenCalled();
    });
  });

  // tagged by the driver, so the result tab can tell it from a crash
  test('a statement the server refused crosses IPC as one', async () => {
    query.mockRejectedValue(
      Object.assign(new Error("Table 'shop.nope' doesn't exist"), {
        code: 'ER_NO_SUCH_TABLE',
        errno: 1146,
        sqlState: '42S02',
      })
    );

    const { error } = await connectionStack.listTables('some-database');

    // a plain object: an Error loses everything but its message over IPC
    expect(error).not.toBeInstanceOf(Error);
    expect(error).toMatchObject({
      message: "Table 'shop.nope' doesn't exist",
      detail: { kind: 'sql', code: 'ER_NO_SUCH_TABLE', errno: 1146 },
    });
  });

  test('an error of the server is encoded, never thrown at the renderer', async () => {
    query.mockRejectedValue(new Error('ER_NO_SUCH_TABLE'));

    const { result, error } = await connectionStack.listTables('some-database');

    expect(result).toBeUndefined();
    expect(error).toMatchObject({ message: 'ER_NO_SUCH_TABLE' });
  });

  // a name we failed to pass is our bug, not a server's answer,
  // so it is thrown rather than encoded
  test.each([
    ['a database', () => connectionStack.listTables(''), 'Database name'],
    [
      'a table',
      () => connectionStack.getTableStructure('some-database', ''),
      'Table name',
    ],
  ])(
    '%s left unnamed is refused rather than queried',
    async (_label, ask, message) => {
      await expect(ask()).rejects.toThrow(`${message} is required`);

      expect(query).not.toHaveBeenCalled();
    }
  );
});

/**
 * Opening a connection is the one operation the user waits on with nothing to
 * look at, so it is bounded, attempted once, and answered — never thrown past
 * the `{ result, error }` envelope the renderer decodes.
 */
/** The same routing on a PostgreSQL connection, with markers the MySQL dialect cannot hold. */
describe('database-scoped queries on PostgreSQL', () => {
  let query: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    mocks.pgClient.mockReset();

    mocks.connections = {
      'my-postgres': {
        slug: 'my-postgres',
        engine: DatabaseEngine.PostgreSQL,
        host: 'db.example.org',
        port: 5432,
        user: 'postgres',
        password: 'encrypted-secret',
        database: 'shop',
      },
    };
    connectionStack.onConnectionSlugChanged('my-postgres', undefined);

    // a column and no row: what a question finding nothing answers
    query = vi.fn().mockResolvedValue({
      fields: [{ name: 'relname', dataTypeID: 19 }],
      rows: [],
      rowCount: 0,
    });
    mocks.pgClient.mockImplementation(function () {
      return {
        connect: vi.fn().mockResolvedValue(undefined),
        on: vi.fn(),
        end: vi.fn().mockResolvedValue(undefined),
        query,
      };
    });
  });

  afterEach(async () => {
    await connectionStack.closeAllConnections();
  });

  test('the connection opens the database it names', async () => {
    await connectionStack.listDatabases();

    expect(mocks.pgClient).toHaveBeenCalledWith(
      expect.objectContaining({ database: 'shop', password: 'secret' })
    );
  });

  test.each([
    [
      'the schemas',
      () => connectionStack.listDatabases(),
      'pg_catalog.pg_namespace',
    ],
    [
      'the tables',
      () => connectionStack.listTables('app'),
      'pg_catalog.pg_class',
    ],
    [
      'the columns',
      () => connectionStack.getAllColumns('app'),
      'pg_catalog.pg_attribute',
    ],
    [
      'the foreign keys',
      () => connectionStack.getForeignKeys('app'),
      'con.confkey',
    ],
    [
      'the primary key',
      () => connectionStack.getPrimaryKeyColumns('app', 'orders'),
      "con.contype = 'p'",
    ],
    [
      'the structure of a table',
      () => connectionStack.getTableStructure('app', 'orders'),
      'pg_catalog.pg_attrdef',
    ],
  ])('%s is asked of the PostgreSQL dialect', async (_label, ask, marker) => {
    const { error } = await ask();

    expect(error).toBeUndefined();
    expect(
      query.mock.calls.map(([statement]) => statement.text).join('\n')
    ).toContain(marker);
  });

  test('the time zone is asked of the PostgreSQL dialect', async () => {
    query.mockResolvedValue({
      fields: [{ name: 'current_setting', dataTypeID: 25 }],
      rows: [{ current_setting: 'Etc/UTC' }],
      rowCount: 1,
    });

    const { result } = await connectionStack.getServerTimeZone();

    expect(result).toEqual({ name: 'Etc/UTC', isAbbreviation: false });
    expect(query.mock.calls[0][0].text).toContain(
      "current_setting('TimeZone')"
    );
  });

  // the placeholders are numbered on the way to `pg`, which knows no `:name`
  test('a question binds its values by number', async () => {
    await connectionStack.listTables('app');

    expect(query).toHaveBeenCalledWith(
      expect.objectContaining({
        text: expect.stringContaining('n.nspname = $1'),
        values: ['app'],
      })
    );
  });

  // `RETURNING` hands the row back: nothing is read after the INSERT
  test('an inserted row comes back in the one statement', async () => {
    query.mockResolvedValueOnce({
      fields: [{ name: 'id', dataTypeID: 23 }],
      rows: [{ id: 7 }],
      rowCount: 1,
    });

    const { result } = await connectionStack.insertRow({
      database: 'app',
      table: 'orders',
      values: [],
      primaryKey: ['id'],
    });

    // the other call names the table of the row's fields, from its OID
    expect(
      query.mock.calls
        .map(([statement]) => statement.text)
        .filter((text) => !text.includes('pg_class'))
    ).toEqual(['INSERT INTO "app"."orders" DEFAULT VALUES RETURNING *']);
    expect(result?.row).toEqual({ id: 7 });
  });

  // a statement PostgreSQL cuts aborts the transaction it runs in, the editor's on the connection it shares
  describe('counting the rows a key points at one row with', () => {
    const request = {
      database: 'app',
      table: 'orders',
      key: [{ column: 'customer_id', value: 4 }],
    };

    /** each client opened, in order: its options, its socket, and how the server ends it */
    let clients: Array<{
      config: { statement_timeout?: number };
      query: Mock;
      end: Mock;
      serverEnds: () => void;
    }>;

    /** what a client was sent, the driver's own statements as a string, the others as a config */
    const sent = (client: (typeof clients)[number]): Array<string> =>
      client.query.mock.calls.map(
        ([statement]: Array<string | { text: string }>) =>
          typeof statement === 'string' ? statement : statement.text
      );

    const counts = (client: (typeof clients)[number]) =>
      sent(client).some((text) => text.includes('COUNT(*)'));

    beforeEach(() => {
      clients = [];
      mocks.pgClient.mockImplementation(function (
        config: (typeof clients)[number]['config']
      ) {
        const client = {
          config,
          connect: vi.fn().mockResolvedValue(undefined),
          on: vi.fn((event: string, handler: () => void) => {
            if (event === 'end') {
              client.serverEnds = handler;
            }
          }),
          end: vi.fn().mockResolvedValue(undefined),
          query: vi.fn().mockResolvedValue({
            // a computed column, of no table: `pg` asks the catalog nothing
            fields: [{ name: 'count', tableID: 0, dataTypeID: 20 }],
            rows: [['3']],
            rowCount: 1,
          }),
          serverEnds: () => {},
        };

        clients.push(client);

        return client;
      });
    });

    test('runs on a connection of its own, in a transaction cut past 1 s', async () => {
      await connectionStack.executeQueryAndRetry('BEGIN');
      const { result } = await connectionStack.countRows(request);

      expect(result).toBe(3);
      expect(clients.map(counts)).toEqual([false, true]);
      expect(sent(clients[1])).toEqual([
        'BEGIN',
        'SET LOCAL statement_timeout = 1000',
        expect.stringContaining('COUNT(*)'),
        'ROLLBACK',
      ]);
    });

    // PgBouncer refuses a startup parameter it does not track, so the connection would never open
    test('opens no connection with a statement timeout', async () => {
      await connectionStack.executeQueryAndRetry('SELECT 1');
      await connectionStack.countRows(request);

      expect(clients.map(({ config }) => config.statement_timeout)).toEqual([
        undefined,
        undefined,
      ]);
    });

    test('a count the server cuts ends its transaction, and answers its error', async () => {
      await connectionStack.countRows(request);
      clients[0].query.mockImplementation(async (statement: unknown) => {
        if (typeof statement !== 'string') {
          throw new Error('canceling statement due to statement timeout');
        }

        return { fields: [], rows: [], rowCount: 0 };
      });
      const { error } = await connectionStack.countRows(request);

      expect(error).toMatchObject({
        message: 'canceling statement due to statement timeout',
      });
      expect(sent(clients[0]).at(-1)).toBe('ROLLBACK');
    });

    test('a connection through SSH counts on its one connection', async () => {
      mocks.connections['my-postgres'] = {
        ...(mocks.connections['my-postgres'] as object),
        ssh: { host: 'bastion.example.org' },
      };
      mocks.forTunnel.mockResolvedValue({ env: {}, release: vi.fn() });
      mocks.openTunnel.mockResolvedValue({
        stream: { destroy: vi.fn() },
        ended: new Promise(() => {}),
      });

      await connectionStack.executeQueryAndRetry('SELECT 1');
      await connectionStack.countRows(request);

      expect(mocks.openTunnel).toHaveBeenCalledTimes(1);
      expect(clients.map(counts)).toEqual([true]);
      // no limit there: a count it cut would abort the editor's transaction
      expect(sent(clients[0])).not.toContain('BEGIN');
      expect(sent(clients[0])).not.toContain(
        'SET LOCAL statement_timeout = 1000'
      );
    });

    test('closing the connection closes the one its counts run on', async () => {
      await connectionStack.executeQueryAndRetry('SELECT 1');
      await connectionStack.countRows(request);
      await connectionStack.closeConnection('my-postgres');

      expect(clients.map(({ end }) => end.mock.calls.length)).toEqual([1, 1]);
    });

    test('closing every connection closes the ones counts run on', async () => {
      await connectionStack.countRows(request);
      await connectionStack.closeAllConnections();

      expect(
        clients.map((client) => [counts(client), client.end.mock.calls.length])
      ).toEqual([[true, 1]]);
    });

    test('a counting connection the server ended is opened again, alone', async () => {
      await connectionStack.executeQueryAndRetry('SELECT 1');
      await connectionStack.countRows(request);
      clients[1].serverEnds();
      await connectionStack.countRows(request);
      await connectionStack.executeQueryAndRetry('SELECT 1');

      expect(clients).toHaveLength(3);
      expect(counts(clients[2])).toBe(true);
    });
  });
});

describe('a connection to an SQLite file', () => {
  let directory: string;
  let file: string;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'tiana-stack-'));
    file = join(directory, 'notes.db');

    const setup = new DatabaseSync(file);

    setup.exec(`
      CREATE TABLE tags (name TEXT PRIMARY KEY);
      CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT);
      INSERT INTO notes VALUES (1, 'hello');
    `);
    setup.close();

    mocks.connections = {
      notes: {
        name: 'notes',
        slug: 'notes',
        engine: DatabaseEngine.SQLite,
        file,
      },
    };
    connectionStack.onConnectionSlugChanged('notes', undefined);
  });

  afterEach(async () => {
    await connectionStack.closeAllConnections();
    rmSync(directory, { recursive: true });
  });

  test('lists one database, main, holding the tables of the file', async () => {
    expect(await connectionStack.listDatabases()).toEqual({
      result: ['main'],
      error: undefined,
    });
    expect(await connectionStack.listTables('main')).toEqual({
      result: [
        { name: 'notes', kind: RelationKind.Table },
        { name: 'tags', kind: RelationKind.Table },
      ],
      error: undefined,
    });
  });

  test('runs what the editor sends on the file', async () => {
    const { result } = await connectionStack.executeQueryAndRetry(
      'SELECT body FROM notes'
    );

    expect(result?.[0]).toEqual([{ body: 'hello' }]);
  });

  test('counts the rows holding the value of a key', async () => {
    const count = (body: string) =>
      connectionStack.countRows({
        database: 'main',
        table: 'notes',
        key: [{ column: 'body', value: body }],
      });

    expect(await count('hello')).toEqual({ result: 1, error: undefined });
    expect(await count('absent')).toEqual({ result: 0, error: undefined });
  });

  test('inserts a row and answers it as stored, its rowid numbered', async () => {
    const { result } = await connectionStack.insertRow({
      database: 'main',
      table: 'notes',
      values: [{ column: 'body', value: 'second' }],
      primaryKey: ['id'],
    });

    expect(result?.row).toEqual({ id: 2, body: 'second' });
  });

  test('inserts a row of defaults alone', async () => {
    const { result } = await connectionStack.insertRow({
      database: 'main',
      table: 'notes',
      values: [],
      primaryKey: ['id'],
    });

    expect(result?.row).toEqual({ id: 2, body: null });
  });

  test('a file that is gone is told by its path', async () => {
    rmSync(file);

    const { error } = await connectionStack.listDatabases();

    expect(error).toMatchObject({
      detail: {
        kind: 'connection',
        reason: ConnectionFailure.cannotOpenFile,
        host: file,
      },
    });
  });
});

describe('opening a connection', () => {
  function fakeConnection() {
    return {
      on: vi.fn(),
      end: vi.fn().mockResolvedValue(undefined),
      query: vi.fn().mockResolvedValue([[], []]),
    };
  }

  function timeout() {
    return Object.assign(new Error('connect ETIMEDOUT'), {
      code: 'ETIMEDOUT',
    });
  }

  beforeEach(async () => {
    // the suite above leaves `executeQueryAndRetry` spied by its last test
    vi.restoreAllMocks();
    mocks.createConnection.mockReset();

    mocks.connections = {
      'my-connection': {
        name: 'My connection',
        slug: 'my-connection',
        engine: DatabaseEngine.MySQL,
        host: 'db.example.org',
        port: 3306,
        user: 'root',
        password: 'encrypted-secret',
        appState: { activeDatabase: 'some-database' },
      },
    };

    await connectionStack.closeAllConnections();
    connectionStack.onConnectionSlugChanged('my-connection', undefined);
  });

  test('the handshake is given a deadline of our own', async () => {
    mocks.createConnection.mockResolvedValue(fakeConnection());

    await connectionStack.listDatabases();

    expect(mocks.createConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'db.example.org',
        port: 3306,
        connectTimeout: 10_000,
      })
    );
    // `appState` is configuration of ours, and no business of the driver's
    expect(mocks.createConnection).toHaveBeenCalledWith(
      expect.not.objectContaining({ appState: expect.anything() })
    );
  });

  test('the stored password is decrypted on its way to the driver', async () => {
    mocks.createConnection.mockResolvedValue(fakeConnection());

    await connectionStack.listDatabases();

    expect(mocks.createConnection).toHaveBeenCalledWith(
      expect.objectContaining({ password: 'secret' })
    );
  });

  test.each([
    ['locked-away', ConnectionFailure.keyringLocked],
    ['unreadable', ConnectionFailure.passwordUnreadable],
  ])(
    'a password stored as %s fails the connection, and names why',
    async (stored, reason) => {
      mocks.createConnection.mockResolvedValue(fakeConnection());
      mocks.connections['my-connection'] = {
        ...(mocks.connections['my-connection'] as object),
        password: stored,
      };

      const { result, error } = await connectionStack.listDatabases();

      expect(result).toBeUndefined();
      expect(error).toMatchObject({ detail: { kind: 'connection', reason } });
      // the driver is never even called with a password we could not read
      expect(mocks.createConnection).not.toHaveBeenCalled();
    }
  );

  describe('through an SSH server', () => {
    const stream = { destroy: vi.fn() };
    let sshEnded: (error?: Error) => void;

    beforeEach(() => {
      const ended = new Promise((resolve) => {
        sshEnded = resolve;
      });
      stream.destroy.mockReset().mockImplementation(() => {
        sshEnded();
      });
      mocks.openTunnel.mockReset().mockResolvedValue({ stream, ended });
      mocks.releaseAskpass.mockReset();
      mocks.forTunnel.mockReset().mockResolvedValue({
        env: { SSH_ASKPASS: '/tmp/askpass.sh' },
        release: mocks.releaseAskpass,
      });
      mocks.connections['my-connection'] = {
        ...(mocks.connections['my-connection'] as object),
        ssh: { host: 'bastion.example.org', port: 22, user: 'me' },
      };
    });

    test('the driver is handed the tunnel to the database', async () => {
      mocks.createConnection.mockResolvedValue(fakeConnection());

      await connectionStack.listDatabases();

      expect(mocks.openTunnel).toHaveBeenCalledWith(
        { host: 'bastion.example.org', port: 22, user: 'me' },
        { host: 'db.example.org', port: 3306 },
        { timeoutMs: 10_000, env: { SSH_ASKPASS: '/tmp/askpass.sh' } }
      );
      expect(mocks.createConnection).toHaveBeenCalledWith(
        expect.objectContaining({ stream })
      );
    });

    test("ssh's questions name the connection, and stop once it is in", async () => {
      mocks.createConnection.mockResolvedValue(fakeConnection());

      await connectionStack.listDatabases();

      expect(mocks.forTunnel).toHaveBeenCalledWith('My connection');
      expect(mocks.releaseAskpass).toHaveBeenCalled();
    });

    test('a failure of the SSH server is told at its address', async () => {
      mocks.openTunnel.mockRejectedValue(
        Object.assign(new Error('nope'), { code: 'SSH_AUTH_FAILED' })
      );

      const { error } = await connectionStack.listDatabases();

      expect(error).toMatchObject({
        detail: {
          reason: ConnectionFailure.sshAuthFailed,
          host: 'bastion.example.org',
          port: 22,
        },
      });
      expect(mocks.createConnection).not.toHaveBeenCalled();
      expect(mocks.releaseAskpass).toHaveBeenCalled();
    });

    test('a database the SSH server cannot reach is told at its own address, with what ssh said', async () => {
      // what both drivers measured answer when the forward fails: the stream closed, nothing more
      mocks.createConnection.mockImplementation(() => {
        sshEnded(
          Object.assign(new Error('channel 0: open failed'), {
            code: 'SSH_FORWARD_FAILED',
          })
        );

        return Promise.reject(
          Object.assign(new Error('Premature close'), {
            code: 'ERR_STREAM_PREMATURE_CLOSE',
          })
        );
      });

      const { error } = await connectionStack.listDatabases();

      expect(error).toMatchObject({
        detail: {
          reason: ConnectionFailure.sshForwardFailed,
          host: 'db.example.org',
          port: 3306,
        },
      });
    });

    test('a database that refuses the connection closes the tunnel', async () => {
      mocks.createConnection.mockRejectedValue(
        Object.assign(new Error('nope'), { code: 'ER_ACCESS_DENIED_ERROR' })
      );

      const { error } = await connectionStack.listDatabases();

      expect(error).toMatchObject({
        detail: {
          reason: ConnectionFailure.accessDenied,
          host: 'db.example.org',
        },
      });
      expect(stream.destroy).toHaveBeenCalled();
    });
  });

  test('queries racing for the same connection share one handshake', async () => {
    mocks.createConnection.mockResolvedValue(fakeConnection());

    // what React Router does with the loaders of a `/connections/x/db/tables/t`
    await Promise.all([
      connectionStack.listDatabases(),
      connectionStack.listTables('some-database'),
    ]);

    expect(mocks.createConnection).toHaveBeenCalledTimes(1);
  });

  test('a handshake that fails is answered, not thrown', async () => {
    mocks.createConnection.mockRejectedValue(timeout());

    const { result, error } = await connectionStack.listDatabases();

    expect(result).toBeUndefined();
    expect(error).toMatchObject({
      detail: {
        kind: 'connection',
        reason: ConnectionFailure.timeout,
        host: 'db.example.org',
        // the deadline travels with the failure, so the message can name it
        timeoutMs: 10_000,
      },
    });
  });

  test('racing queries fail once, on one attempt', async () => {
    mocks.createConnection.mockRejectedValue(timeout());

    const [first, second] = await Promise.all([
      connectionStack.listDatabases(),
      connectionStack.listTables('some-database'),
    ]);

    expect(mocks.createConnection).toHaveBeenCalledTimes(1);
    expect(first.error).toBeDefined();
    expect(second.error).toBeDefined();
  });

  test('a query on a socket the server dropped is retried on a fresh one', async () => {
    const dropped = fakeConnection();

    // what mysql2 answers on a connection the server closed under us, and it
    // says it in the message alone — no code, no class
    dropped.query.mockRejectedValue(
      new Error("Can't add new command when connection is in closed state")
    );

    mocks.createConnection
      .mockResolvedValueOnce(dropped)
      .mockResolvedValueOnce(fakeConnection());

    const { error } = await connectionStack.listDatabases();

    expect(error).toBeUndefined();
    expect(mocks.createConnection).toHaveBeenCalledTimes(2);
  });

  test('a socket that is gone twice is retried once, then answered', async () => {
    const dropped = () => {
      const connection = fakeConnection();

      connection.query.mockRejectedValue(
        new Error("Can't add new command when connection is in closed state")
      );

      return connection;
    };

    mocks.createConnection.mockResolvedValue(dropped());

    const { error } = await connectionStack.listDatabases();

    expect(error).toBeDefined();
    // two handshakes and no more: a retry that loses its socket too is an
    // answer, not a reason to keep opening connections
    expect(mocks.createConnection).toHaveBeenCalledTimes(2);
  });

  test('a query that the server refused is answered, never retried', async () => {
    const connection = fakeConnection();

    connection.query.mockRejectedValue(
      Object.assign(new Error("Table 'shop.nope' doesn't exist"), {
        code: 'ER_NO_SUCH_TABLE',
      })
    );

    mocks.createConnection.mockResolvedValue(connection);

    const { error } = await connectionStack.listDatabases();

    expect(error).toBeDefined();
    // one handshake, one query: a statement the server understood and refused
    // is not something a second connection would answer differently
    expect(mocks.createConnection).toHaveBeenCalledTimes(1);
    expect(connection.query).toHaveBeenCalledTimes(1);
  });

  test('a failed attempt is forgotten, so a later query tries again', async () => {
    mocks.createConnection
      .mockRejectedValueOnce(timeout())
      .mockResolvedValueOnce(fakeConnection());

    const failed = await connectionStack.listDatabases();
    const retried = await connectionStack.listDatabases();

    expect(failed.error).toBeDefined();
    expect(retried.error).toBeUndefined();
    expect(mocks.createConnection).toHaveBeenCalledTimes(2);
  });
});

describe('testing the connection a form describes', () => {
  const connection = {
    on: vi.fn(),
    end: vi.fn().mockResolvedValue(undefined),
    query: vi.fn(),
  };

  const SERVER = {
    name: 'docker (dev)',
    engine: DatabaseEngine.MySQL,
    host: '127.0.0.1',
    port: 13306,
    user: 'root',
    password: '',
  } as const;

  beforeEach(async () => {
    await connectionStack.closeAllConnections();
    mocks.createConnection.mockReset().mockResolvedValue(connection);
    connection.end.mockClear();
    mocks.connections = {
      'docker-dev': {
        ...SERVER,
        slug: 'docker-dev',
        password: 'encrypted-stored',
      },
    };
  });

  test('connects with the password typed, then closes', async () => {
    expect(
      await connectionStack.testConnection({
        connection: { ...SERVER, password: 'typed' },
        storedSlug: 'docker-dev',
      })
    ).toEqual({ result: undefined, error: undefined });

    expect(mocks.createConnection).toHaveBeenCalledWith(
      expect.objectContaining({ host: '127.0.0.1', password: 'typed' })
    );
    expect(connection.end).toHaveBeenCalled();
  });

  test('an empty password is the stored one, decrypted', async () => {
    await connectionStack.testConnection({
      connection: SERVER,
      storedSlug: 'docker-dev',
    });

    expect(mocks.createConnection).toHaveBeenCalledWith(
      expect.objectContaining({ password: 'stored' })
    );
  });

  test('a new connection with no password connects without one', async () => {
    await connectionStack.testConnection({ connection: SERVER });

    expect(mocks.createConnection).toHaveBeenCalledWith(
      expect.objectContaining({ password: '' })
    );
  });

  test('the tested connection is not the one queries run on', async () => {
    await connectionStack.testConnection({
      connection: SERVER,
      storedSlug: 'docker-dev',
    });
    connectionStack.onConnectionSlugChanged('docker-dev', undefined);
    await connectionStack.listDatabases();

    expect(mocks.createConnection).toHaveBeenCalledTimes(2);
  });

  test('the database, the encryption and the SSH server are the ones typed', async () => {
    mocks.openTunnel.mockReset().mockResolvedValue({
      stream: { destroy: vi.fn() },
      ended: Promise.resolve(undefined),
    });
    mocks.forTunnel
      .mockReset()
      .mockResolvedValue({ env: {}, release: vi.fn() });
    mocks.pgClient.mockReset().mockImplementation(function () {
      return {
        connect: vi.fn().mockResolvedValue(undefined),
        on: vi.fn(),
        end: vi.fn().mockResolvedValue(undefined),
      };
    });

    const { error } = await connectionStack.testConnection({
      connection: {
        ...SERVER,
        engine: DatabaseEngine.PostgreSQL,
        database: 'tiana_dev',
        ssl: SslMode.Require,
        ssh: { host: 'bastion.example.org', port: 2222, user: 'me' },
      },
    });

    expect(error).toBeUndefined();
    expect(mocks.openTunnel).toHaveBeenCalledWith(
      { host: 'bastion.example.org', port: 2222, user: 'me' },
      { host: '127.0.0.1', port: 13306 },
      expect.anything()
    );
    expect(mocks.pgClient).toHaveBeenCalledWith(
      expect.objectContaining({
        database: 'tiana_dev',
        ssl: { rejectUnauthorized: false },
      })
    );
  });

  test('a refused handshake answers why', async () => {
    mocks.createConnection.mockRejectedValue(
      Object.assign(new Error('Access denied'), {
        code: 'ER_ACCESS_DENIED_ERROR',
      })
    );

    const { error } = await connectionStack.testConnection({
      connection: SERVER,
    });

    expect(error).toMatchObject({
      detail: {
        kind: 'connection',
        reason: ConnectionFailure.accessDenied,
        host: '127.0.0.1',
        port: 13306,
      },
    });
  });

  test('a file that does not exist answers why', async () => {
    const { error } = await connectionStack.testConnection({
      connection: {
        name: 'notes',
        engine: DatabaseEngine.SQLite,
        file: join(tmpdir(), 'tiana-no-such-dir', 'notes.db'),
      },
    });

    expect(error).toMatchObject({
      detail: { reason: ConnectionFailure.cannotOpenFile },
    });
  });

  test('a malformed request is thrown, not answered', async () => {
    await expect(
      connectionStack.testConnection({ connection: { ...SERVER, port: 0 } })
    ).rejects.toThrow();
  });
});
