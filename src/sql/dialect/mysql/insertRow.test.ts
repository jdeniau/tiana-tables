import { describe, expect, it } from 'vitest';
import { mysqlInsertRow } from './insertRow';

const request = {
  database: 'shop',
  table: 'orders',
  values: [{ column: 'label', value: 'first' }],
  primaryKey: ['id'],
};

describe('mysqlInsertRow', () => {
  it('inserts the values given, bound', () => {
    expect(mysqlInsertRow(request).write).toEqual({
      sql: 'INSERT INTO `shop`.`orders` (`label`) VALUES (:value0)',
      values: { value0: 'first' },
    });
  });

  // `INSERT INTO t DEFAULT VALUES` is PostgreSQL's spelling, which MySQL refuses
  it('inserts a row of defaults alone', () => {
    expect(mysqlInsertRow({ ...request, values: [] }).write).toEqual({
      sql: 'INSERT INTO `shop`.`orders` () VALUES ()',
      values: {},
    });
  });

  describe('reading the row back', () => {
    it('by the key AUTO_INCREMENT gave it', () => {
      expect(
        mysqlInsertRow(request).readBack?.({ affectedRows: 1, insertId: 7 })
      ).toEqual({
        sql: 'SELECT * FROM `shop`.`orders` WHERE `id` = :key0 LIMIT 1',
        values: { key0: 7 },
      });
    });

    it('by the key the INSERT gave, whatever AUTO_INCREMENT says', () => {
      const given = mysqlInsertRow({
        ...request,
        values: [{ column: 'id', value: '12' }],
      });

      expect(
        given.readBack?.({ affectedRows: 1, insertId: 12 })?.values
      ).toEqual({ key0: '12' });
    });

    it('by a composite key, one part given and the other numbered', () => {
      const lines = mysqlInsertRow({
        ...request,
        values: [{ column: 'order_id', value: '4' }],
        primaryKey: ['order_id', 'line'],
      });

      expect(
        lines.readBack?.({ affectedRows: 1, insertId: 2 })?.values
      ).toEqual({ key0: '4', key1: 2 });
    });

    it('not without a key', () => {
      expect(
        mysqlInsertRow({ ...request, primaryKey: [] }).readBack?.({
          affectedRows: 1,
          insertId: null,
        })
      ).toBeNull();
    });

    // a key part set to NULL is no key part: the server refused it or numbered it
    it('not when a key part is neither given nor numbered', () => {
      const unnumbered = mysqlInsertRow({
        ...request,
        values: [{ column: 'id', value: null }],
      });

      expect(
        unnumbered.readBack?.({ affectedRows: 1, insertId: null })
      ).toBeNull();
      expect(
        mysqlInsertRow({
          ...request,
          primaryKey: ['order_id', 'line'],
        }).readBack?.({ affectedRows: 1, insertId: 3 })
      ).toBeNull();
    });
  });
});
