import { NotEditableReason } from '../../../../sql/columnEditing';
import type { TableKeys } from '../../../../sql/tableKeys';
import { type ResultRow, isWriteResult } from '../../../../sql/types';
import type { StaleFields } from '../../TableGrid';
import type { StatementOutcome, StatementRun } from './RowDataPacketResult';
import {
  type ResultDiff,
  RowChange,
  type RowDiff,
  diffResults,
} from './resultDiff';

/** What the grid of a statement shows: its rows, or those of its comparison with the answer it replaced. */
export interface ShownResult {
  rows: Array<ResultRow>;
  /** how each of `rows` differs from the answer kept, by position; none outside a comparison */
  rowDiffs: Array<RowDiff> | undefined;
  /** the fields of each of `rows` read before a write, by position */
  staleFields: StaleFields | undefined;
  /** how its cells reach their row: none while compared, where a write would move the rows under their selection */
  tableKeys: TableKeys;
  /** the comparison: none outside one, `null` when the columns changed since the answer kept */
  diff?: ResultDiff<ResultRow> | null;
  /** when the answer compared with ran: none outside a comparison */
  comparedAt?: Temporal.Instant;
}

/** How a statement's result is compared with an answer it kept. */
export interface Comparison {
  /** the rows that did not change are left out */
  onlyChanges: boolean;
  /** when the answer to compare with ran: the oldest kept stands in once it is no longer kept */
  keptAt: Temporal.Instant;
}

/** the tabular part of an outcome, when it has one */
export function rowsOf(outcome: StatementOutcome): Array<ResultRow> | null {
  const rows = outcome.result?.[0];

  return rows && !isWriteResult(rows) ? rows : null;
}

/** The rows the grid of `run` shows, `null` for an outcome without rows. */
export function shownResult(
  run: StatementRun,
  comparison: Comparison | null,
  rowsAsArray: boolean,
  database: string | null
): ShownResult | null {
  const rows = rowsOf(run);

  if (!rows || !run.result) {
    return null;
  }

  const plain = {
    rows,
    rowDiffs: undefined,
    staleFields: run.staleFields,
    tableKeys: run.tableKeys,
  };
  const kept =
    comparison &&
    (run.kept.find(({ ranAt }) => ranAt.equals(comparison.keptAt)) ??
      run.kept.at(-1));
  const keptRows = kept && rowsOf(kept);

  if (!comparison || !kept || !keptRows) {
    return plain;
  }

  const comparedAt = kept.ranAt;

  const diff = diffResults(
    { rows: keptRows, fields: kept.result[1] },
    { rows, fields: run.result[1] },
    rowsAsArray,
    run.tableKeys,
    database
  );

  if (!diff) {
    return { ...plain, diff, comparedAt };
  }

  const positions = diff.diffs.flatMap(({ change }, position) =>
    comparison.onlyChanges && change === RowChange.Same ? [] : [position]
  );
  const staleFields: Record<number, ReadonlyArray<number>> = {};

  positions.forEach((position, shown) => {
    const stale = run.staleFields?.[diff.currentIndexes[position]];

    if (stale) {
      staleFields[shown] = stale;
    }
  });

  return {
    rows: positions.map((position) => diff.rows[position]),
    rowDiffs: positions.map((position) => diff.diffs[position]),
    staleFields: run.staleFields && staleFields,
    tableKeys: readOnly(run.tableKeys),
    diff,
    comparedAt,
  };
}

/** `keys` with every table read-only while compared */
function readOnly({ byTable, viewFields }: TableKeys): TableKeys {
  return {
    byTable: Object.fromEntries(
      Object.keys(byTable).map((table) => [
        table,
        { reason: NotEditableReason.Compared },
      ])
    ),
    withoutTable: NotEditableReason.Compared,
    viewFields,
  };
}
