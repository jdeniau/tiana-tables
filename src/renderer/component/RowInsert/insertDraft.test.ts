import { describe, expect, it } from 'vitest';
import type { TableStructureRow } from '../../../sql/dialect/metadata';
import {
  DraftMode,
  type InsertColumn,
  initialDraft,
  insertColumns,
  insertedValues,
  isRequired,
  typed,
  withDefault,
  withNull,
} from './insertDraft';

const column = (overrides: Partial<InsertColumn>): InsertColumn => ({
  name: 'titre',
  type: 'varchar(120)',
  nullable: false,
  defaultValue: null,
  autoIncrement: false,
  unique: false,
  generated: false,
  allowedValues: [],
  multiValued: false,
  references: null,
  ...overrides,
});

const structureRow = (
  overrides: Partial<TableStructureRow>
): TableStructureRow => ({
  Column: 'titre',
  Type: 'varchar(120)',
  Null: 'NO',
  Key: '',
  Default: null,
  Extra: '',
  Collation: null,
  Comment: '',
  References: null,
  ...overrides,
});

describe('insertColumns', () => {
  it('follows the order of the grid, and leaves out a field the table has not', () => {
    const columns = insertColumns(
      ['slug', 'id', 'total'],
      [
        structureRow({ Column: 'id', Type: 'int', Key: 'PRI' }),
        structureRow({
          Column: 'slug',
          Type: 'varchar(160)',
          Key: 'UNI',
          Null: 'YES',
          Default: "'x'",
          References: 'auteur.id',
        }),
      ],
      (name) =>
        name === 'slug'
          ? {
              table: 'article',
              name,
              nullable: true,
              generated: false,
              binary: false,
              hasJsonType: false,
              allowedValues: ['a', 'b'],
              multiValued: true,
            }
          : undefined,
      ['id']
    );

    expect(columns).toEqual([
      {
        name: 'slug',
        type: 'varchar(160)',
        nullable: true,
        defaultValue: "'x'",
        autoIncrement: false,
        unique: true,
        generated: false,
        allowedValues: ['a', 'b'],
        multiValued: true,
        references: 'auteur.id',
      },
      {
        name: 'id',
        type: 'int',
        nullable: false,
        defaultValue: null,
        autoIncrement: true,
        unique: false,
        generated: false,
        allowedValues: [],
        multiValued: false,
        references: null,
      },
    ]);
  });
});

describe('isRequired', () => {
  it('is a column with neither a default nor NULL', () => {
    expect(isRequired(column({}))).toBe(true);
  });

  it.each([
    ['a default', { defaultValue: "'brouillon'" }],
    ['NULL', { nullable: true }],
    ['a number from the server', { autoIncrement: true }],
    ['a value computed by the server', { generated: true }],
  ])('is not a column given %s', (_, overrides) => {
    expect(isRequired(column(overrides))).toBe(false);
  });
});

describe('initialDraft', () => {
  it('opens on the default where the server has one', () => {
    expect(initialDraft(column({ nullable: true })).mode).toBe(
      DraftMode.Default
    );
  });

  it('opens on an empty text where it has none', () => {
    expect(initialDraft(column({}))).toEqual({
      mode: DraftMode.Value,
      text: '',
    });
  });
});

describe('the checkboxes', () => {
  it('give back the text kept under NULL', () => {
    const nulled = withNull(typed('Rome'), true);

    expect(nulled).toEqual({ mode: DraftMode.Null, text: 'Rome' });
    expect(withNull(nulled, false)).toEqual({
      mode: DraftMode.Value,
      text: 'Rome',
    });
  });

  it('clear the text on the way back to the default', () => {
    expect(withDefault(true)).toEqual({ mode: DraftMode.Default, text: '' });
    expect(withDefault(false)).toEqual({ mode: DraftMode.Value, text: '' });
  });
});

describe('insertedValues', () => {
  const columns = [
    column({ name: 'id', autoIncrement: true }),
    column({ name: 'titre' }),
    column({ name: 'chapo', nullable: true }),
    column({ name: 'resume', nullable: true }),
    column({ name: 'slug', generated: true }),
  ];

  it('leaves out a column at its default, and one computed by the server', () => {
    expect(
      insertedValues(columns, {
        titre: typed('Le Fil'),
        resume: withNull(typed('kept aside'), true),
        slug: typed('ignored'),
      })
    ).toEqual([
      { column: 'titre', value: 'Le Fil' },
      { column: 'resume', value: null },
    ]);
  });

  it('sends an empty text for a field left empty, out of its default', () => {
    expect(
      insertedValues(columns, { chapo: typed('') }).map(({ column }) => column)
    ).toEqual(['titre', 'chapo']);
    expect(insertedValues(columns, { chapo: typed('') })[1]).toEqual({
      column: 'chapo',
      value: '',
    });
  });
});
