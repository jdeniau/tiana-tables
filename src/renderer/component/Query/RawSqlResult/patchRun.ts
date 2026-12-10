import { type ColumnOrigin, originIn } from '../../../../sql/resultField';
import {
  type QueryResult,
  type ResultRow,
  isWriteResult,
} from '../../../../sql/types';
import type { PrimaryKeyPart } from '../../../../sql/updateCell';
import type { SqlActionReturnTypes } from './RowDataPacketResult';

/** The run with `value` in every field read from `origin`, in each row of the statement holding `rowKey`. */
export function patchRun(
  run: SqlActionReturnTypes,
  statement: number,
  database: string,
  origin: ColumnOrigin,
  rowKey: ReadonlyArray<PrimaryKeyPart>,
  value: unknown
): SqlActionReturnTypes {
  const outcome = run.outcomes[statement];

  if (!outcome?.result) {
    return run;
  }

  const [rows, fields] = outcome.result;

  if (isWriteResult(rows)) {
    return run;
  }
  const indexesOf = (column: string) =>
    fields.flatMap((field, index) => {
      const read = originIn(field, database);

      // a field a view may have answered can show another row of the table
      return read?.table === origin.table &&
        read.column === column &&
        !outcome.tableKeys.viewFields.includes(index)
        ? [index]
        : [];
    });

  // a column read twice holds the same value: its table is read once
  const keyIndexes = rowKey.map(({ column }) => indexesOf(column)[0]);
  const writtenIndexes = indexesOf(origin.column);

  const patched = rows.map((row) => {
    if (
      !rowKey.every(({ value: key }, part) => row[keyIndexes[part]] === key)
    ) {
      return row;
    }

    // the page reads its rows as arrays (`rowsAsArray`), copied as one
    const copy: ResultRow = Object.assign([], row);

    for (const index of writtenIndexes) {
      copy[index] = value;
    }

    return copy;
  });

  const result: Awaited<QueryResult> = [patched, fields];

  return {
    ...run,
    outcomes: run.outcomes.with(statement, { ...outcome, result }),
  };
}
