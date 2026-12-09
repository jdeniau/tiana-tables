import type { DisplayAfterByTable } from './columnOrder';
import { Configuration, DatabaseConfig } from './type';

/** What a connection has saved from its last session, if anything. */
export function getConnectionAppState(
  configuration: Configuration,
  connectionSlug: string
) {
  return configuration.connections[connectionSlug]?.appState;
}

/** What a connection has saved for one of its databases, if anything. */
export function getDatabaseAppState(
  configuration: Configuration,
  connectionSlug: string,
  databaseName: string
): DatabaseConfig | undefined {
  const appState = getConnectionAppState(configuration, connectionSlug);

  return appState?.configByDatabase?.[databaseName];
}

/** The column order the user gave each table of a database. */
export function getDisplayAfterByTable(
  configuration: Configuration,
  connectionSlug: string,
  databaseName: string
): DisplayAfterByTable {
  const tables =
    getDatabaseAppState(configuration, connectionSlug, databaseName)?.tables ??
    {};

  return Object.fromEntries(
    Object.entries(tables).map(([table, config]) => [
      table,
      config.displayAfterByColumn ?? {},
    ])
  );
}
