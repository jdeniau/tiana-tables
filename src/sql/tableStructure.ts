import type {
  DescribedColumn,
  ForeignKey,
  TableStructureRow,
} from './dialect/metadata';
import { FieldKind, ResultField } from './resultField';

/**
 * The same nine columns whatever the table, with the kinds MySQL announced for them.
 * No `origin`, so the grid never looks links up in a user table named like the catalogue.
 */
const TABLE_STRUCTURE_FIELDS: Array<ResultField> = [
  { name: 'Column', origin: null, kind: FieldKind.String },
  { name: 'Type', origin: null, kind: FieldKind.Text },
  { name: 'Null', origin: null, kind: FieldKind.String },
  { name: 'Key', origin: null, kind: FieldKind.String },
  { name: 'Default', origin: null, kind: FieldKind.Text },
  { name: 'Extra', origin: null, kind: FieldKind.String },
  { name: 'References', origin: null, kind: FieldKind.Text },
  { name: 'Collation', origin: null, kind: FieldKind.String },
  { name: 'Comment', origin: null, kind: FieldKind.String },
];

/**
 * Joins described columns to their foreign keys,
 * so a dialect only describes its columns.
 */
export function toTableStructure(
  databaseName: string,
  tableName: string,
  columns: Array<DescribedColumn>,
  foreignKeys: Array<ForeignKey>
): [Array<TableStructureRow>, Array<ResultField>] {
  const ownKeys = foreignKeys.filter((key) => key.table === tableName);

  // a composite key is written whole on each of its columns: `order_lines (order_id, line_no)`
  const target = (key: ForeignKey): string => {
    const referencedColumns = ownKeys
      .filter((other) => other.constraintName === key.constraintName)
      .map((other) => other.referencedColumn);
    const table =
      key.referencedDatabase === databaseName
        ? key.referencedTable
        : `${key.referencedDatabase}.${key.referencedTable}`;

    return referencedColumns.length > 1
      ? `${table} (${referencedColumns.join(', ')})`
      : `${table}.${key.referencedColumn}`;
  };

  const rows = columns.map((column) => {
    const references = new Set(
      ownKeys.filter((key) => key.column === column.Column).map(target)
    );

    return {
      ...column,
      References: references.size > 0 ? [...references].join(', ') : null,
    };
  });

  return [rows, TABLE_STRUCTURE_FIELDS];
}
