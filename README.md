<h1 align="center">
  <img src="images/icons/icon.png" alt="" width="120" /><br />
  Tiana Tables
</h1>

<p align="center">
  <strong>A MySQL, MariaDB, PostgreSQL and SQLite desktop client for developers.</strong><br />
  Browse, query and edit your data on Linux, macOS and Windows.
</p>

<p align="center">
  <a href="https://github.com/jdeniau/tiana-tables/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/jdeniau/tiana-tables?label=download" /></a>
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/github/license/jdeniau/tiana-tables" /></a>
  <img alt="Platforms" src="https://img.shields.io/badge/platform-linux%20%7C%20macOS%20%7C%20windows-lightgrey" />
</p>

<p align="center">
  <img src="docs/screenshots/hero.png" alt="Tiana Tables browsing a table" width="900" />
</p>

## Why

Most SQL GUIs are built for database administration. Tiana Tables is built for
the daily job, and it tries to be:

- **easy to use**: reaching your data, and changing it, should be easy for every
  task a developer has to do on a daily basis;
- **pretty**, as far as a SQL tool can be considered pretty;
- **multi-platform**: a real desktop application on Linux, macOS and Windows,
  with what you expect from a modern one.

## SQL editor

<img src="docs/screenshots/sql-editor.png" alt="SQL editor with completion" width="700" />

The editor is Monaco, the one from VS Code. It knows the grammar of your
connection's engine and your schema, so it can do more than color keywords:

- **Completion on tables, columns and aliases.** After `alias.`, you get that
  table's columns and nothing else — an unresolved qualifier suggests nothing
  rather than every column in the query.
- **Completing a table in `FROM` or `JOIN` writes the alias for you** — and the
  `ON` clause too, when a foreign key links it to a table already in the query.
- **Keyword suggestions come from the grammar**, so you only get the keywords
  that are valid at the caret.
- **Syntax errors are underlined** as you type.
- **Table names and aliases get their own color.**
- **Unknown columns are warnings** on qualified references (`u.emial`). Bare
  columns are never flagged: they may come from a CTE, a subquery or an alias,
  and a wrong warning on valid SQL is worse than no warning.

The `WHERE` filter above a table is the same editor, and completes that table's
columns.

## Browsing

The grid is virtualized, so a wide table scrolls without stuttering. Rows load
100 at a time. Filter with a `WHERE` clause, which is remembered per table, or
right-click a cell to filter on its value, on your clipboard, or on something
you type. A foreign key is followed by the label of the row it points at, and
is a link: click through to that row.

## Editing

Double-click a cell to open it in the editor matching its column type — date
picker, `ENUM` / `SET` dropdown, JSON editor, plain input.

Writes are guarded by optimistic conflict detection: if the value changed, or
the row was deleted, since you loaded it, you are asked whether to reload or
overwrite instead of silently clobbering. Cells that cannot be written say why
(no primary key, generated column, binary column).

A cell of a SQL result is written in the table and the row it is read from, aliases and joins included, when the statement reads that table once, straight rather than through a view, a subquery, a `UNION` or a `WITH`, and selects its whole primary key. Every row of the result showing that row takes the new value.

`Ctrl+I` (`⌘I` on macOS) writes a new row in the side panel, each column in the editor a cell of its type gets. A column left alone shows what the server will put in it — its default, `NULL`, the next number, or for a date just that it keeps its default — and an empty field is told apart from `NULL`. The inserted row is read back from the server and pinned at the top of the grid until the next reload, wherever the filter and the order would place it.

## Charts

<img src="docs/screenshots/chart.png" alt="Line chart of a SQL result" width="700" />

Any raw SQL result with a numeric column can be flipped to a bar or line chart —
you pick the X axis and the series. A result with a `LIMIT` is refused on
purpose: a chart of a partial result is a lie.

## Themes and languages

<img src="docs/screenshots/themes.png" alt="The app in nine themes, five dark and four light" width="900" />

25 base16 themes, light and dark — Dracula, Nord, Solarized, Gruvbox,
Catppuccin, Tokyo Night, Rosé Pine… The theme applies to the whole app, grid and
SQL editor included.

The interface is available in English and French.

## Credentials

Tiana Tables runs on your machine, against your databases. No account, no cloud
sync, no telemetry.

Connection passwords are encrypted through the OS keychain. If none is
available, the app tells you your passwords are only obfuscated rather than
pretending otherwise.

## Install

Download the latest build for your platform from the
[releases page](https://github.com/jdeniau/tiana-tables/releases/latest).

## Database support

Tiana Tables supports MySQL, MariaDB, PostgreSQL and SQLite.

A PostgreSQL connection opens one database, and the app browses its schemas the
way it browses the databases of a MySQL server: the schema list is where the
database list would be.

A SQLite connection opens an existing database file.

A connection can be encrypted, with the modes libpq names: `Required` encrypts
and takes the server certificate as it comes (the `sslmode=require` of a
connection string, as Prisma Postgres hands one out), `Verified` also checks
that the system trusts the certificate and that it names the host. Give
`Verified` a host name rather than an IP address: both drivers check the
certificate of an IP host against `localhost`, so a certificate issued for the
IP is rejected. A custom CA file is not supported yet.

I do not plan to support other database systems. If one shares enough of the SQL
standard, open an issue and we can discuss it — but I will probably turn down
anything too far from SQL, as it would make the app worse at SQL and harder to
maintain.

Database and user administration is out of scope, and will stay so for a long
time. Use an admin-oriented tool for that, or just write the SQL.

## Contributing

See [CONTRIBUTING.md](.github/CONTRIBUTING.md).

```sh
npm install -g corepack   # Node 26, which ships no corepack
corepack enable yarn
yarn install
yarn start        # run the app in development
yarn test         # Vitest
yarn test:stories # every story, in headless Chromium
yarn lint         # TypeScript + ESLint
yarn storybook    # component workshop, port 6006
```

## Release a new version

From a clean `main`:

```sh
yarn release <major|minor|patch|x.y.z>
```

[`dev/release.sh`](dev/release.sh) bumps the version in `package.json`, commits and tags it, pushes `main` and the tag, then creates the GitHub release with generated notes.

## License

[MIT](LICENSE) — Julien Deniau
