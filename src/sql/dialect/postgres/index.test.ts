import { describe, expect, it } from 'vitest';
import { postgresDialect } from '.';

describe('postgresDialect', () => {
  it('names a table by its schema, each part quoted on its own', () => {
    expect(postgresDialect.qualify('app', 'orders')).toBe('"app"."orders"');
  });

  it('switches schema through the search path, that schema alone', () => {
    expect(postgresDialect.useDatabase?.('app')).toBe(
      'SET search_path TO "app";'
    );
  });

  it('writes a boolean as a boolean', () => {
    expect(postgresDialect.booleanLiteral(true)).toBe('TRUE');
    expect(postgresDialect.booleanLiteral(false)).toBe('FALSE');
  });

  it('tells the schemas the server keeps for itself', () => {
    expect(postgresDialect.isSystemDatabase('pg_catalog')).toBe(true);
    expect(postgresDialect.isSystemDatabase('information_schema')).toBe(true);
    expect(postgresDialect.isSystemDatabase('public')).toBe(false);
    // only the lowercase prefix is reserved
    expect(postgresDialect.isSystemDatabase('PG_app')).toBe(false);
  });

  it('deletes each row by its key, with no bound PostgreSQL could read', () => {
    const { sql, values } = postgresDialect.deleteRows({
      database: 'app',
      table: 'orders',
      rows: [[{ column: 'id', value: 4 }], [{ column: 'id', value: '7' }]],
    });

    expect(sql).toBe(
      'DELETE FROM "app"."orders" WHERE ("id" = :row0Key0) OR ("id" = :row1Key0)'
    );
    expect(values).toEqual({ row0Key0: 4, row1Key0: '7' });
  });

  it('reads one row by every column of its key', () => {
    const { sql, values } = postgresDialect.selectRow({
      database: 'app',
      table: 'shipments',
      key: [
        { column: 'order_id', value: '1' },
        { column: 'line_no', value: 2 },
      ],
    });

    expect(sql).toBe(
      'SELECT * FROM "app"."shipments" WHERE "order_id" = :key0 AND "line_no" = :key1 LIMIT 1'
    );
    expect(values).toEqual({ key0: '1', key1: 2 });
  });

  it('counts the rows holding every value of a key', () => {
    const { sql, values } = postgresDialect.countRows({
      database: 'app',
      table: 'shipments',
      key: [
        { column: 'order_id', value: '1' },
        { column: 'line_no', value: 2 },
      ],
    });

    expect(sql).toBe(
      'SELECT COUNT(*) FROM "app"."shipments" WHERE "order_id" = :key0 AND "line_no" = :key1'
    );
    expect(values).toEqual({ key0: '1', key1: 2 });
  });

  it('reads the key and the start of the label as text, whatever its type', () => {
    const { sql, values } = postgresDialect.selectLabels({
      database: 'app',
      table: 'shipments',
      keyColumn: 'id',
      labelColumn: 'shipped_at',
      keys: [3, 7],
    });

    expect(sql).toBe(
      'SELECT "id", left(CAST("shipped_at" AS text), 100) FROM "app"."shipments" ' +
        'WHERE "id" IN (:key0, :key1)'
    );
    expect(values).toEqual({ key0: 3, key1: 7 });
  });

  it('asks the label column alone, for no row', () => {
    expect(
      postgresDialect.selectLabelColumn({
        database: 'app',
        table: 'shipments',
        labelColumn: 'shipped_at',
      })
    ).toEqual({
      sql: 'SELECT "shipped_at" FROM "app"."shipments" LIMIT 0',
      values: {},
    });
  });
});
