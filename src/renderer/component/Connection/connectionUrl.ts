import { DatabaseEngine, type ServerEngine } from '../../../sql/engine';
import { SslMode } from '../../../sql/sslMode';
import type { ServerConnection } from '../../../sql/types';
import { DEFAULT_POSTGRES_DATABASE, SERVER_DEFAULTS } from './serverDefaults';

/** What a connection URL fills in the form: a field it leaves out keeps its value. */
export interface ConnectionUrlFields {
  engine: ServerEngine;
  host: string;
  port?: number;
  user?: string;
  password?: string;
  database?: string;
  ssl?: SslMode;
}

const ENGINE_BY_SCHEME: ReadonlyMap<string, ServerEngine> = new Map([
  ['postgres:', DatabaseEngine.PostgreSQL],
  ['postgresql:', DatabaseEngine.PostgreSQL],
  ['mysql:', DatabaseEngine.MySQL],
  ['mariadb:', DatabaseEngine.MySQL],
]);

interface UrlFormat {
  /** the query parameter its clients read the SSL mode from */
  sslParam: string;
  /** its modes, lower-cased, mapped only where they mean the same as ours */
  sslModes: ReadonlyMap<string, SslMode>;
  /** whether the path names a database the connection keeps */
  readsDatabase: boolean;
}

/** How each engine's clients spell a URL: libpq's for PostgreSQL, MySQL Shell's for MySQL. */
const URL_FORMAT: Readonly<Record<ServerEngine, UrlFormat>> = {
  [DatabaseEngine.MySQL]: {
    sslParam: 'ssl-mode',
    sslModes: new Map([
      ['disabled', SslMode.Disable],
      ['required', SslMode.Require],
      ['verify_identity', SslMode.VerifyFull],
    ]),
    readsDatabase: false,
  },
  [DatabaseEngine.PostgreSQL]: {
    sslParam: 'sslmode',
    sslModes: new Map([
      ['disable', SslMode.Disable],
      ['require', SslMode.Require],
      ['verify-full', SslMode.VerifyFull],
    ]),
    readsDatabase: true,
  },
};

/** The fields a URL like `postgres://user:password@host:5432/database` holds, or null when it is not one. */
export function parseConnectionUrl(text: string): ConnectionUrlFields | null {
  let url: URL;

  try {
    url = new URL(text);
  } catch {
    return null;
  }

  const engine = ENGINE_BY_SCHEME.get(url.protocol);
  // an IPv6 address keeps the brackets of the URL
  const host = url.hostname.replace(/^\[(.*)\]$/, '$1');

  if (engine === undefined || host === '') {
    return null;
  }

  const format = URL_FORMAT[engine];
  const ssl = format.sslModes.get(
    url.searchParams.get(format.sslParam)?.toLowerCase() ?? ''
  );

  try {
    // the credentials and the path stay percent-encoded in a URL
    const user = decodeURIComponent(url.username);
    const password = decodeURIComponent(url.password);
    const database = decodeURIComponent(url.pathname.replace(/^\//, ''));

    return {
      engine,
      host,
      ...(url.port !== '' && { port: Number(url.port) }),
      ...(user !== '' && { user }),
      ...(password !== '' && { password }),
      ...(format.readsDatabase && database !== '' && { database }),
      ...(ssl !== undefined && { ssl }),
    };
  } catch {
    // a `%` not followed by two hex digits
    return null;
  }
}

/** The connection a URL describes, what it leaves out taken from the engine's defaults, as the form would. */
export function connectionFromUrl(
  { engine, host, port, user, password, database, ssl }: ConnectionUrlFields,
  identity: Pick<ServerConnection, 'name' | 'group'>
): Omit<ServerConnection, 'slug'> {
  return {
    ...identity,
    engine,
    host,
    port: port ?? SERVER_DEFAULTS[engine].port,
    user: user ?? SERVER_DEFAULTS[engine].user,
    password: password ?? '',
    ...(URL_FORMAT[engine].readsDatabase && {
      database: database ?? DEFAULT_POSTGRES_DATABASE,
    }),
    ssl: ssl ?? SslMode.Disable,
  };
}
