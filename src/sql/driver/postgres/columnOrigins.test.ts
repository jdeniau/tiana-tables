import { describe, expect, test, vi } from 'vitest';
import {
  type CatalogColumn,
  type ColumnRef,
  columnOrigins,
} from './columnOrigins';

/** what the catalog answers for a column of `orders` (OID 1) or `users` (OID 2), in `public` */
function catalog(columns: Array<ColumnRef>): Array<CatalogColumn> {
  return columns.map(({ tableID, columnID }) => ({
    attrelid: tableID,
    attnum: columnID,
    nspname: 'public',
    relname: tableID === 1 ? 'orders' : 'users',
    attname: `c${columnID}`,
  }));
}

describe('columnOrigins', () => {
  test('names each column from the catalog', async () => {
    const originsOf = columnOrigins(async (columns) => catalog(columns));

    const originOf = await originsOf(
      [
        { tableID: 1, columnID: 2 },
        { tableID: 2, columnID: 1 },
      ],
      'SELECT'
    );

    expect([
      originOf({ tableID: 1, columnID: 2 }),
      originOf({ tableID: 2, columnID: 1 }),
    ]).toEqual([
      { database: 'public', table: 'orders', column: 'c2' },
      { database: 'public', table: 'users', column: 'c1' },
    ]);
  });

  test('asks the catalog once per column, and nothing for a computed column', async () => {
    const lookup = vi.fn(async (columns: Array<ColumnRef>) => catalog(columns));
    const originsOf = columnOrigins(lookup);

    const originOf = await originsOf(
      [
        { tableID: 1, columnID: 1 },
        { tableID: 1, columnID: 1 },
        { tableID: 0, columnID: 0 },
      ],
      'SELECT'
    );
    // a column added to a table since gets a number of its own
    await originsOf(
      [
        { tableID: 1, columnID: 1 },
        { tableID: 1, columnID: 5 },
      ],
      'SELECT'
    );

    expect(lookup.mock.calls).toEqual([
      [[{ tableID: 1, columnID: 1 }]],
      [[{ tableID: 1, columnID: 5 }]],
    ]);
    expect(originOf({ tableID: 0, columnID: 0 })).toBeNull();
  });

  // a relation dropped since, or one the user may not see
  test('remembers a column the catalog does not name, without asking again', async () => {
    const lookup = vi.fn(async () => []);
    const originsOf = columnOrigins(lookup);

    const originOf = await originsOf([{ tableID: 7, columnID: 1 }], 'SELECT');
    await originsOf([{ tableID: 7, columnID: 1 }], 'SELECT');

    expect(originOf({ tableID: 7, columnID: 1 })).toBeNull();
    expect(lookup).toHaveBeenCalledOnce();
  });

  test('costs the columns their origin when the catalog fails, and asks again later', async () => {
    const lookup = vi
      .fn()
      .mockRejectedValueOnce(new Error('current transaction is aborted'))
      .mockImplementationOnce(async (columns) => catalog(columns));
    const originsOf = columnOrigins(lookup);
    const column = { tableID: 1, columnID: 3 };

    expect((await originsOf([column], 'SELECT'))(column)).toBeNull();
    expect((await originsOf([column], 'SELECT'))(column)).toEqual({
      database: 'public',
      table: 'orders',
      column: 'c3',
    });
  });

  test('asks every column again after a statement that may have renamed one', async () => {
    let name = 'titre';
    const lookup = vi.fn(async (columns: Array<ColumnRef>) =>
      columns.map(({ tableID, columnID }) => ({
        attrelid: tableID,
        attnum: columnID,
        nspname: 'public',
        relname: 'article',
        attname: name,
      }))
    );
    const originsOf = columnOrigins(lookup);
    const column = { tableID: 1, columnID: 2 };

    await originsOf([column], 'SELECT');
    // `ALTER TABLE article RENAME COLUMN titre TO title` keeps the OID and the number
    name = 'title';
    await originsOf([], 'ALTER');

    expect((await originsOf([column], 'SELECT'))(column)?.column).toBe('title');
    expect(lookup).toHaveBeenCalledTimes(2);
  });
});
