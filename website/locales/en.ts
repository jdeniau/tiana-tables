// Rich text: <code>…</code> and <link>…</link> are rendered by the components.
export default {
  'meta.title': 'Tiana Tables: a SQL client for developers',
  'meta.description':
    'A MySQL, MariaDB, PostgreSQL and SQLite client for developers, on Linux, macOS and Windows. Browse, query and edit your data efficiently. Easy-to-use and pretty.',
  'nav.label': 'Sections',
  'nav.editor': 'Editor',
  'nav.browse': 'Browse',
  'nav.keyboard': 'Keyboard',
  'nav.privacy': 'Privacy',
  'nav.charts': 'Charts',
  'nav.themes': 'Themes',
  'nav.ssh': 'SSH',
  'nav.download': 'Download',
  'language.current': 'Language: {name}',
  'language.offer': 'This site is available in English',
  'theme.label': 'Theme',
  'theme.system': 'System theme',
  'theme.dark': 'Dark',
  'theme.light': 'Light',

  'hero.eyebrow':
    'MySQL · MariaDB · PostgreSQL · SQLite · Linux, macOS, Windows',
  'hero.title': 'A SQL client for developers',
  'hero.title.short': 'A SQL client for devs',
  'hero.lead':
    'Browse, query and edit your data efficiently, without leaving the keyboard. Easy-to-use, pretty and multiplatform.',
  'hero.download': 'Download',
  'hero.source': 'Source on GitHub',
  'hero.other': 'Other platforms',
  'spec.engines': 'Engines',
  'spec.engines.value': 'MySQL, MariaDB, PostgreSQL, SQLite',
  'spec.runsOn': 'Runs on',
  'spec.runsOn.value': 'Linux, macOS, Windows',
  'spec.connects': 'Connects',
  'spec.connects.value': 'Direct, SSL or SSH tunnel',
  'spec.themes': 'Themes',
  'spec.themes.value': '{count, number} themes',
  'spec.languages': 'Languages',
  'spec.languages.value': 'English, French',
  'spec.account': 'Account',
  'spec.account.value': 'None. No telemetry',
  'spec.license': 'License',
  'spec.latest': 'Latest',
  'app.label':
    'Tiana Tables browsing the article table, filtered on its status',
  'app.caption':
    'This window is HTML, drawn with the palette picked in the title bar, like the app. Sample data: “Le Fil”, the development dataset.',

  'editor.title': 'SQL editor',
  'editor.meta': 'Monaco, the editor of VS Code',
  'editor.lead':
    'It knows the grammar of your engine, the schema of your database and the queries you ran on it: enough to write the next one with you.',
  'editor.builder.title': 'The tab, tab, tab query builder',
  'editor.builder.text':
    'Start a query: past the caret, the editor shows the next clause your history would write, and Tab writes it. The history stays on your machine.',
  'editor.items': [
    'The completion lists first what you use most: the tables you read, the ones you join with those of the query, the columns you pick. And only what fits the caret: after <code>a.</code>, that table’s columns; elsewhere, the keywords valid there.',
    'Completing a table in <code>FROM</code> or <code>JOIN</code> writes its alias, and the <code>ON</code> clause when a foreign key links it to a table already in the query.',
    'Underlines syntax errors as you type, and warns on unknown columns like <code>u.emial</code>. Never on valid SQL.',
    'Runs the statement under the caret, or all of them in order, stopping at the first error.',
  ],
  'editor.label':
    'SQL editor writing a query from the history, one Tab per clause',
  'editor.caption':
    'A sample history, where <code>commentaire</code>, <code>article</code> and <code>lecture</code> ran most: the completion lists them first.',

  'browse.title': 'Browse',
  'browse.meta': 'virtualized grid, instant rendering',
  'browse.lead':
    'A wide table scrolls without stuttering, and the next rows are one click away.',
  'browse.items': [
    'Filter with a <code>WHERE</code> clause, remembered per table.',
    'Right-click a cell to filter on its value, on your clipboard, or on whatever you want.',
    'A foreign key is followed by the label of the row it points at, and is a link: click through to that row.',
    'Copy the values of the cells you click, or whole rows as TSV, CSV, Markdown, JSON or SQL <code>INSERT</code>.',
  ],

  'edit.title': 'Edit',
  'edit.meta': 'optimistic conflict detection',
  'edit.lead': 'Double-click a cell to open the editor of its column type.',
  'edit.editors.label': 'Cell editors',
  'edit.editors': ['date picker', 'ENUM / SET', 'JSON', 'input'],
  'edit.text':
    'If the value changed, or the row was deleted, since you loaded it, you choose what happens. Nothing is overwritten silently. A cell that cannot be written says why: no primary key, generated column, binary column.',

  'keyboard.title': 'Keyboard',
  'keyboard.meta': 'the main shortcuts',
  'keyboard.lead':
    'From one table to the next, from the grid to the editor: your hands can stay on the keyboard.',
  'keyboard.text':
    'The keys follow VS Code and your browser, and the menus and buttons show theirs, so you learn them as you go.',
  'keyboard.navigate': 'Go to a table or a database',
  'keyboard.sqlPanel': 'Open the SQL panel',
  'keyboard.run': 'Run the statement under the caret',
  'keyboard.move': 'Move from cell to cell',
  'keyboard.extend': 'Extend the selection',
  'keyboard.edit': 'Edit the cell',
  'keyboard.delete': 'Set to NULL, or delete the rows',
  'keyboard.copy': 'Copy the cells or the rows',
  'keyboard.goToId': 'Go to a row by its id',
  'keyboard.escape.key': 'Esc',
  'keyboard.escape': 'Clear the selection',
  'keyboard.connection': 'Next connection',
  'keyboard.history': 'Back, forward',

  'privacy.title': 'Your machine',
  'privacy.meta': 'credentials',
  'privacy.statement': ['No account.', 'No cloud sync.', 'No telemetry.'],
  'privacy.lead': 'Tiana Tables runs on your machine, against your databases.',
  'privacy.text':
    'Connection passwords are encrypted through the system keychain. When there is none, the app tells you the passwords are only obfuscated, instead of pretending otherwise.',

  'databases.title': 'Databases',
  'databases.meta': 'what is in scope',
  'databases.ssl': 'SSL, Required or Verified',
  'databases.ssh': 'SSH tunnel',
  'databases.others': 'Other SQL engines',
  'databases.admin': 'Server and user administration',
  'databases.supported': 'supported',
  'databases.outOfScope': 'out of scope',
  'databases.text':
    'A PostgreSQL connection opens one database, and lists its schemas where a MySQL server lists its databases. A SQLite connection opens a file. With nothing to connect to yet, the app opens the small SQLite news site it ships with. Another engine that shares enough of the SQL standard can be discussed in an issue.',

  'charts.title': 'Charts',
  'charts.meta': 'bar or line, from any result',
  'charts.lead':
    'Any raw SQL result with a numeric column flips to a bar or line chart. You pick the X axis and the series.',
  'charts.quote':
    'A result with a <code>LIMIT</code> is refused on purpose: a chart of a partial result is a lie.',
  'charts.text':
    'Copy it as an image, or save it as a PNG for the slide you were asked for.',
  'charts.label':
    'Monthly reads and identified readers, January 2024 to September 2026, both rising',

  'themes.title': 'Themes',
  'themes.meta': '{count, number} base16 palettes · press T to cycle',
  'themes.lead':
    'From Dracula to Solarized, light and dark. The theme reaches the whole app, grid and SQL editor included. This page uses the same palettes: pick one.',

  'ssh.title': 'SSH tunnel',
  'ssh.meta': 'since v1.24.0',
  'ssh.lead':
    'Reach a database behind an SSH server, the way your terminal does.',
  'ssh.items': [
    'The tunnel runs the <code>ssh</code> command of your machine: your <code>~/.ssh/config</code>, <code>known_hosts</code> and SSH agent apply.',
    'Leave the SSH user empty and it comes from your config.',
    'What ssh asks, the app asks: an unknown server shows its fingerprint before you trust it, a passphrase is asked when a key needs one.',
    'The database host and port are the ones the SSH server sees.',
  ],
  'ssh.caption': 'Sample values, in the form and the question the app shows.',

  'download.title': 'Download',
  'download.meta': 'v{version} · MIT',
  'download.platform': 'Platform',
  'download.file': 'File',
  'download.row.deb': 'Linux · Debian, Ubuntu',
  'download.row.rpm': 'Linux · Fedora, openSUSE',
  'download.row.macArm': 'macOS · Apple silicon',
  'download.row.macIntel': 'macOS · Intel',
  'download.row.windowsSetup': 'Windows',
  'download.button.deb': 'Download .deb',
  'download.button.rpm': 'Download .rpm',
  'download.button.macArm': 'Download for Apple silicon',
  'download.button.macIntel': 'Intel',
  'download.button.windowsSetup': 'Download for Windows',
  'download.note.linux':
    '.deb for Debian and Ubuntu, .rpm for Fedora and openSUSE',
  'download.note.macos': 'Apple silicon for M1 and later, Intel for older Macs',
  'download.note.windows': 'Installer for 64-bit Windows',
  'download.all':
    'Every build, and its release notes, on the <link>releases page</link>.',
  'download.source': 'Or build it from the sources, with Node 26:',
  'download.contributing':
    'Contributions are welcome: see <link>CONTRIBUTING.md</link>.',

  'foot.credits': 'Tiana Tables · MIT · Julien Deniau',
  'foot.issues': 'Issues',
  'foot.releases': 'Releases',
};
