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

const LATEST_AT = Temporal.Instant.from('2026-12-18T16:52:05Z');
const EARLIER_AT = Temporal.Instant.from('2026-12-18T16:50:00Z');

const answered = (
  rows: Array<Array<unknown>>,
  fields = FIELDS,
  ranAt = LATEST_AT
): AnsweredOutcome => ({
  sql: 'SELECT id, prix FROM article',
  result: [rows as Array<unknown> as Array<ResultRow>, fields],
  hasLimit: false,
  durationMs: 3,
  ranAt,
  tableKeys: KEYED,
});

const WRITTEN: AnsweredOutcome['result'] = [
  { affectedRows: 1, insertId: null },
  [],
];

const STALE = [1];

const NOW: Array<Array<unknown>> = [
  [1, 14],
  [3, 5],
  [4, 3],
];

/** kept last: 1, 2, 3; now: 1 changed, 2 gone, 3 the same and written since, 4 new; kept earlier: the rows of now */
const RUN: StatementRun = {
  ...answered(NOW),
  staleFields: { 1: STALE },
  statement: 'article',
  runId: 'run',
  kept: [
    answered([
      [1, 12],
      [2, 8],
      [3, 5],
    ]),
    answered(NOW, FIELDS, EARLIER_AT),
  ],
};

const WITH_LATEST = { onlyChanges: false, keptAt: LATEST_AT };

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
    expect(shown?.comparedAt).toBeUndefined();
  });

  test('merges the rows kept, the written fields following their row', () => {
    const shown = shownResult(RUN, WITH_LATEST, true, 'shop');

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
    expect(shown?.comparedAt).toBe(LATEST_AT);
  });

  test('compares with the answer kept at the date asked', () => {
    const shown = shownResult(
      RUN,
      { onlyChanges: false, keptAt: EARLIER_AT },
      true,
      'shop'
    );

    expect(changesOf(shown)).toEqual([
      RowChange.Same,
      RowChange.Same,
      RowChange.Same,
    ]);
    expect(shown?.comparedAt).toBe(EARLIER_AT);
  });

  test('compares with the oldest answer kept once the one asked is no longer kept', () => {
    const shown = shownResult(
      RUN,
      { onlyChanges: false, keptAt: EARLIER_AT.subtract({ minutes: 1 }) },
      true,
      'shop'
    );

    expect(shown?.comparedAt).toBe(EARLIER_AT);
  });

  test('holds every cell read-only while compared', () => {
    const shown = shownResult(RUN, WITH_LATEST, true, 'shop');

    expect(shown?.tableKeys).toEqual({
      byTable: { article: { reason: NotEditableReason.Compared } },
      withoutTable: NotEditableReason.Compared,
      viewFields: [],
    });
  });

  test('leaves the rows that did not change out when asked', () => {
    const shown = shownResult(
      RUN,
      { onlyChanges: true, keptAt: LATEST_AT },
      true,
      'shop'
    );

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
      WITH_LATEST,
      true,
      'shop'
    );

    expect(shown?.staleFields).toBeUndefined();
  });

  test('shows the rows as they ran when the columns changed', () => {
    const shown = shownResult(
      {
        ...RUN,
        kept: [answered([[1]], FIELDS.slice(0, 1))],
      },
      WITH_LATEST,
      true,
      'shop'
    );

    expect(shown?.rows).toHaveLength(3);
    expect(shown?.rowDiffs).toBeUndefined();
    expect(shown?.tableKeys).toBe(KEYED);
    expect(shown?.diff).toBeNull();
    expect(shown?.comparedAt).toBe(LATEST_AT);
  });

  test('compares with nothing when nothing was kept', () => {
    const shown = shownResult({ ...RUN, kept: [] }, WITH_LATEST, true, 'shop');

    expect(shown?.rows).toHaveLength(3);
    expect(shown?.diff).toBeUndefined();
  });

  test('shows nothing for a write', () => {
    expect(
      shownResult({ ...RUN, result: WRITTEN }, null, true, 'shop')
    ).toBeNull();
  });
});
