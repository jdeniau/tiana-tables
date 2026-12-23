import type { ColumnDetail } from './dialect/metadata';

/** Why a cell cannot be written. Doubles as the ICU selector of its message. */
export enum NotEditableReason {
  /** no row in the schema describes the column */
  UnknownColumn = 'unknownColumn',
  /** raw bytes, which a text editor would corrupt rather than edit */
  Binary = 'binary',
  /** computed by the server, which refuses to be told what it holds */
  Generated = 'generated',
  /** nothing identifies the row, so no UPDATE can target it */
  NoPrimaryKey = 'noPrimaryKey',
  /** read through a view, a subquery, a `UNION` or a `WITH`, whose row its origin may not be */
  IndirectRead = 'indirectRead',
  /** its table is read twice by the statement, so its origin names no single row */
  TableReadTwice = 'tableReadTwice',
  /** the result leaves out a column of its table's primary key */
  KeyNotInResult = 'keyNotInResult',
  /** the server did not answer the primary key of its table, or which of its relations are views */
  KeysUnread = 'keysUnread',
  /** read before a write to its row, whose key may lead to another row since */
  Stale = 'stale',
  /** shown compared with a result kept: a write would move the rows under their selection */
  Compared = 'compared',
}

/** Why no row of a table can be reached from a cell: every reason but those of the column itself. */
export type NoKeyReason = Exclude<
  NotEditableReason,
  NotEditableReason.Generated | NotEditableReason.Binary
>;

export type CellEditability =
  { editable: true } | { editable: false; reason: NotEditableReason };

const EDITABLE: CellEditability = { editable: true };

export function getCellEditability(
  column: ColumnDetail | undefined,
  /** why no primary key identifies the row, `null` when one does */
  missingKey: NoKeyReason | null
): CellEditability {
  if (missingKey) {
    return { editable: false, reason: missingKey };
  }

  if (!column) {
    return { editable: false, reason: NotEditableReason.UnknownColumn };
  }

  if (column.generated) {
    return { editable: false, reason: NotEditableReason.Generated };
  }

  if (column.binary) {
    return { editable: false, reason: NotEditableReason.Binary };
  }

  return EDITABLE;
}
