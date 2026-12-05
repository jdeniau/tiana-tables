import type { EncryptedConnectionObject } from '../../configuration/type';
import { opensFile } from '../../sql/engine';

/** Where the connection leads: its file, or the account, server and database it opens. */
export function addressOfConnection(
  connection: EncryptedConnectionObject
): string {
  if (opensFile(connection)) {
    return connection.file;
  }

  const { user, host, port, database } = connection;

  return `${user}@${host}:${port}${database ? `/${database}` : ''}`;
}
