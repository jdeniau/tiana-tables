import type { EncryptedConnectionObject } from '../../../configuration/type';
import type { DatabaseEngine } from '../../../sql/engine';
import { addressOf } from './addressOf';

/** Lower case, accents dropped: `Préprod` is found by `prep`. */
function folded(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

/** The connections whose name, address, group or engine holds every word of the query. */
export function filterConnections(
  connections: Array<EncryptedConnectionObject>,
  query: string,
  engineName: (engine: DatabaseEngine) => string
): Array<EncryptedConnectionObject> {
  const words = folded(query).split(/\s+/).filter(Boolean);

  return connections.filter((connection) => {
    const haystack = folded(
      [
        connection.name,
        addressOf(connection),
        connection.group ?? '',
        engineName(connection.engine),
      ].join(' ')
    );

    return words.every((word) => haystack.includes(word));
  });
}
