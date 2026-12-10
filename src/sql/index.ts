import log from 'electron-log';
import invariant from 'tiny-invariant';
import { z } from 'zod';
import { getConfiguration } from '../configuration';
import { decryptPassword } from '../configuration/encryption';
import { SQL_CHANNEL } from '../preload/sqlChannel';
import { askpassServer } from '../ssh/askpass/ipc';
import { type OpenedTunnel, openTunnel } from '../ssh/tunnel';
import {
  KEYRING_LOCKED,
  PASSWORD_UNREADABLE,
  asConnectionError,
} from './connectionError';
import { COUNT_TIMEOUT_MS } from './countRows';
import { deleteRowsRequestSchema } from './deleteRows';
import { getDialect } from './dialect';
import {
  type ColumnDetail,
  type ForeignKey,
  type Relation,
  type ServerTimeZoneName,
  type TableStructureRow,
} from './dialect/metadata';
import type { ReadQuery } from './dialect/readQuery';
import type { Dialect } from './dialect/types';
import { loadDriver } from './driver';
import type { ConnectOptions, DriverConnection } from './driver';
import { opensFile } from './engine';
import {
  QueryResultOrError,
  ResultOrError,
  encodeError,
} from './errorSerializer';
import { type InsertedRow, insertRowRequestSchema } from './insertRow';
import { type SelectedLabels, selectLabelsRequestSchema } from './selectLabels';
import { type SelectedRow, selectRowRequestSchema } from './selectRow';
import { SslMode } from './sslMode';
import { toTableStructure } from './tableStructure';
import { testConnectionRequestSchema } from './testConnection';
import {
  type ConnectionObject,
  type FileConnection,
  QueryResult,
  QueryReturnType,
  type ServerConnection,
  SqlBoundValues,
  isWriteResult,
} from './types';
import { UpdateCellOutcome, UpdateCellRequest } from './updateCell';

/**
 * How long a handshake is given before we call it off.
 *
 * mysql2 applies the same 10 s of its own when nothing is passed, but an
 * implicit deadline is one we cannot name in an error message nor change.
 */
const CONNECT_TIMEOUT_MS = 10_000;

/** A tested connection is closed by the test itself, so nobody needs telling. */
const TEST_OPTIONS: ConnectOptions = {
  connectTimeoutMs: CONNECT_TIMEOUT_MS,
  onClosed: () => {},
};

/** rows read as arrays: the key, then the label */
const labelRowsSchema = z.array(z.tuple([z.unknown(), z.unknown()]));

/** one row of one column: a number, or its text from `pg`, which decodes no `bigint` */
const countRowsSchema = z.tuple([z.tuple([z.coerce.number().int()])]);

/** Connections opened alike, by slug, and the delay past which their server cuts a statement. */
interface OpenedConnections {
  bySlug: Map<string, Promise<DriverConnection>>;
  statementTimeoutMs?: number;
}

class ConnectionStack {
  /**
   * The open connections, and the ones still being opened: the promise is
   * stored *before* the handshake, so the loaders React Router runs in
   * parallel share one attempt — and one failure — instead of each opening
   * their own socket. A rejected attempt is removed right away, so a failure
   * is never cached and never retried on its own.
   */
  #connections: OpenedConnections = { bySlug: new Map() };

