import type {
  ColumnDetail,
  TableStructureRow,
} from '../../../sql/dialect/metadata';
import type { InsertedValue } from '../../../sql/insertRow';
import type { ResultRow } from '../../../sql/types';

/** A column of the new row, as the insert panel shows it. */
export interface InsertColumn {
  name: string;
  /** the whole declaration, `varchar(120)` */
  type: string;
  nullable: boolean;
  /** the expression the server writes when the INSERT names no value, as it prints it */
  defaultValue: string | null;
  /** numbered by the server: `AUTO_INCREMENT`, an identity, SQLite's rowid */
  autoIncrement: boolean;
  /** alone in a unique index: copying another row's value would fail */
  unique: boolean;
  /** a part of the primary key */
  primaryKey: boolean;
  /** computed by the server, which refuses a value */
  generated: boolean;
  /** what a closed set accepts, empty where the column is not one */
  allowedValues: Array<string>;
  /** several of `allowedValues` at once: a MySQL `SET` */
  multiValued: boolean;
  /** `auteur.id`, the row a foreign key points at, `null` for most columns */
  references: string | null;
}

/** What a field of the new row sends. */
export enum DraftMode {
  /** left out of the INSERT: the server writes its default */
  Default = 'default',
  Null = 'null',
  /** the text, an empty one included */
  Value = 'value',
}

export interface FieldDraft {
  mode: DraftMode;
  /** kept under NULL, so that unchecking it gives the text back */
  text: string;
}

/** The columns of a table as the insert panel shows them, in the order the grid does. */
export function insertColumns(
  fieldNames: ReadonlyArray<string>,
  structure: ReadonlyArray<TableStructureRow>,
  detailOf: (name: string) => ColumnDetail | undefined,
  autoIncrementColumns: ReadonlyArray<string>
): Array<InsertColumn> {
  return fieldNames.flatMap((name) => {
    const row = structure.find(({ Column }) => Column === name);

    if (!row) {
      return [];
    }

    const detail = detailOf(name);

    return [
      {
        name,
        type: row.Type,
        nullable: row.Null === 'YES',
        defaultValue: row.Default,
        autoIncrement: autoIncrementColumns.includes(name),
        unique: row.Key === 'UNI',
        primaryKey: row.Key === 'PRI',
        generated: detail?.generated ?? false,
        allowedValues: detail?.allowedValues ?? [],
        multiValued: detail?.multiValued ?? false,
        references: row.References,
      },
    ];
  });
}

/** Whether the server gives the column a value when the INSERT names none. */
export function hasDefault(column: InsertColumn): boolean {
  return (
    column.autoIncrement || column.defaultValue !== null || column.nullable
  );
}

/** A column the INSERT fails without: no default and no NULL. */
export function isRequired(column: InsertColumn): boolean {
  return !column.generated && !hasDefault(column);
}

/** A field opens on what the server would write. */
export function initialDraft(column: InsertColumn): FieldDraft {
  return {
    mode: hasDefault(column) ? DraftMode.Default : DraftMode.Value,
    text: '',
  };
}

/** A value the server reads back from its text: neither bytes nor an object, a point of mysql2. */
export function isCopyable(value: unknown): boolean {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'bigint' ||
    typeof value === 'boolean'
  );
}

/** The fields of a copy of `source`: its values, but where the server numbers or computes the column. */
export function copiedDrafts(
  columns: ReadonlyArray<InsertColumn>,
  source: ResultRow
): Record<string, FieldDraft> {
  return Object.fromEntries(
    columns.flatMap((column) => {
      const value = source[column.name];

      if (
        column.autoIncrement ||
        column.generated ||
        // a default gives a fresh value where the copy clashes: `nextval(…)`, `uuid()`
        (clashesWhenCopied(column) && column.defaultValue !== null) ||
        !isCopyable(value)
      ) {
        return [];
      }

      return [
        [
          column.name,
          value === null
            ? { mode: DraftMode.Null, text: '' }
            : typed(String(value)),
        ],
      ];
    })
  );
}

/** A column whose copied value the server refuses: alone in a unique index, or a key part it does not number. */
export function clashesWhenCopied(column: InsertColumn): boolean {
  return column.unique || (column.primaryKey && !column.autoIncrement);
}

/** Typing leaves the default: an emptied field then sends an empty text. */
export function typed(text: string): FieldDraft {
  return { mode: DraftMode.Value, text };
}

/** Back to the default, the text cleared; unchecked, an empty text. */
export function withDefault(checked: boolean): FieldDraft {
  return { mode: checked ? DraftMode.Default : DraftMode.Value, text: '' };
}

/** NULL keeps the text aside, which unchecking gives back. */
export function withNull(draft: FieldDraft, checked: boolean): FieldDraft {
  return { mode: checked ? DraftMode.Null : DraftMode.Value, text: draft.text };
}

/** The values the INSERT names: a field at its default, or computed by the server, is left out. */
export function insertedValues(
  columns: ReadonlyArray<InsertColumn>,
  drafts: Readonly<Record<string, FieldDraft>>
): Array<InsertedValue> {
  return columns.flatMap((column) => {
    const draft = drafts[column.name] ?? initialDraft(column);

    if (column.generated || draft.mode === DraftMode.Default) {
      return [];
    }

    return [
      {
        column: column.name,
        value: draft.mode === DraftMode.Null ? null : draft.text,
      },
    ];
  });
}
