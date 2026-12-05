import { opensFile } from '../../sql/engine';
import type { ConnectionObjectWithoutSlug } from '../../sql/types';

/** Where the connection leads: its file, or the account, server and database it opens. */
export function addressOfConnection(
  connection: ConnectionObjectWithoutSlug
): string {
  if (opensFile(connection)) {
    return connection.file;
  }

  const { user, host, port, database } = connection;

  return `${user}@${host}:${port}${database ? `/${database}` : ''}`;
}