  /** Where a count runs when its driver sets `countsApart` and no SSH server stands between, opened at the first count. */
  #counting: OpenedConnections = {
    bySlug: new Map(),
    statementTimeoutMs: COUNT_TIMEOUT_MS,
  };

  #currentConnectionSlug: string | undefined;

  /**
   * The database the renderer last announced, kept for the menu state only.
   *
   * It must never be used to build a query: the loaders that announce it and
   * the loaders that query run in parallel, so a query built on it would race
   * the announcement. Every database-scoped handler below takes the database
   * name as a parameter instead.
   */
  #databaseName: string | undefined;

  // List of IPC events and their handlers
  #ipcMainHandler = {
    [SQL_CHANNEL.EXECUTE_QUERY]: this.executeQueryAndRetry,
    [SQL_CHANNEL.LIST_DATABASES]: this.listDatabases,
    [SQL_CHANNEL.LIST_TABLES]: this.listTables,
    [SQL_CHANNEL.GET_FOREIGN_KEYS]: this.getForeignKeys,
    [SQL_CHANNEL.GET_PRIMARY_KEY_COLUMNS]: this.getPrimaryKeyColumns,
    [SQL_CHANNEL.GET_ALL_COLUMNS]: this.getAllColumns,
    [SQL_CHANNEL.GET_TABLE_STRUCTURE]: this.getTableStructure,
    [SQL_CHANNEL.GET_SERVER_TIME_ZONE]: this.getServerTimeZone,
    [SQL_CHANNEL.UPDATE_CELL]: this.updateCell,
    [SQL_CHANNEL.INSERT_ROW]: this.insertRow,
    [SQL_CHANNEL.DELETE_ROWS]: this.deleteRows,
    [SQL_CHANNEL.SELECT_ROW]: this.selectRow,
    [SQL_CHANNEL.COUNT_ROWS]: this.countRows,
    [SQL_CHANNEL.SELECT_LABELS]: this.selectLabels,
    [SQL_CHANNEL.TEST_CONNECTION]: this.testConnection,
    [SQL_CHANNEL.CLOSE]: this.closeConnection,
    [SQL_CHANNEL.CLOSE_ALL]: this.closeAllConnections,
  };

  #ipcMainOn = {
    [SQL_CHANNEL.ON_CONNECTION_CHANGED]: this.onConnectionSlugChanged,
  };

  get currentConnectionSlug(): string | undefined {
    return this.#currentConnectionSlug;
  }

  get databaseName(): string | undefined {
    return this.#databaseName;
  }

  bindIpcMain(ipcMain: Electron.IpcMain): void {
    for (const [channel, handler] of Object.entries(this.#ipcMainHandler)) {
      ipcMain.handle(channel, (event, ...args: Array<unknown>) =>
        // convert the first argument to senderId and bind the rest
        // @ts-expect-error issue with strict type in tsconfig, but seems to work at runtime
        handler.bind(this)(...args)
      );
    }

    for (const [channel, handler] of Object.entries(this.#ipcMainOn)) {
      ipcMain.on(channel, (event, ...args: Array<unknown>) =>
        // convert the first argument to senderId and bind the rest
        // @ts-expect-error issue with strict type in tsconfig, but seems to work at runtime
        handler.bind(this)(...args)
      );
    }
  }

  /** The connection queries are currently sent to. */
  #currentConnection(): ConnectionObject {
    invariant(this.#currentConnectionSlug, 'Connection slug is required');

    const connection =
      getConfiguration().connections[this.#currentConnectionSlug];

    invariant(
      connection,
      `Connection "${this.#currentConnectionSlug}" not found`
    );

    return connection;
  }

  /** The SQL text of the connection queries are currently sent to. */
  #dialect(): Dialect {
    return getDialect(this.#currentConnection().engine);
  }

  /**
   * Run a read and parse its answer.
   * A write summary means the dialect sent something that is not a question.
   */
  async #answer<Answer>(query: ReadQuery<Answer>): Promise<Answer> {
    const [rows] = await this.#send(query.sql, false, query.values);

    if (isWriteResult(rows)) {
      throw new Error(`A read query wrote rows instead of reading them`);
    }

    return query.answer(rows);
  }

  /**
   * Ask the server about itself, encoding a failure:
   * the renderer cannot catch one across IPC.
   */
  async #ask<T>(question: () => Promise<T>): ResultOrError<T> {
    try {
      return { result: await question(), error: undefined };
    } catch (error) {
      return { result: undefined, error: encodeError(error) };
    }
  }

  /**
   * Sorted here, by code unit, as `SHOW DATABASES` did:
   * a server's collation would put `user_role` after `users`, and differ per engine.
   */
  async listDatabases(): ResultOrError<Array<string>> {
    return this.#ask(async () =>
      (await this.#answer(this.#dialect().metadata.listDatabases())).sort()
    );
  }

  /** Sorted by name, by code unit, as `listDatabases`. */
  async listTables(databaseName: string): ResultOrError<Array<Relation>> {
    invariant(databaseName, 'Database name is required');

    // no two relations of a database share a name, so no pair compares equal
    return this.#ask(async () =>
      (
        await this.#answer(this.#dialect().metadata.listTables(databaseName))
      ).sort((a, b) => (a.name < b.name ? -1 : 1))
    );
  }

  /** The columns of the primary key, in the order the key declares them. */
  async getPrimaryKeyColumns(
    databaseName: string,
    tableName: string
  ): ResultOrError<Array<string>> {
    invariant(databaseName, 'Database name is required');
    invariant(tableName, 'Table name is required');

    return this.#ask(() =>
      this.#answer(
        this.#dialect().metadata.listPrimaryKeyColumns(databaseName, tableName)
      )
    );
  }

  async getForeignKeys(databaseName: string): ResultOrError<Array<ForeignKey>> {
    invariant(databaseName, 'Database name is required');

    return this.#ask(() =>
      this.#answer(this.#dialect().metadata.listForeignKeys(databaseName))
    );
  }

  /** Every column of every table of a database. */
  async getAllColumns(
    databaseName: string
  ): ResultOrError<Array<ColumnDetail>> {
    invariant(databaseName, 'Database name is required');

    return this.#ask(() =>
      this.#answer(this.#dialect().metadata.listColumns(databaseName))
    );
  }

  /** Every column of one table, as the structure page shows them. */
  async getTableStructure(
    databaseName: string,
    tableName: string
  ): QueryResultOrError<Array<TableStructureRow>> {
    invariant(databaseName, 'Database name is required');
    invariant(tableName, 'Table name is required');

    return this.#ask(async () => {
      const { metadata } = this.#dialect();
      const columns = await this.#answer(
        metadata.describeTable(databaseName, tableName)
      );
      const foreignKeys = await this.#answer(
        metadata.listForeignKeys(databaseName)
      );

      return toTableStructure(databaseName, tableName, columns, foreignKeys);
    });
  }

  /** The zone of the session, which a statement run later may change (`SET time_zone`). */
  async getServerTimeZone(): ResultOrError<ServerTimeZoneName> {
    return this.#ask(() =>
      this.#answer(this.#dialect().metadata.serverTimeZone())
    );
  }

  /**
   * Write one cell, and report whether the row still held what the grid showed.
   *
   * The write is guarded on the value the row was loaded with, so a cell
   * changed by someone else in the meantime is not silently overwritten. What
   * happened is then read back from the server: the value to display, and —
   * when the write matched nothing — the reason why.
   *
   * The read is not in a transaction with the write on purpose: it only feeds
   * the message shown to the user, and a value that is one write stale there
   * costs nothing, whereas holding a transaction open on the shared connection
   * would.
   */
  async updateCell(
    request: UpdateCellRequest
  ): ResultOrError<UpdateCellOutcome> {
    return this.#ask(async () => {
      const guarded = this.#dialect().guardedUpdate(request);
      const [written] = await this.#send(
        guarded.write.sql,
        false,
        guarded.write.values
      );

      return (
        guarded.outcomeOfWrite(written) ??
        guarded.outcomeOfReadBack(written, await this.#answer(guarded.readBack))
      );
    });
  }

  /**
   * Insert one row, and answer it as the server stored it: its defaults, its
   * generated key and its types filled, which the typed values do not tell.
   */
  async insertRow(request: unknown): ResultOrError<InsertedRow> {
    // a malformed request is our bug, thrown rather than encoded as the server's answer
    const parsed = insertRowRequestSchema.parse(request);

    return this.#ask(async () => {
      const insert = this.#dialect().insertRow(parsed);
      const [written, fields] = await this.#send(
        insert.write.sql,
        false,
        insert.write.values
      );

      if (!isWriteResult(written)) {
        return { fields, row: written[0] ?? null };
      }

      invariant(insert.readBack, 'An INSERT answering no row is read back');

      const readBack = insert.readBack(written);

      if (!readBack) {
        return { fields: [], row: null };
      }

      const [rows, readFields] = await this.#send(
        readBack.sql,
        false,
        readBack.values
      );

      invariant(!isWriteResult(rows), 'A SELECT answers rows');

      return { fields: readFields, row: rows[0] ?? null };
    });
  }

  /** Delete rows by their primary key, answering how many the server deleted. */
  async deleteRows(request: unknown): ResultOrError<number> {
    // a malformed request is our bug, thrown rather than encoded as the server's answer
    const parsed = deleteRowsRequestSchema.parse(request);

    return this.#ask(async () => {
      const query = this.#dialect().deleteRows(parsed);
      const [written] = await this.#send(query.sql, false, query.values);

      invariant(isWriteResult(written), 'A DELETE answers a write summary');

      return written.affectedRows;
    });
  }

  /** The row a key points at, with its fields, or no row when none holds it. */
  async selectRow(request: unknown): ResultOrError<SelectedRow> {
    // a malformed request is our bug, thrown rather than encoded as the server's answer
    const parsed = selectRowRequestSchema.parse(request);

    return this.#ask(async () => {
      const query = this.#dialect().selectRow(parsed);
      const [rows, fields] = await this.#send(query.sql, false, query.values);

      invariant(!isWriteResult(rows), 'A SELECT answers rows');

      return { fields, row: rows[0] ?? null };
    });
  }

  /** How many rows hold every value of the key. */
  async countRows(request: unknown): ResultOrError<number> {
    // a malformed request is our bug, thrown rather than encoded as the server's answer
    const parsed = selectRowRequestSchema.parse(request);

    return this.#ask(async () => {
      const query = this.#dialect().countRows(parsed);
      const [rows] = await this.#sendOn(
        await this.#countingConnections(),
        query.sql,
        true,
        query.values
      );
      const [[count]] = countRowsSchema.parse(rows);

      return count;
    });
  }

  /** The connections a count of the current connection runs on. */
  async #countingConnections(): Promise<OpenedConnections> {
    const connection = this.#currentConnection();
    const driver = await loadDriver(connection.engine);
    // through SSH, a connection of its own would log in to the SSH server a second time
    const tunnelled = 'ssh' in connection && connection.ssh !== undefined;

    return driver.countsApart && !tunnelled
      ? this.#counting
      : this.#connections;
  }

  /** The rows the keys point at, each with the start of its label; a key pointing at no row has none. */
  async selectLabels(request: unknown): ResultOrError<SelectedLabels> {
    // a malformed request is our bug, thrown rather than encoded as the server's answer
    const parsed = selectLabelsRequestSchema.parse(request);

    return this.#ask(async () => {
      const column = this.#dialect().selectLabelColumn(parsed);
      const [, [labelField]] = await this.#send(
        column.sql,
        true,
        column.values
      );
      const query = this.#dialect().selectLabels(parsed);
      const [rows] = await this.#send(query.sql, true, query.values);

      return {
        kind: labelField.kind,
        labels: labelRowsSchema
          .parse(rows)
          .map(([key, label]) => ({ key, label })),
      };
    });
  }

  /** Send one statement on the connection the editor's statements run on. */
  #send(
    query: string,
    rowsAsArray: boolean,
    values: SqlBoundValues | undefined
  ): QueryResult {
    return this.#sendOn(this.#connections, query, rowsAsArray, values);
  }

  /**
   * Send one statement on a connection of `opened`, reopening one the server dropped.
   * Throws, handshake failures included.
   */
  async #sendOn(
    opened: OpenedConnections,
    query: string,
    rowsAsArray: boolean,
    values: SqlBoundValues | undefined
  ): QueryResult {
    invariant(this.#currentConnectionSlug, 'Connection slug is required');

    const connectionSlug = this.#currentConnectionSlug;

    for (let attempt = 0; ; attempt++) {
      let connection: DriverConnection | undefined;

      try {
        connection = await this.#getConnection(connectionSlug, opened);

        log.debug(`Execute query on "${connectionSlug}": "${query}"`);

        return await connection.query({ sql: query, rowsAsArray, values });
      } catch (error) {
        // A socket the server dropped is worth one fresh connection; a
        // statement it refused is not, and neither is a second drop. Only the
        // connection that failed can tell the two apart, which is why the
        // question is asked here rather than a layer up.
        const worthRetrying =
          attempt === 0 && connection?.isConnectionLost(error) === true;

        if (!worthRetrying) {
          throw error;
        }

        opened.bySlug.delete(connectionSlug);
      }
    }
  }

  /**
   * `values` fills the named placeholders of the query. Only queries built here
   * use them — the editor sends plain SQL — and they are what keeps a value
   * typed by the user out of the SQL text itself.
   */
  async executeQueryAndRetry<T extends QueryReturnType = QueryReturnType>(
    query: string,
    rowsAsArray = false,
    values?: SqlBoundValues
  ): QueryResultOrError<T> {
    try {
      const [rows, fields] = await this.#send(query, rowsAsArray, values);

      // nothing between here and the socket read the query, so the shape is
      // the caller's to name
      return { result: [rows as T, fields], error: undefined };
    } catch (error) {
      return { result: undefined, error: encodeError(error) };
    }
  }

  async onConnectionSlugChanged(
    connectionSlug: string | undefined,
    databaseName: string | undefined
  ): Promise<void> {
    log.debug(`Connection changed to "${connectionSlug}:${databaseName}"`);

    this.#currentConnectionSlug = connectionSlug;
    this.#databaseName = databaseName;
  }

  /** Close one connection, with the one its counts run on, leaving the others open. Unknown slug: nothing to do. */
  async closeConnection(connectionSlug: string): Promise<void> {
    await Promise.all(
      [this.#connections, this.#counting].map(async ({ bySlug }) => {
        const connectionPromise = bySlug.get(connectionSlug);

        if (!connectionPromise) {
          return;
        }

        bySlug.delete(connectionSlug);

        try {
          const connection = await connectionPromise;

          await connection.end();
        } catch {
          // an attempt that never opened a socket has nothing to close
        }
      })
    );
  }

  /**
   * Open the connection the form describes, then close it: the open ones are left alone.
   * An empty password takes the one stored for `storedSlug`, which the renderer never holds in clear.
   */
  async testConnection(request: unknown): ResultOrError<void> {
    // a malformed request is our bug, thrown rather than encoded as the server's answer
    const { connection, storedSlug } =
      testConnectionRequestSchema.parse(request);
    const stored =
      storedSlug === undefined
        ? undefined
        : getConfiguration().connections[storedSlug];
    const slug = storedSlug ?? connection.name;

    return this.#ask(async () => {
      const opened = opensFile(connection)
        ? await this.#openFile({ ...connection, slug }, TEST_OPTIONS)
        : await this.#reachServer(
            {
              ...connection,
              slug,
              password: stored && !opensFile(stored) ? stored.password : '',
            },
            TEST_OPTIONS,
            connection.password
          );

      await opened.end();
    });
  }

  async closeAllConnections(): Promise<void> {
    const all = [this.#connections, this.#counting];

    // `allSettled`, because a pending or already failed attempt sits in the
    // same map and must not keep the others from being closed.
    await Promise.allSettled(
      all.flatMap(({ bySlug }) =>
        Array.from(bySlug.values()).map((connection) =>
          connection.then((c) => c.end())
        )
      )
    );

    all.forEach(({ bySlug }) => bySlug.clear());
  }

  async #getConnection(
    connectionSlug: string,
    opened: OpenedConnections
  ): Promise<DriverConnection> {
    const pending = opened.bySlug.get(connectionSlug);

    if (pending) {
      return await pending;
    }

    const { connections } = getConfiguration();

    if (!(connectionSlug in connections)) {
      throw new Error(`Connection "${connectionSlug}" not found`);
    }

    const connection = this.#connect(connections[connectionSlug], {
      connectTimeoutMs: CONNECT_TIMEOUT_MS,
      statementTimeoutMs: opened.statementTimeoutMs,
      onClosed: () => {
        log.debug(`Connection to "${connectionSlug}" ended`);
        opened.bySlug.delete(connectionSlug);
      },
    });

    opened.bySlug.set(connectionSlug, connection);

    // A failed attempt is forgotten, so the next query starts a fresh one
    // instead of awaiting a promise that will never resolve. The `catch`
    // handles this branch of the promise; the caller below handles the other.
    connection.catch(() => {
      opened.bySlug.delete(connectionSlug);
    });

    return await connection;
  }

  #connect(
    connection: ConnectionObject,
    options: ConnectOptions
  ): Promise<DriverConnection> {
    log.debug(`Open connection to "${connection.slug}"`);

    return opensFile(connection)
      ? this.#openFile(connection, options)
      : this.#reachServer(connection, options);
  }

  async #openFile(
    { slug, engine, file }: FileConnection,
    options: ConnectOptions
  ): Promise<DriverConnection> {
    const driver = await loadDriver(engine);

    try {
      return await driver.connect({ file }, options);
    } catch (error) {
      log.error(`Could not open "${slug}"`, error);

      throw asConnectionError(error, {
        host: file,
        timeoutMs: CONNECT_TIMEOUT_MS,
      });
    }
  }

  async #reachServer(
    {
      slug,
      name,
      engine,
      host,
      port,
      user,
      password,
      database,
      ssl = SslMode.Disable,
      ssh,
    }: ServerConnection,
    options: ConnectOptions,
    /** typed in the form being tested; empty, the stored `password` is decrypted */
    typedPassword = ''
  ): Promise<DriverConnection> {
    const driver = await loadDriver(engine);
    let tunnel: OpenedTunnel | undefined;
    // until the SSH server lets us through, a failure is the SSH server's, and told at its address
    let reaching: { host: string; port?: number } = { host, port };

    try {
      // the only place the stored password is read back: the configuration holds the ciphertext from end to end, so a keyring that cannot open it costs this connection and never the file
      // opening a connection is also when asking the user to unlock makes sense, and the asynchronous safeStorage is the API that prompts for it
      const decrypted =
        typedPassword === ''
          ? await decryptPassword(password)
          : { status: 'ok' as const, password: typedPassword };

      if (decrypted.status !== 'ok') {
        throw Object.assign(
          new Error(`Could not decrypt the password of "${slug}"`),
          {
            code:
              decrypted.status === 'locked'
                ? KEYRING_LOCKED
                : PASSWORD_UNREADABLE,
          }
        );
      }

      if (ssh) {
        reaching = { host: ssh.host, port: ssh.port };
        const askpass = await askpassServer.forTunnel(name);

        try {
          tunnel = await openTunnel(
            ssh,
            { host, port },
            { timeoutMs: CONNECT_TIMEOUT_MS, env: askpass.env }
          );
        } finally {
          // `ssh` asks its questions before it is authenticated
          askpass.release();
        }

        reaching = { host, port };
      }

      return await driver.connect(
        {
          host,
          port,
          user,
          password: decrypted.password,
          database,
          ssl,
          stream: tunnel?.stream,
        },
        options
      );
    } catch (error) {
      log.error(`Could not connect to "${slug}"`, error);

      // the database is not reached: closing the tunnel ends `ssh`
      tunnel?.stream.destroy();

      // the driver only sees its stream close: what failed beyond the SSH server, `ssh` said
      const cause = (await tunnel?.ended) ?? error;

      throw asConnectionError(cause, {
        ...reaching,
        timeoutMs: CONNECT_TIMEOUT_MS,
      });
    }
  }
}

const connectionStackInstance = new ConnectionStack();

export default connectionStackInstance;
