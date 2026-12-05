import { DatabaseEngine, type ServerEngine } from '../../../sql/engine';

/** What a new connection starts with on each server engine: its usual port and superuser. */
export const SERVER_DEFAULTS: Readonly<
  Record<ServerEngine, { port: number; user: string }>
> = {
  [DatabaseEngine.MySQL]: { port: 3306, user: 'root' },
  [DatabaseEngine.PostgreSQL]: { port: 5432, user: 'postgres' },
};

/** the database every PostgreSQL server is created with */
export const DEFAULT_POSTGRES_DATABASE = 'postgres';
