import { describe, expect, test } from 'vitest';
import { getDisplayAfterByTable } from './appState';
import type { Configuration } from './type';

type SavedTables = Record<
  string,
  { tables: Record<string, { displayAfterByColumn?: Record<string, string> }> }
>;

/** a configuration where only the connection `dev` saved an app state */
function configurationOf(configByDatabase: SavedTables): Configuration {
  return {
    version: 1,
    theme: 'Nord',
    locale: 'en',
    // only the app state is read: the rest of the connection is left out
    connections: {
      dev: { appState: { configByDatabase } },
    } as unknown as Configuration['connections'],
  };
}

describe('getDisplayAfterByTable', () => {
  const configuration = configurationOf({
    shop: {
      tables: {
        article: { displayAfterByColumn: { titre: 'id' } },
        auteur: {},
      },
    },
    blog: { tables: { tag: { displayAfterByColumn: { nom: 'id' } } } },
  });

  test('gives each table of the database its column order, an empty one to a table without', () => {
    expect(getDisplayAfterByTable(configuration, 'dev', 'shop')).toEqual({
      article: { titre: 'id' },
      auteur: {},
    });
  });

  test('is empty for a database or a connection that saved nothing', () => {
    expect([
      getDisplayAfterByTable(configuration, 'dev', 'archive'),
      getDisplayAfterByTable(configuration, 'prod', 'shop'),
    ]).toEqual([{}, {}]);
  });
});
