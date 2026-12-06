import type { EncryptedConnectionObject } from '../../../configuration/type';
import type { DatabaseEngine } from '../../../sql/engine';
import { addressOfConnection } from '../../utils/connection';
import { matchesTextFilter } from '../../utils/textFilter';

/** The connections whose name, address, group or engine holds every word of the query. */
export function filterConnections(
  connections: Array<EncryptedConnectionObject>,
  query: string,
  engineName: (engine: DatabaseEngine) => string
): Array<EncryptedConnectionObject> {
  return connections.filter((connection) =>
    matchesTextFilter(
      [
        connection.name,
        addressOfConnection(connection),
        connection.group ?? '',
        engineName(connection.engine),
      ],
      query
    )
  );
}
