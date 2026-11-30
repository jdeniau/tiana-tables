import { keyColumnsFirst } from '../../../configuration/columnOrder';
import type { ResultField } from '../../../sql/resultField';
import type { ResultRow } from '../../../sql/types';
import cellValueToText from '../cellValueToText';
import type { LabelsByColumn } from '../useForeignKeyLabels';
import { columnId } from '../useGridColumns';

/** One field of the row the side panel shows. */
export interface RowDetailField {
  field: ResultField;
  /** the position of the field in the result, which also tells two homonyms apart */
  fieldIndex: number;
  /** the id the grid gives its column (`columnId`) */
  columnId: string;
  value: unknown;
  /** the whole value, as the detail modal shows it; empty for NULL */
  text: string;
  /** what its foreign key points at, as the grid shows it after the value */
  label: string | undefined;
}

/** The fields of a row in the order of the grid: the primary key first. */
export function rowDetailFields(
  row: ResultRow,
  fields: ReadonlyArray<ResultField>,
  primaryKeys: ReadonlyArray<string> | undefined,
  rowsAsArray: boolean,
  labels?: LabelsByColumn
): Array<RowDetailField> {
  const all = fields.map((field, fieldIndex): RowDetailField => {
    const value = rowsAsArray ? row[fieldIndex] : row[field.name];
    const id = columnId({ field, fieldIndex }, rowsAsArray);

    return {
      field,
      fieldIndex,
      columnId: id,
      value,
      text: cellValueToText(value, field.kind),
      label: labels?.get(id)?.(row),
    };
  });

  return keyColumnsFirst(
    all,
    ({ field }) => primaryKeys?.includes(field.name) ?? false
  );
}

/** The fields whose name, value or label holds `query`, whatever the case. */
export function filterRowDetailFields(
  fields: ReadonlyArray<RowDetailField>,
  query: string
): Array<RowDetailField> {
  const needle = query.trim().toLowerCase();

  return fields.filter(({ field, text, label }) =>
    [field.name, text, label ?? ''].some((searched) =>
      searched.toLowerCase().includes(needle)
    )
  );
}

/** How the side panel names a row: its key, `id = 12`, or nothing without one. */
export function rowKeyText(
  row: ResultRow,
  primaryKeys: ReadonlyArray<string> | undefined
): string | null {
  return primaryKeys && primaryKeys.length > 0
    ? primaryKeys.map((pk) => `${pk} = ${String(row[pk])}`).join(', ')
    : null;
}
