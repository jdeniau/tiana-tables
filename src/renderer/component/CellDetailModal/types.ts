import type { NotEditableReason } from '../../../sql/columnEditing';
import type { ResultRow } from '../../../sql/types';
import type { PrimaryKeyPart } from '../../../sql/updateCell';
import type { ColumnMeta } from '../TableGrid';

export interface CellDetail {
  value: unknown;
  column: ColumnMeta;
  /** the row of the cell's table by its columns, where the other columns of a composite foreign key take their value */
  rowByColumn: ResultRow;
  /** the primary key of the row the cell is written in, `null` when nothing identifies it */
  rowKey: Array<PrimaryKeyPart> | null;
  /** why `rowKey` is `null`, `null` when it is not */
  noKeyReason: NotEditableReason | null;
  /** where the row sits in the loaded result, to refresh it after a write */
  rowIndex: number;
  /** the id the grid knows the row by, to flash the cell once written */
  rowId: string;
}
