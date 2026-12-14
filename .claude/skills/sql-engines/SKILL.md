---
name: sql-engines
description: >
  Use when adding a database engine to Tiana Tables (SQLite, SQL Server, CockroachDB…), or changing what differs between MySQL/MariaDB and PostgreSQL: a dialect (quoting, literals, metadata queries, the guarded cell write), a driver (connecting, field kinds, write results, error codes), or the editor grammar of an engine. Triggers on src/sql/dialect/, src/sql/driver/, DatabaseEngine, FieldKind, GuardedUpdate, ReadQuery, or "support for <db>".

paths:
  - 'src/sql/dialect/**'
  - 'src/sql/driver/**'
  - 'src/sql/engine.ts'
---

# SQL engines

A connection has an **engine** (`DatabaseEngine`, `src/sql/engine.ts`): a driver and a dialect, not a product — MariaDB is `MySQL`, same protocol, same driver, same quoting. What differs between engines lives in three places, each keyed by engine, and nowhere else: **no `if (engine === …)` in between**.

| Place                                                  | Holds                                                                                                      | May import                                    |
| ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `src/sql/dialect/<engine>/`                            | SQL **text**: quoting, literals, the six metadata questions, the guarded cell write and its interpretation | no driver — the renderer loads it             |
| `src/sql/driver/<engine>/`                             | connecting, sending, reading the answer into the app's shapes, tagging errors                              | the driver package; main process only, lazily |
| `src/sql/parser/index.ts` + `MonacoEditor/language.ts` | the dt-sql-parser grammar and the Monaco language (see the `sql-editor` skill)                             | —                                             |

## Adding an engine, in order

Adding a member to `DatabaseEngine` stops the build until every `Record<DatabaseEngine, …>` has an entry, so write the dialect and the driver **standalone** first (their own tests import them directly), then land one commit that adds the member and registers it everywhere:

1. `dialect/<engine>/`: `index.ts` (the `Dialect` object), `escape.ts`, `metadata.ts`, `guardedUpdate.ts`, each with its test file.
2. `driver/<engine>/`: `index.ts` (the `Driver`), `fieldKind.ts`, with tests.
3. The registration commit — `grep -rn "Record<DatabaseEngine" src` lists them: `DIALECTS` (`dialect/index.ts`), `IMPORTS` (`driver/index.ts`, a lazy `import()`), `PARSERS` and `OWN_GRAMMAR` (`parser/index.ts`), `LANGUAGES` (`MonacoEditor/language.ts`), `DEFAULTS` (port and user, `Connection/ConnectionForm.tsx`, a `Record<ServerEngine, …>` the grep misses), `ICON_BY_ENGINE` (`Connection/EngineIcon.tsx`, from `simple-icons`), `URL_FORMAT` (its SSL parameter in a connection URL, `Connection/connectionUrl.ts`, a `Record<ServerEngine, …>` too, with its schemes in `ENGINE_BY_SCHEME`). Plus the ICU `select` `connection.engine.name` in `locales/en.ts` then `fr.ts`, and connection errors in `src/sql/connectionError.ts`.
4. The docs: README ("Database support", one sentence for the user), the "SQL engines" section of `CLAUDE.md`, this skill, the `sql-editor` skill.

`dialect.contract.test.ts` iterates `Object.values(DatabaseEngine)`, so the new dialect is held to the common rules as soon as it is registered.

**Decide first what the UI's "database" is.** The UI browses a list of databases, then tables. On PostgreSQL that list is the **schemas** of the one database a connection opens (`ConnectionObject.database`, a form field shown for that engine only), so routing, contexts and `configByDatabase` stay the same for every engine. An engine with a single namespace (SQLite) answers one entry.

**A file engine reaches no server.** Its connection is a `FileConnection` (`file`, no host, credentials or SSH), told apart from a `ServerConnection` by `opensFile` / `isFileEngine` (`engine.ts`), and `ConnectionStack.#openFile` hands the driver the path alone, with nothing to decrypt. The form picks the file through `PICK_DATABASE_FILE` (the native dialog, main process), and a refused open is `cannotOpenFile` or `notADatabase` (`connectionError.ts`): SQLite's `CANTOPEN` does not tell a missing file from a directory or a permission problem. Its `DEFAULTS` entry is absent (`Record<ServerEngine, …>`), and its grammar is borrowed: `OWN_GRAMMAR` (`parser/index.ts`) keeps another engine's syntax errors off it.

