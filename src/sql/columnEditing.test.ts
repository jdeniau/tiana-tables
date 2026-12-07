import { describe, expect, it } from 'vitest';
import { NotEditableReason, getCellEditability } from './columnEditing';
import type { ColumnDetail } from './dialect/metadata';

function makeColumn(overrides: Partial<ColumnDetail> = {}): ColumnDetail {
  return {
    table: 'orders',
    name: 'label',
    nullable: false,
    generated: false,
    binary: false,
    hasJsonType: false,
    allowedValues: [],
    multiValued: false,
    ...overrides,
  };
}

describe('getCellEditability', () => {
  it('accepts a plain column of a row with a primary key', () => {
    expect(getCellEditability(makeColumn(), true, false)).toEqual({
      editable: true,
    });
  });

  it('refuses a row that nothing identifies', () => {
    expect(getCellEditability(makeColumn(), false, false)).toEqual({
      editable: false,
      reason: NotEditableReason.NoPrimaryKey,
    });
  });

  it('refuses a column absent from the schema', () => {
    expect(getCellEditability(undefined, true, false)).toEqual({
      editable: false,
      reason: NotEditableReason.UnknownColumn,
    });
  });

  it('refuses a generated column, which the server would not let us write', () => {
    expect(
      getCellEditability(makeColumn({ generated: true }), true, false)
    ).toEqual({
      editable: false,
      reason: NotEditableReason.Generated,
    });
  });

  it('refuses a column of bytes, which a text editor would corrupt', () => {
    expect(
      getCellEditability(makeColumn({ binary: true }), true, false)
    ).toEqual({
      editable: false,
      reason: NotEditableReason.Binary,
    });
  });

  // the raw query result passes no key: it must not read as a table without one
  it('refuses a cell of a raw query result before it looks at the key', () => {
    expect(getCellEditability(makeColumn(), false, true)).toEqual({
      editable: false,
      reason: NotEditableReason.RawQueryResult,
    });
  });

  it('refuses a cell of a raw query result whatever its column', () => {
    expect(getCellEditability(undefined, true, true)).toEqual({
      editable: false,
      reason: NotEditableReason.RawQueryResult,
    });
  });

  // a row nothing identifies cannot be written, so the key is checked before the column
  it('refuses a row with no key before it looks at the column', () => {
    expect(
      getCellEditability(makeColumn({ binary: true }), false, false)
    ).toEqual({
      editable: false,
      reason: NotEditableReason.NoPrimaryKey,
    });
  });
});
