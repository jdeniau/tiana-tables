import type { Duplex } from 'node:stream';
import log from 'electron-log';
import pg from 'pg';
import invariant from 'tiny-invariant';
import { z } from 'zod';
import type { Driver, DriverConnection, ServerConnectionParams } from '..';
import { NetworkErrorCode } from '../../../networkErrorCode';
import type { ColumnOrigin, ResultField } from '../../resultField';
import { asSqlError } from '../../sqlError';
import { SslMode } from '../../sslMode';
import type { QueryReturnType, ResultRow, SqlBoundValue } from '../../types';
import { type CatalogColumn, columnOrigins } from './columnOrigins';
import { toFieldKind } from './fieldKind';
import { toPositional } from './namedPlaceholders';

/** The two fields read here of a `pg` column, of the seven it ships: `columnOrigins` reads its two numbers. */
type PostgresField = Pick<pg.FieldDef, 'name' | 'dataTypeID'>;

/**
 * What `pg` answered, in the shape the app reads.
 *
 * A statement that selects columns answers rows, `UPDATE … RETURNING` included,
 * and so does `SELECT FROM t`, whose rows have no column;
 * any other answers the rows it touched. PostgreSQL hands no generated key
 * back without `RETURNING`.
 */
function toQueryReturn(result: pg.QueryResult): QueryReturnType {
  // a `SELECT FROM t` finding nothing reads as a write: pg answers it as a `CREATE TABLE … AS` of no row
  if (result.fields.length > 0 || result.rows.length > 0) {
    return result.rows as Array<ResultRow>;
  }

  return { affectedRows: result.rowCount ?? 0, insertId: null };
}

/** The columns of a result, as the renderer reads them, each with the origin of its rank. */
function toResultFields(
  fields: Array<PostgresField>,
  origins: ReadonlyArray<ColumnOrigin | null>
): Array<ResultField> {
  return fields.map((field, index) => ({
    name: field.name,
    origin: origins[index],
    kind: toFieldKind(field.dataTypeID),
  }));
}

/** Each column asked, with the names the catalog gives its schema, its relation and itself. */
const CATALOG_COLUMNS_SQL =
  'SELECT a.attrelid, a.attnum, n.nspname, c.relname, a.attname ' +
  'FROM unnest($1::oid[], $2::int2[]) AS k (relid, num) ' +
  'JOIN pg_catalog.pg_attribute a ON a.attrelid = k.relid AND a.attnum = k.num ' +
  'JOIN pg_catalog.pg_class c ON c.oid = a.attrelid ' +
  'JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace';

const catalogColumnsSchema: z.ZodType<Array<CatalogColumn>> = z.array(
  z.object({
    attrelid: z.number(),
    attnum: z.number(),
    nspname: z.string(),
    relname: z.string(),
    attname: z.string(),
  })
);

/** A statement the server refused carries a SQLSTATE `code`, and `pg` builds it as a `DatabaseError`. */
function asServerError(error: unknown): unknown {
  if (!(error instanceof pg.DatabaseError) || error.code === undefined) {
    return error;
  }

  return asSqlError(error, { code: error.code, sqlState: error.code });
}

/**
 * The connection timeout, which `pg` throws with a message and no `code`:
 * given the code a network timeout has, it is classified as one.
 */
function asTimeout(error: unknown): unknown {
  if (
    error instanceof Error &&
    !('code' in error) &&
    /timeout/i.test(error.message)
  ) {
    return Object.assign(error, { code: NetworkErrorCode.TimedOut });
  }

  return error;
}

/**
 * Whether `pg` refused a query for want of a socket, which it only says in a message.
 * Measured: `… is not queryable` once the server or the app ended it, `Connection terminated` mid-query.
 */
function isConnectionLost(error: unknown): boolean {
  return (
    error instanceof Error &&
    /is not queryable|Connection terminated/.test(error.message)
  );
}

/**
 * The types `pg` decodes, each into what the app reads it as: the rest stays as the server spells it.
 *
 * A boolean, a number and bytes as a `Buffer`, as mysql2 answers them.
 * A date and JSON stay text, as mysql2's `dateStrings` and `jsonStrings` answer them:
 * a `Date` would drop the microseconds, parsed JSON an integer past 2^53.
 * `pg` would also decode an array, an interval or a point into
 * objects that no editor can write back: `{math,poetry}` is what PostgreSQL reads.
 */
