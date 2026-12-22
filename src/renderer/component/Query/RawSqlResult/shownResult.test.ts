import { describe, expect, test } from 'vitest';
import { NotEditableReason } from '../../../../sql/columnEditing';
import { FieldKind, type ResultField } from '../../../../sql/resultField';
import { tableField } from '../../../../sql/resultField.testing';
import type { TableKeys } from '../../../../sql/tableKeys';
import type { ResultRow } from '../../../../sql/types';
import type { AnsweredOutcome, StatementRun } from './RowDataPacketResult';
import { RowChange } from './resultDiff';
import { shownResult } from './shownResult';

const FIELDS: Array<ResultField> = [
  tableField('shop', 'article', 'id', FieldKind.Number),
  tableField('shop', 'article', 'prix', FieldKind.Number),
];

const KEYED: TableKeys = {
  byTable: { article: { primaryKey: ['id'] } },
  withoutTable: NotEditableReason.UnknownColumn,
  viewFields: [],
};

const answered = (
  rows: Array<Array<unknown>>,
  fields = FIELDS
): AnsweredOutcome => ({
  sql: 'SELECT id, prix FROM article',
  result: [rows as Array<unknown> as Array<ResultRow>, fields],
  hasLimit: false,
  durationMs: 3,
  ranAt: Temporal.Instant.from('2026-12-18T16:52:05Z'),
  tableKeys: KEYED,
});

const WRITTEN: AnsweredOutcome['result'] = [
  { affectedRows: 1, insertId: null },
  [],
];

const STALE = [1];

/** kept: 1, 2, 3; now: 1 changed, 2 gone, 3 the same and written since, 4 new */
const RUN: StatementRun = {
  ...answered([
    [1, 14],
    [3, 5],
    [4, 3],
  ]),
  staleFields: { 1: STALE },
  statement: 'article',
  runId: 'run',
  previous: answered([
    [1, 12],
    [2, 8],
    [3, 5],
  ]),
};

const changesOf = (shown: ReturnType<typeof shownResult>) =>
  shown?.rowDiffs?.map(({ change }) => change);

describe('shownResult', () => {
  test('shows the rows as they ran outside a comparison', () => {
    const shown = shownResult(RUN, null, true, 'shop');

    expect(shown?.rows).toEqual([
      [1, 14],
      [3, 5],
      [4, 3],
    ]);
    expect(shown?.rowDiffs).toBeUndefined();
    expect(shown?.staleFields).toEqual({ 1: [1] });
    expect(shown?.tableKeys).toBe(KEYED);
    expect(shown?.diff).toBeUndefined();
  });

  test('merges the rows kept, the written fields following their row', () => {
    const shown = shownResult(RUN, { onlyChanges: false }, true, 'shop');

    expect(shown?.rows).toEqual([
      [1, 14],
      [2, 8],
      [3, 5],
      [4, 3],
    ]);
    expect(changesOf(shown)).toEqual([
      RowChange.Changed,
      RowChange.Removed,
      RowChange.Same,
      RowChange.Added,
    ]);
    expect(shown?.staleFields).toEqual({ 2: [1] });
    expect(shown?.staleFields?.[2]).toBe(STALE);
  });

  test('holds every cell read-only while compared', () => {
    const shown = shownResult(RUN, { onlyChanges: false }, true, 'shop');

    expect(shown?.tableKeys).toEqual({
      byTable: { article: { reason: NotEditableReason.Compared } },
      withoutTable: NotEditableReason.Compared,
      viewFields: [],
    });
  });

  test('leaves the rows that did not change out when asked', () => {
    const shown = shownResult(RUN, { onlyChanges: true }, true, 'shop');

    expect(shown?.rows).toEqual([
      [1, 14],
      [2, 8],
      [4, 3],
    ]);
    expect(changesOf(shown)).toEqual([
      RowChange.Changed,
      RowChange.Removed,
      RowChange.Added,
    ]);
    expect(shown?.staleFields).toEqual({});
  });

  test('marks nothing written when nothing was', () => {
    const shown = shownResult(
      { ...RUN, staleFields: undefined },
      { onlyChanges: false },
      true,
      'shop'
    );

    expect(shown?.staleFields).toBeUndefined();
  });

  test('shows the rows as they ran when the columns changed', () => {
    const shown = shownResult(
      {
        ...RUN,
        previous: answered([[1]], FIELDS.slice(0, 1)),
      },
      { onlyChanges: false },
      true,
      'shop'
    );

    expect(shown?.rows).toHaveLength(3);
    expect(shown?.rowDiffs).toBeUndefined();
    expect(shown?.tableKeys).toBe(KEYED);
    expect(shown?.diff).toBeNull();
  });

  test('compares with nothing when nothing tabular was kept', () => {
    const write: AnsweredOutcome = { ...answered([]), result: WRITTEN };

    for (const previous of [undefined, write]) {
      const shown = shownResult(
        { ...RUN, previous },
        { onlyChanges: false },
        true,
        'shop'
      );

      expect(shown?.rows).toHaveLength(3);
      expect(shown?.diff).toBeUndefined();
    }
  });

  test('shows nothing for a write', () => {
    expect(
      shownResult({ ...RUN, result: WRITTEN }, null, true, 'shop')
    ).toBeNull();
  });
});