## The dialect contract (`dialect/types.ts`, `dialect/metadata.ts`)

- `escapeIdentifier` refuses the empty string, doubles its own quote character and keeps a dotted name whole; `qualify` quotes each part on its own.
- `useDatabase` is one statement making unqualified names resolve in that database **alone** — on PostgreSQL `SET search_path TO "s"`, without `public`, so a name found nowhere else does not resolve behind the user's back.
- `escapeLiteral` takes a string only. `booleanLiteral`, `bytesLiteral` spell the server's own forms.
- **Each metadata question is a `readQuery`**: the SQL, the values it binds, a zod schema of a row and a `read` of the rows, side by side. The dialect runs nothing (`ConnectionStack.#answer` does), so its tests are synchronous. Rules:
  - the reading is code, never the `AS` of a `SELECT` (PostgreSQL folds unquoted aliases to lower case);
  - names come back in any order — `ConnectionStack` sorts them by code unit, since collations disagree;
  - `listTables` answers each relation with its `RelationKind`, read in code from the server's own word (`TABLE_TYPE`, `relkind`, `pragma_table_list.type`): MariaDB also lists `SYSTEM VIEW`, `SEQUENCE`, `SYSTEM VERSIONED` and `TEMPORARY`, and a word the map does not hold is a table;
  - `listForeignKeys` keeps the pairs of a composite key (on PostgreSQL through `pg_constraint.conkey`/`confkey` `unnest … WITH ORDINALITY`; `information_schema.constraint_column_usage` has no ordinal and yields a cross product), and leaves out a key to another schema — a missing link beats a wrong one;
  - `ColumnDetail` is facts (`nullable`, `generated`, `binary`, `hasJsonType`, `allowedValues`, `multiValued`), resolved by the dialect: a PostgreSQL enum's labels are only in `pg_enum`, so the renderer could not derive them;
  - `DescribedColumn` keeps MySQL's vocabulary (the structure page's heads: `Key` = `PRI`/`UNI`/`MUL`, `Extra`); another engine synthesises it and names the gap (PostgreSQL marks every column of a composite index `MUL`). `References` is computed in neutral code from `listForeignKeys`.
- **The guarded write** (`GuardedUpdate`): `write` changes the cell only if it still holds what the grid showed; `outcomeOfWrite` settles it from the write alone or answers `undefined`; then `readBack` (a `readQuery`) and `outcomeOfReadBack` tell a conflict from a deleted row. `updateCell` has no engine branch. Each dialect's decision table is tested on hand-written answers.
- **The delete of rows** (`deleteRows`): one `DELETE` naming each row by its whole primary key (`rowsClause`), bounded by `LIMIT <rows>` where the engine has one; a request naming no row or an empty key is refused, since its `WHERE` would match the whole table.

## The driver contract (`driver/index.ts`)

