import { describe, expect, it } from 'vitest';
import type { TableStructureRow } from '../../../sql/dialect/metadata';
import {
  DraftMode,
  type InsertColumn,
  clashesWhenCopied,
  copiedDrafts,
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
  primaryKey: false,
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
        primaryKey: false,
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
        primaryKey: true,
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

describe('copiedDrafts', () => {
  const columns = [
    column({ name: 'id', autoIncrement: true, primaryKey: true }),
    column({ name: 'slug', unique: true }),
    column({ name: 'initiale', generated: true }),
    column({ name: 'chapo', nullable: true, defaultValue: "'x'" }),
    column({ name: 'vues', defaultValue: '0' }),
    column({ name: 'publie_le', nullable: true }),
    column({ name: 'en_une' }),
    column({ name: 'lectures' }),
    column({ name: 'empreinte', nullable: true }),
    column({ name: 'lieu', nullable: true }),
  ];

  it('copies each value as the text the server reads back, NULL as NULL', () => {
    expect(
      copiedDrafts(columns, {
        id: 42,
        slug: 'mon-article',
        initiale: 'M',
        chapo: null,
        vues: 0,
        publie_le: '2026-11-30 10:12:00.250000',
        en_une: true,
        lectures: 9007199254740993n,
        empreinte: new Uint8Array([0xca, 0xfe]),
        lieu: { x: 1, y: 2 },
      })
    ).toEqual({
      slug: { mode: DraftMode.Value, text: 'mon-article' },
      chapo: { mode: DraftMode.Null, text: '' },
      vues: { mode: DraftMode.Value, text: '0' },
      publie_le: { mode: DraftMode.Value, text: '2026-11-30 10:12:00.250000' },
      en_une: { mode: DraftMode.Value, text: 'true' },
      lectures: { mode: DraftMode.Value, text: '9007199254740993' },
    });
  });

  it('leaves to its default a value that would clash, which the default renews', () => {
    expect(
      copiedDrafts(
        [
          column({
            name: 'id',
            primaryKey: true,
            defaultValue: "nextval('article_id_seq'::regclass)",
          }),
          column({ name: 'jeton', unique: true, defaultValue: 'uuid()' }),
          column({ name: 'titre', defaultValue: "'Sans titre'" }),
        ],
        { id: 42, jeton: 'a3f1', titre: 'Le Fil' }
      )
    ).toEqual({ titre: { mode: DraftMode.Value, text: 'Le Fil' } });
  });
});

describe('clashesWhenCopied', () => {
  it.each([
    ['alone in a unique index', true, { unique: true }],
    ['a key part the server does not number', true, { primaryKey: true }],
    [
      'a key the server numbers',
      false,
      { primaryKey: true, autoIncrement: true },
    ],
    ['any other column', false, {}],
  ])('%s clashes: %s', (_, clashes, overrides) => {
    expect(clashesWhenCopied(column(overrides))).toBe(clashes);
  });
});
