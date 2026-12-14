import { describe, expect, test } from 'vitest';
import { columnOrigin } from './resultField';

describe('columnOrigin', () => {
  test('names the origin its three parts give', () => {
    expect(columnOrigin('shop', 'article', 'auteur_id')).toEqual({
      database: 'shop',
      table: 'article',
      column: 'auteur_id',
    });
  });

  // mysql2 spells "none" as an empty string or leaves it out, `node:sqlite` as `null`
  test.each([
    ['', 'article', 'id'],
    [undefined, 'article', 'id'],
    ['shop', '', 'id'],
    ['shop', null, 'id'],
    ['shop', 'article', ''],
    ['shop', 'article', null],
  ])(
    'has no origin when a part is missing: %j, %j, %j',
    (database, table, column) => {
      expect(columnOrigin(database, table, column)).toBeNull();
    }
  );
});