- `connect(params, options)` takes named `ConnectionParams`, never a spread of the stored connection. Decryption is not the driver's job (`#reachServer` in `src/sql/index.ts`).
- **One statement per query, enforced by the driver**: `multipleStatements` off on mysql2, `queryMode: 'extended'` always on `pg` (it refuses a second statement with `42601`, while a `CREATE FUNCTION … $$ …; $$` still passes).
- Named placeholders are rewritten **only for statements with `values`**; the editor's SQL travels as written.
- `query()` answers rows, or a `WriteResult` `{ affectedRows, insertId }` (`insertId: null` where the engine has none) — `Array.isArray` tells them apart, no driver key is read.
- Each column gets a `ResultField` whose `FieldKind` is mapped from the driver's **named** constants (`Types`, `pg.types.builtins`), with a test holding the map exhaustive. Its `origin` is the database, table and column it is read from, never their aliases, `null` for an expression (mysql2's `db` / `orgTable` / `orgName`; `pg` gives an OID and a number, resolved once per column by `columnOrigins.ts`; `node:sqlite`'s `database` / `table` / `column`). A driver handed the three names builds it with `columnOrigin` (`resultField.ts`), which answers `null` when one is missing, whether `null`, `undefined` or an empty string. The renderer reads it through `originIn`, which leaves out a table of another database: the foreign keys and columns it holds are the current database's.
- **A view of another database can name a table of the current one as its columns' origin** (the View column origin row below), so a result that reads any relation of another database keeps read-only the columns its `SELECT` list ties to no table (`readsOf`, `tableKeysOf`).
- **Decode only what the app reads as something other than text** — booleans, numbers, JSON objects, bytes — and leave the rest as the server spells it (`{a,b}`, `1 day 02:00:00`): an object would render as JSON and be written back as a malformed literal.
- **A date stays the server's text** (mysql2 `dateStrings`, no `pg` parser for `DATE` / `TIMESTAMP` / `TIMESTAMPTZ`), parsed as Temporal only where the renderer computes on it: a `Date` drops microseconds and shifts a wall clock the machine's zone skips, and no connection time zone is forced.
- A refused statement is tagged **at the source** with `asSqlError(error, { code, errno? })` (`sqlError.ts`); `SqlErrorComponent` prints the code alone when there is no number. Connection failures are classified in `connectionError.ts` from the engine's own codes (PostgreSQL's SQLSTATE: `28P01`, `3D000`, `53300`…).
- `isConnectionLost(error)` is on the connection, and matched on what the driver really says — measured, never guessed.
- TLS follows `SslMode` (libpq's vocabulary); check what each mode does through the real driver.
- A real `yarn package` proves the bundle: the driver lands in a lazy chunk, and optional native modules must stub out.

## The engines side by side

| Concern            | MySQL / MariaDB                                                                                                                              | PostgreSQL                                                          | SQLite                                                                                                                      |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Identifier         | `` `name` ``                                                                                                                                 | `"name"`                                                            | `"name"`                                                                                                                    |
| Boolean literal    | `1` / `0`                                                                                                                                    | `TRUE` / `FALSE`                                                    | `1` / `0` (`TRUE` only spells `1`)                                                                                          |
| Bytes literal      | `X'…'` (valid when empty, unlike `0x…`)                                                                                                      | `decode('…', 'hex')` (independent of `standard_conforming_strings`) | `X'…'`                                                                                                                      |
| Switch database    | `USE db`                                                                                                                                     | `SET search_path TO "schema"`                                       | none (`useDatabase` undefined): one database, `main`, every name qualified                                                  |
| Null-safe equality | `<=>`                                                                                                                                        | `IS NOT DISTINCT FROM`                                              | `IS`                                                                                                                        |
| Guarded write      | `affectedRows` is ambiguous (same value rewritten), so a read-back with `guardMatches`                                                       | `RETURNING` settles the common case in one query                    | `RETURNING`, as on PostgreSQL; the new value is bound as text, which the column's affinity converts                         |
| JSON in the guard  | —                                                                                                                                            | `json` has no `=`: `CAST(… AS jsonb)` on both sides                 | — (JSON is text, compared as written)                                                                                       |
| Placeholders       | `named-placeholders` (mysql2 option, per query)                                                                                              | our `:name` → `$n` rewriter                                         | `node:sqlite` binds `:name` itself                                                                                          |
| SQL error          | `code` + `errno`                                                                                                                             | SQLSTATE in `code`, no `errno`                                      | `errstr` in `code`, the extended `errcode` in `errno`                                                                       |
| Enum labels        | parsed from `COLUMN_TYPE`                                                                                                                    | `pg_enum`                                                           | none: a `CHECK (x IN (…))` is not read                                                                                      |
| JSON column        | MariaDB: `LONGTEXT` + `CHECK`, reads `hasJsonType: false`; its result field is `FieldKind.Json` through the extended format `json` (10.5.2+) | `json` / `jsonb`                                                    | a declared type `JSON` (numeric affinity), read `hasJsonType: false`, its result field `FieldKind.Json`                     |
| JSON value         | the server's text (`jsonStrings`)                                                                                                            | the server's text (`json` / `jsonb` left out of the decoded types)  | the stored text                                                                                                             |
| View column origin | MariaDB: the view's alias, in the database of the table it reads; none for a `TEMPTABLE` view                                                | the view                                                            | the table the view reads, in `main` for a `temp` view too                                                                   |
| Editor language    | `mysql`                                                                                                                                      | `pgsql` (colours `"quoted"` identifiers as strings)                 | `sqlite`, coloured by `pgsql`'s tokenizer and parsed by PostgreSQL's grammar, which reports no syntax error (`OWN_GRAMMAR`) |

## Verifying an engine

- **A dev container per engine in `compose.yaml`**, persistent (named volume), connections named with `(dev)`. Every claim about what the server or driver accepts is measured there, through the real driver, **on every schema** of the server, system schemas included. A file engine gets a file built by a script instead (`dev/fixtures/sqlite/load.mjs` writes `dev/tiana_dev.sqlite`).
- **A verification schema** (see `dev/fixtures/postgres/verification.sql`, `dev/fixtures/sqlite/verification.sql`) holding what a fixture forgets: a composite foreign key, one to another schema, an enum, `json` and `jsonb`, generated and identity columns, a comment and none, arrays, bytes, a view, a materialised view, a partitioned table, an identifier holding a quote and a dot, two schemas that sort differently by collation and by code unit.
- Tests: the dialect's text as hand-written literals in its own test files; the guarded write's decision table per dialect; `src/sql/index.test.ts` routes a connection of the engine and checks each statement holds a marker of its dialect (`pg_catalog.*`).
- **In the app** (the `verify-live` skill), against the new engine then the others for non-regression: open the connection, move between databases, scroll a wide table, filter with `WHERE` and from a cell's context menu (a value holding an apostrophe), follow a foreign key, open the structure page, edit a cell of each type, force a conflict by changing the row elsewhere, run several statements including a function body holding `;`, check completion and error underlining, draw a chart, and switch engines without restarting.

## Known gaps

Each is its own `fix`, none measured yet:

- MySQL 8 `DEFAULT_GENERATED`: a `DEFAULT CURRENT_TIMESTAMP` column has `EXTRA = 'DEFAULT_GENERATED'`, and `isGenerated` (`/GENERATED/i`, `dialect/mysql/columnSemantics.ts`) makes it read-only. Fix: `/(VIRTUAL|STORED) GENERATED/i`. No MySQL 8 container yet.
- Spatial subtypes (`point`, `polygon`, `multi*`…) are missing from `BINARY_DATA_TYPES`.
- `lower_case_table_names=2` (macOS MySQL): the structure page's `References` compares names with `===`.
- A MySQL `CALL` answers `[RowDataPacket[], ResultSetHeader]` and reaches the grid as nonsense rows (`toQueryReturn`, `driver/mysql/index.ts`).

MariaDB, measured on 11.8:

- A derived table or a CTE is named by its alias as the origin table (`SELECT x.id FROM (SELECT id FROM article) x` reads from `x`), where MySQL 8.4, PostgreSQL and SQLite resolve the base table: such a column links nowhere, unless a real table holds that name.

SQLite, each measured on `dev/tiana_dev.sqlite`:

- A `UNION` gives each column the origin of one member, the first of a statement and the last of a view, where MySQL and PostgreSQL give none: the rows of the other members follow that member's keys.

- A `CHECK (x IN (…))` list is not read as allowed values: the cell editor offers free text where a MySQL `ENUM` or a PostgreSQL enum offers a choice.
- A column declared with no type keeps what it is given, and the edit is bound as text: `42` edited to `43` is stored as the text `'43'`.
- A virtual table (`fts5`) lists its columns as `unknown` and is read-only; its shadow tables are left out of the list.
- Only `main` is listed: a database `ATTACH`ed in the editor is reachable there, never in the sidebar.
- The structure page reads no `AUTOINCREMENT` in `Extra`, no collation (`COLLATE NOCASE`) and no comment (SQLite keeps none but the `--` of the `CREATE` text).
- `splitStatements` cuts a `CREATE TRIGGER … BEGIN …; END` at its inner `;`, as PostgreSQL's lexer sees it: the editor counts two statements, the caret's is `END`, which SQLite reads as `COMMIT` (`cannot commit - no transaction is active`), so no trigger is created from the editor.
- A query runs synchronously in the main process: a 4 s query held a configuration read for 3.9 s while the renderer kept painting, and the 1 s busy timeout holds it the same way while another process writes the file.
