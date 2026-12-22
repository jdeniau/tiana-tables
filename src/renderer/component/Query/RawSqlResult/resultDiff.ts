import { type ResultField, originIn } from '../../../../sql/resultField';
import type { TableKeys } from '../../../../sql/tableKeys';
import type { ResultRow } from '../../../../sql/types';

/** How a row of the result shown differs from the result kept. */
export enum RowChange {
  Added = 'added',
  Removed = 'removed',
  Changed = 'changed',
  Same = 'same',
}

/** The difference of one row, which the grid draws. */
export interface RowDiff {
  change: RowChange;
  /** for a changed row, the value each changed field held, by its index in the fields */
  was?: ReadonlyMap<number, unknown>;
}

/** How the rows of the two results were told to be the same row. */
export enum RowMatching {
  /** by the primary keys of the tables the result reads, each held once in each result */
  PrimaryKey = 'primaryKey',
  /** by every value: a changed row reads as removed and added */
  Content = 'content',
}

/** A result and the one it replaced, merged into the rows the grid shows. */
export interface ResultDiff<Row extends ResultRow> {
  /** the rows of the current result, each removed one after the row it followed in the kept result */
  rows: Array<Row>;
  /** the difference of each of `rows` */
  diffs: Array<RowDiff>;
  /** the position of each of `rows` in the current result, `-1` for a removed one */
  currentIndexes: Array<number>;
  matching: RowMatching;
  /** how many of `rows` hold each change */
  counts: Record<RowChange, number>;
}

/** One result: its rows, read by position (`rowsAsArray`) or by field name. */
interface DiffedResult<Row extends ResultRow> {
  rows: ReadonlyArray<Row>;
  fields: ReadonlyArray<ResultField>;
}

const SAME: RowDiff = { change: RowChange.Same };
const ADDED: RowDiff = { change: RowChange.Added };
const REMOVED: RowDiff = { change: RowChange.Removed };

/**
 * The rows of `current` against those of `kept`, `null` when their columns differ.
 * The keys are those of `current`: both answered the same statement.
 */
export function diffResults<Row extends ResultRow>(
  kept: DiffedResult<Row>,
  current: DiffedResult<Row>,
  rowsAsArray: boolean,
  tableKeys: TableKeys | undefined,
  database: string | null
): ResultDiff<Row> | null {
  const { fields } = current;

  if (
    kept.fields.length !== fields.length ||
    kept.fields.some(
      ({ name, kind, origin }, index) =>
        name !== fields[index].name ||
        // SQLite reads the kind of an expression from its values
        (origin !== null && kind !== fields[index].kind)
    )
  ) {
    return null;
  }

  const valuesOf = (row: Row): Array<unknown> =>
    fields.map((field, index) => (rowsAsArray ? row[index] : row[field.name]));
  const keptValues = kept.rows.map(valuesOf);
  const currentValues = current.rows.map(valuesOf);

  const keyIndexes = tableKeys ? keyIndexesOf(fields, tableKeys, database) : [];
  const keyOf = (values: ReadonlyArray<unknown>): string =>
    keyIndexes.map((index) => valueKey(values[index])).join('\u0000');
  const byKey =
    keyIndexes.length > 0 &&
    holdsEachOnce(keptValues.map(keyOf)) &&
    holdsEachOnce(currentValues.map(keyOf));
  const matchKeyOf = byKey
    ? keyOf
    : (values: ReadonlyArray<unknown>) => values.map(valueKey).join('\u0000');

  // a key held several times by content is matched in order, once each
  const keptByKey = Map.groupBy(keptValues.keys(), (index) =>
    matchKeyOf(keptValues[index])
  );
  /** the position in `kept` of each row of `current`, `-1` for an added one */
  const keptIndexOf = currentValues.map(
    (values) => keptByKey.get(matchKeyOf(values))?.shift() ?? -1
  );
  const currentIndexOfKept = new Map(
    keptIndexOf.flatMap((keptIndex, currentIndex) =>
      keptIndex >= 0 ? [[keptIndex, currentIndex]] : []
    )
  );

  /** the kept rows removed, by the current row they follow, `-1` for the head */
  const removedAfter = new Map<number, Array<number>>();
  let lastMatched = -1;

  for (const keptIndex of keptValues.keys()) {
    const currentIndex = currentIndexOfKept.get(keptIndex);

    if (currentIndex !== undefined) {
      lastMatched = currentIndex;
    } else {
      removedAfter.set(lastMatched, [
        ...(removedAfter.get(lastMatched) ?? []),
        keptIndex,
      ]);
    }
  }

  const diff: ResultDiff<Row> = {
    rows: [],
    diffs: [],
    currentIndexes: [],
    matching: byKey ? RowMatching.PrimaryKey : RowMatching.Content,
    counts: {
      [RowChange.Added]: 0,
      [RowChange.Removed]: 0,
      [RowChange.Changed]: 0,
      [RowChange.Same]: 0,
    },
  };
  const push = (row: Row, rowDiff: RowDiff, currentIndex: number): void => {
    diff.rows.push(row);
    diff.diffs.push(rowDiff);
    diff.currentIndexes.push(currentIndex);
    diff.counts[rowDiff.change] += 1;
  };
  const pushRemovedAfter = (currentIndex: number): void => {
    for (const keptIndex of removedAfter.get(currentIndex) ?? []) {
      push(kept.rows[keptIndex], REMOVED, -1);
    }
  };

  pushRemovedAfter(-1);

  current.rows.forEach((row, currentIndex) => {
    const keptIndex = keptIndexOf[currentIndex];

    push(
      row,
      keptIndex < 0
        ? ADDED
        : changeOf(keptValues[keptIndex], currentValues[currentIndex]),
      currentIndex
    );
    pushRemovedAfter(currentIndex);
  });

  return diff;
}

/** `Same`, or `Changed` with the values the row held where it differs */
function changeOf(
  was: ReadonlyArray<unknown>,
  is: ReadonlyArray<unknown>
): RowDiff {
  const changed = new Map(
    was.flatMap((value, index) =>
      valueKey(value) === valueKey(is[index]) ? [] : [[index, value]]
    )
  );

  return changed.size === 0
    ? SAME
    : { change: RowChange.Changed, was: changed };
}

/** the field read from each column of the primary key of each table the result is keyed by, empty when one is missing */
function keyIndexesOf(
  fields: ReadonlyArray<ResultField>,
  { byTable, viewFields }: TableKeys,
  database: string | null
): Array<number> {
  const keyed = Object.entries(byTable).flatMap(([table, { primaryKey }]) =>
    primaryKey ? primaryKey.map((column) => ({ table, column })) : []
  );
  const indexes = keyed.map(({ table, column }) =>
    fields.findIndex((field, index) => {
      const origin = originIn(field, database);

      return (
        origin?.table === table &&
        origin.column === column &&
        !viewFields.includes(index)
      );
    })
  );

  return indexes.includes(-1) ? [] : indexes;
}

function holdsEachOnce(keys: ReadonlyArray<string>): boolean {
  return new Set(keys).size === keys.length;
}

/** a text equal for two values only when they are the same value of the same type */
function valueKey(value: unknown): string {
  if (value === null || value === undefined) {
    return 'null';
  }

  // a `Buffer` crosses the bridge as a `Uint8Array`
  if (value instanceof Uint8Array) {
    return `bytes:${value.toHex()}`;
  }

  if (typeof value === 'object') {
    return `object:${JSON.stringify(value)}`;
  }

  return `${typeof value}:${String(value)}`;
}