const DECODED: ReadonlySet<number> = new Set(
  (['BOOL', 'INT2', 'INT4', 'OID', 'FLOAT4', 'FLOAT8', 'BYTEA'] as const).map(
    (name) => pg.types.builtins[name]
  )
);

const types = {
  getTypeParser: ((oid: number, format?: 'text' | 'binary') =>
    DECODED.has(oid)
      ? pg.types.getTypeParser(oid, format)
      : (value: string) => value) as typeof pg.types.getTypeParser,
};

/** The TLS options of each mode: `true` is Node's own check, of the chain and of the host name. */
const SSL_OPTIONS: Readonly<Record<SslMode, pg.ClientConfig['ssl']>> = {
  [SslMode.Disable]: false,
  [SslMode.Require]: { rejectUnauthorized: false },
  [SslMode.VerifyFull]: true,
};

/** `pg` drives its stream as a `net.Socket`, which a tunnel is not: already open, connecting it is announcing it. */
function asSocket(stream: Duplex): Duplex {
  return Object.assign(stream, {
    setNoDelay: () => stream,
    setKeepAlive: () => stream,
    connect: () => {
      process.nextTick(() => stream.emit('connect'));

      return stream;
    },
  });
}

export const postgresDriver: Driver<ServerConnectionParams> = {
  async connect(params, options) {
    // a PostgreSQL connection opens one database, and browses its schemas
    invariant(params.database, 'A PostgreSQL connection names a database');

    const { stream } = params;

    const client = new pg.Client({
      host: params.host,
      port: params.port,
      user: params.user,
      password: params.password,
      database: params.database,
      stream: stream && (() => asSocket(stream)),
      ssl: SSL_OPTIONS[params.ssl],
      connectionTimeoutMillis: options.connectTimeoutMs,
      types,
    });

    try {
      await client.connect();
    } catch (error) {
      throw asTimeout(error);
    }

    client.on('end', options.onClosed);

    const originsOf = columnOrigins(async (columns) => {
      const { rows } = await client.query({
        text: CATALOG_COLUMNS_SQL,
        values: [
          columns.map(({ tableID }) => tableID),
          columns.map(({ columnID }) => columnID),
        ],
      });

      return catalogColumnsSchema.parse(rows);
    });

    client.on('error', (error) => {
      log.error(error);

      // end it here: the `end` event that follows is what makes the stack open
      // a fresh connection on the next query
      client.end();
    });

    return {
      query: async (statement) => {
        const { text, values } =
          statement.values === undefined
            ? { text: statement.sql, values: undefined }
            : toPositional(statement.sql, statement.values);

        // `queryMode` is missing from `@types/pg`, which types `rowMode` as required when given
        const config: pg.QueryConfig<Array<SqlBoundValue>> & {
          rowMode?: 'array';
          queryMode: 'extended';
        } = {
          text,
          values,
          rowMode: statement.rowsAsArray ? 'array' : undefined,
          // the simple protocol would run `SELECT 1; DROP …` as two statements:
          // the extended one refuses it, as mysql2 does without `multipleStatements`
          queryMode: 'extended',
        };

        const run = async (): ReturnType<DriverConnection['query']> => {
          const result = await client.query(config);
          const origins = await originsOf(result.fields, result.command);

          return [
            toQueryReturn(result),
            toResultFields(result.fields, origins),
          ];
        };

        try {
          if (options.statementTimeoutMs === undefined) {
            return await run();
          }

          // PgBouncer refuses `statement_timeout` at connection, and a session `SET`
          // would reach the next client of the server connection it lends
          await client.query('BEGIN');

          try {
            await client.query(
              `SET LOCAL statement_timeout = ${options.statementTimeoutMs}`
            );

            return await run();
          } finally {
            await client.query('ROLLBACK');
          }
        } catch (error) {
          throw asServerError(error);
        }
      },

      end: () => client.end(),

      isConnectionLost,
    };
  },

  countsApart: true,
};

export const testables = {
  SSL_OPTIONS,
  asServerError,
  asTimeout,
  isConnectionLost,
  toQueryReturn,
  toResultFields,
  types,
};
