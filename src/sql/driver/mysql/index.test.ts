import { describe, expect, test } from 'vitest';
import { FieldKind } from '../../resultField';
import { SslMode } from '../../sslMode';
import { testables } from './index';

const { SSL_OPTIONS, asServerError, toResultFields } = testables;

/** the fields the conversion reads, which the driver keeps to itself */
function column(overrides: {
  name?: string;
  db?: string;
  orgTable?: string;
  orgName?: string;
  type?: number;
  characterSet?: number;
  extendedFormat?: string;
  extendedTypeName?: string;
}) {
  return {
    name: 'c',
    db: '',
    orgTable: '',
    orgName: '',
    type: 253,
    characterSet: 224,
    ...overrides,
  };
}

describe('asServerError', () => {
  // the fields mysql2 rejects a statement with, measured against MariaDB 11.8
  function refused() {
    return Object.assign(new Error("Unknown column 'nope' in 'SELECT'"), {
      code: 'ER_BAD_FIELD_ERROR',
      errno: 1054,
      sqlState: '42S22',
      sqlMessage: "Unknown column 'nope' in 'SELECT'",
      sql: 'SELECT nope FROM t',
    });
  }

  test('tags a statement the server refused, keeping its message', () => {
    const error = asServerError(refused());

    expect(error).toBeInstanceOf(Error);
    expect(error).toMatchObject({
      message: "Unknown column 'nope' in 'SELECT'",
      detail: {
        kind: 'sql',
        code: 'ER_BAD_FIELD_ERROR',
        errno: 1054,
        sqlState: '42S22',
      },
    });
  });

  // the retry reads `isConnectionLost` off the very same error
  test('tags the error in place, rather than a copy', () => {
    const error = refused();

    expect(asServerError(error)).toBe(error);
  });

  // mysql2 builds its own ETIMEDOUT with `errorno`, not `errno`
  test('leaves alone a code the server did not number', () => {
    const error = Object.assign(new Error('connect ETIMEDOUT'), {
      code: 'ETIMEDOUT',
      errorno: 'ETIMEDOUT',
    });

    expect(asServerError(error)).not.toHaveProperty('detail');
  });

  test('leaves alone what is not the server answering', () => {
    const error = new Error(
      "Can't add new command when connection is in closed state"
    );

    expect(asServerError(error)).not.toHaveProperty('detail');
  });
});

describe('toResultFields', () => {
  // measured on MariaDB 11.8 and MySQL 8.4: `table` holds the alias `a`
  test('reads a column from its database, its table and its column, not their aliases', () => {
    const [field] = toResultFields([
      column({
        name: 'auteur',
        db: 'tiana_dev',
        orgTable: 'article',
        orgName: 'auteur_id',
        type: 3,
      }),
    ]);

    expect(field).toEqual({
      name: 'auteur',
      origin: { database: 'tiana_dev', table: 'article', column: 'auteur_id' },
      kind: FieldKind.Number,
    });
  });

  // as measured: an expression, a `UNION` on MySQL 8.4 (its `orgName` kept),
  // a column a view computes on MariaDB 11.8 (no `db`)
  test('an expression has no origin, nor a column a view computes', () => {
    const fields = toResultFields([
      column({ name: 'n', type: 3 }),
      column({ name: 'id', orgName: 'id' }),
      column({
        name: 'auteur',
        orgTable: 'vue_article_publie',
        orgName: 'auteur',
      }),
    ]);

    expect(fields.map(({ origin }) => origin)).toEqual([null, null, null]);
  });

  // measured on MariaDB 10.11 and 11.8: a JSON column comes with the format,
  // a UUID column with the type name, a plain column with neither
  test("hands MariaDB's extended type over, a type name or a format", () => {
    const [json, uuid, plain] = toResultFields([
      column({ type: 252, extendedFormat: 'json' }),
      column({ type: 254, extendedTypeName: 'uuid' }),
      column({}),
    ]);

    expect(json.extendedType).toBe('json');
    expect(uuid.extendedType).toBe('uuid');
    expect(plain.extendedType).toBeUndefined();
  });

  // mysql2 types it as an array, and answers `undefined` for a write
  test('a statement that returned no rows has no columns', () => {
    expect(toResultFields(undefined)).toEqual([]);
  });

  // the collation is read too, or a `VARBINARY` would read as a string — the
  // two share type 253, and only 63 separates them
  test('hands the collation over, not only the type', () => {
    const [field] = toResultFields([column({ characterSet: 63 })]);

    expect(field.kind).toBe(FieldKind.Binary);
  });
});

/** measured on MariaDB 11.8, whose certificate is self-signed: `require` encrypts, `verify-full` refuses it */
describe('the TLS options of a mode', () => {
  test('connect in the clear by default', () => {
    expect(SSL_OPTIONS[SslMode.Disable]).toBeUndefined();
  });

  test('take the certificate as it comes on require', () => {
    expect(SSL_OPTIONS[SslMode.Require]).toEqual({ rejectUnauthorized: false });
  });

  // mysql2 checks the chain alone unless told otherwise
  test('check the host name too on verify-full', () => {
    expect(SSL_OPTIONS[SslMode.VerifyFull]).toEqual({
      rejectUnauthorized: true,
      verifyIdentity: true,
    });
  });
});
