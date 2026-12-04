import { describe, expect, test } from 'vitest';
import type { EncryptedConnectionObject } from '../../../configuration/type';
import { DatabaseEngine } from '../../../sql/engine';
import { filterConnections } from './connectionFilter';

const preprod = {
  name: 'Préprod billetterie',
  slug: 'preprod',
  engine: DatabaseEngine.PostgreSQL,
  host: 'db.example',
  port: 5432,
  user: 'app',
  password: '',
  database: 'ticketing',
  group: 'Client A',
} as EncryptedConnectionObject;

const notes = {
  name: 'notes',
  slug: 'notes',
  engine: DatabaseEngine.SQLite,
  file: '/data/field.db',
} as EncryptedConnectionObject;

const names = (query: string): Array<string> =>
  filterConnections([preprod, notes], query, (engine) =>
    engine === DatabaseEngine.SQLite ? 'SQLite' : 'PostgreSQL'
  ).map(({ name }) => name);

describe('filterConnections', () => {
  test('keeps every connection for an empty query', () => {
    expect(names('  ')).toEqual(['Préprod billetterie', 'notes']);
  });

  test('ignores case and accents, on both sides', () => {
    expect(names('PREP')).toEqual(['Préprod billetterie']);
    expect(names('préprod')).toEqual(['Préprod billetterie']);
  });

  test('reads the address, the group and the engine', () => {
    expect(names('ticketing')).toEqual(['Préprod billetterie']);
    expect(names('field.db')).toEqual(['notes']);
    expect(names('client a')).toEqual(['Préprod billetterie']);
    expect(names('sqlite')).toEqual(['notes']);
  });

  test('needs every word, in any order', () => {
    expect(names('postgres billetterie')).toEqual(['Préprod billetterie']);
    expect(names('notes postgres')).toEqual([]);
  });
});
