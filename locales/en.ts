export default {
  cancel: 'Cancel',
  edit: 'Edit',
  save: 'Save',
  filter: 'Filter',
  // ICU select on the `ValidationError` enum
  'cell.detail.error':
    '{error, select, invalidJson {This is not valid JSON.} other {This value cannot be saved.}}',
  'cell.detail.linkedRow.label': 'Linked row',
  'cell.detail.linkedRow.noRow': 'No row of {table} has {key}',
  'cell.detail.linkedRow.searching': 'searching…',
  'cell.detail.linkedRow.showMore':
    '{count, plural, one {Show the other column} other {Show the # other columns}}',
  'cell.detail.nullPlaceholder': '(NULL)',
  // ICU select on the `NotEditableReason` enum
  'cell.detail.readOnly':
    '{reason, select,' +
    ' binary {Read-only: a binary column cannot be edited as text.}' +
    ' generated {Read-only: this column is computed by the server.}' +
    ' indirectRead {Read-only: the statement does not read this column straight from its table (a view, a subquery, a UNION or a WITH).}' +
    " keyNotInResult {Read-only: select the whole primary key of this column's table to edit it.}" +
    " keysUnread {Read-only: the primary key of this column's table could not be read.}" +
    ' noPrimaryKey {Read-only: no primary key identifies this row.}' +
    ' removed {Read-only: this row is no longer in the result, shown to compare with the one kept.}' +
    ' stale {Read-only: read before the last write to its row. Run the query again to edit it.}' +
    " tableReadTwice {Read-only: the statement reads this column's table twice, so its row is ambiguous.}" +
    ' unknownColumn {Read-only: this column belongs to no table of this database.}' +
    ' other {Read-only.}}',
  // `zone` is `none` outside a connection
  'cell.detail.serverTime':
    '{zone, select,' +
    ' none {Server time: the value is read and written as the server holds it, whichever zone the grid shows dates in.}' +
    ' other {Server time ({zone}): the value is read and written as the server holds it, whichever zone the grid shows dates in.}}',
  'cell.detail.setNull': 'Set to NULL',
  'cell.foreignKey.open': 'Open the referenced row',
  'cell.foreignKey.referencing': 'The rows pointing here',
  'cell.foreignKey.referencingList': 'Pointing at {table} {key}',
  'cell.write.cancel': 'Cancel my change',
  'cell.write.changed.description':
    'This cell was written by someone else since the row was loaded. Overwrite it with your value, or cancel your change.',
  'cell.write.changed.title': 'The value changed in the database',
  'cell.write.close': 'Close',
  'cell.write.deleted.description':
    'The row was deleted since it was loaded, so nothing was written.',
  'cell.write.deleted.title': 'The row no longer exists',
  'cell.write.failed.title': 'The value could not be written',
  'cell.write.overwrite': 'Overwrite',
  'cell.write.serverValue': 'In the database',
  'cell.write.yourValue': 'Your value',
  'config.encryption.insecureBackend.detail':
    'Storage backend: {backend}. Install a keyring (gnome-keyring, KWallet) and restart the application to store your passwords encrypted.',
  'config.encryption.insecureBackend.message':
    'No system keyring was found, so your connection passwords are only obfuscated, not encrypted.',
  'config.encryption.insecureBackend.title': 'Passwords are not encrypted',
  'config.encryption.unavailable.message':
    'Your system refused to encrypt the connection passwords, so the configuration was not saved. Unlock your keyring, then restart Tiana Tables.',
  'config.encryption.unavailable.title': 'Configuration not saved',
  'config.unreadable.blank': 'Start with a blank configuration',
  'config.unreadable.detail':
    'Restoring or starting blank keeps the unreadable file as {backupPath}.',
  'config.unreadable.empty': 'The file is empty.',
  'config.unreadable.message':
    'Your configuration file could not be read: {path}',
  'config.unreadable.notAnObject': 'The file does not hold a configuration.',
  'config.unreadable.quit': 'Quit to fix the file',
  'config.unreadable.restore':
    'Restore the version of {date, date, medium}, {date, time, short}',
  'config.unreadable.title': 'Configuration unreadable',
  'config.writeFailed.message':
    'Your changes stay in the app, and each new change tries to save them again: they are lost if you quit before one succeeds. Reason: {reason}',
  'config.writeFailed.title': 'Configuration not saved',
  'chart.axis.x': 'X axis',
  'chart.axis.y': 'Series',
  'chart.export.copied': 'Copied',
  'chart.export.copy': 'Copy as image',
  'chart.export.download': 'Save as PNG',
  'chart.kind.bar': 'Bars',
  'chart.kind.line': 'Line',
  'chart.tab.chart': 'Chart',
  'chart.tab.data': 'Data',
  'chart.truncated': 'Only the first {count, number} rows are plotted.',
  // ICU select on the `ChartUnavailableReason` enum
  'chart.unavailable':
    '{reason, select,' +
    ' notTabular {This result has no rows to plot.}' +
    ' hasLimit {The query has a LIMIT: the result is partial, and a chart of it would be misleading. Remove the LIMIT to plot it.}' +
    ' noRow {The query returned no row.}' +
    ' noNumericColumn {Plotting needs a numeric column to chart against another column.}' +
    ' other {This result cannot be plotted.}}',
  'connect.new': 'New connection',
  'connection.card.neverOpened': 'Never opened yet',
  'connection.card.open': 'Open',
  'connection.card.resume': 'Resume in',
  'connection.card.sql': 'SQL editor',
  'connection.close': 'Close connection',
  'connection.connecting': 'Connecting…',
  'connection.delete.confirm': 'Delete',
  'connection.delete.description':
    'The connection leaves the list with its saved password, which cannot be undone.',
  'connection.delete.title': 'Delete {name}?',
  // ICU select on `DatabaseEngine`: product names, the same in every language
  'connection.engine.name':
    '{engine, select, mysql {MySQL / MariaDB} postgresql {PostgreSQL} sqlite {SQLite} other {{engine}}}',
  'connection.failed.back': 'Back to connections',
  // ICU select on the `ConnectionFailure` enum
  'connection.failed.reason':
    '{reason, select,' +
    ' timeout {The server did not answer within {seconds} seconds.}' +
    ' refused {The server refused the connection. Check that it is running, and that the port is the right one.}' +
    ' unknownHost {This host name could not be resolved.}' +
    ' accessDenied {The server rejected these credentials.}' +
    ' unknownDatabase {The server has no database of this name.}' +
    ' tooManyConnections {The server accepts no more connections for now, from this user or from anyone.}' +
    ' encryptionRequired {The server only accepts encrypted connections. Set SSL to Required in the connection form.}' +
    ' encryptionUnsupported {The server does not accept encrypted connections. Set SSL to Disabled in the connection form.}' +
    ' certificateRejected {The server certificate could not be verified. Set SSL to Required to encrypt without checking it.}' +
    ' reset {The server closed the connection while it was being opened. A server that only accepts encrypted connections does that: try setting SSL to Required in the connection form.}' +
    ' keyringLocked {Your keyring is locked, so the saved password could not be read. Unlock it, then retry.}' +
    ' passwordUnreadable {The saved password was encrypted with a key this machine no longer has. Type it again in the connection form.}' +
    ' sshMissing {No ssh command was found on this machine: the SSH tunnel runs the OpenSSH client of the system. Install it, then retry.}' +
    ' sshAuthFailed {The SSH server refused to log you in. Check that ssh logs in to it from a terminal, with the same user.}' +
    ' sshHostKeyChanged {The SSH server does not show the host key your known_hosts holds for it: it may have been reinstalled, or someone may stand in between. If it was reinstalled, remove its old key with ssh-keygen -R, then retry.}' +
    ' sshHostKeyRejected {The host key of the SSH server was not accepted.}' +
    ' sshForwardFailed {The SSH server could not reach the database. The host and port are the ones the SSH server sees.}' +
    ' cannotOpenFile {This file could not be opened: it does not exist, it is a folder, or your account may not open it.}' +
    ' notADatabase {This file is not an SQLite database.}' +
    ' other {The connection could not be opened.}}',
  'connection.failed.retry': 'Retry',
  'connection.failed.target': 'Connecting to {address} failed',
  'connection.failed.title': 'Connection failed',
  'connection.form.action.connect': 'Connect',
  'connection.form.action.delete': 'Delete',
  'connection.form.action.saveAndConnect': 'Save and connect',
  'connection.form.action.test': 'Test connection',
  'connection.form.color.custom': 'A colour of your own',
  'connection.form.color.label': 'Colour',
  'connection.form.color.none': 'No colour',
  'connection.form.color.palette': 'Theme colour {hex}',
  'connection.form.database.label': 'Database',
  'connection.form.file.anyFile': 'All files',
  'connection.form.file.browse': 'Browse…',
  'connection.form.file.filter': 'SQLite databases',
  'connection.form.file.label': 'File',
  'connection.form.group.label': 'Group',
  'connection.form.group.placeholder': 'No group',
  'connection.form.host.label': 'Host',
  'connection.form.name.label': 'Name',
  'connection.form.password.label': 'Password',
  'connection.form.password.placeholder':
    'Leave empty to keep the saved password',
  'connection.form.port.label': 'Port',
  // ICU select on the form's `Route` enum: where the server's host and port are reached from
  'connection.form.route.help':
    '{route, select,' +
    ' direct {From this machine.}' +
    ' ssh {Through the ssh command of this machine: ~/.ssh/config, known_hosts and agent apply.}' +
    ' other {}}',
  'connection.form.route.label': 'Route',
  // ICU select on the form's `Route` enum
  'connection.form.route.option':
    '{route, select, direct {Direct} ssh {SSH tunnel} other {{route}}}',
  'connection.form.section.database': 'Database',
  'connection.form.section.network': 'Network',
  'connection.form.section.server': 'Server',
  'connection.form.ssh.host.label': 'SSH host',
  'connection.form.ssh.user.label': 'SSH user',
  'connection.form.ssh.user.placeholder': 'From ~/.ssh/config',
  // ICU select on the `SslMode` enum: what the chosen mode does
  'connection.form.ssl.help':
    '{mode, select,' +
    ' disable {In the clear.}' +
    ' require {Encrypted, the server certificate taken as it comes.}' +
    ' verifyFull {Encrypted, to a certificate your system trusts and that names this host.}' +
    ' other {}}',
  'connection.form.ssl.label': 'SSL',
  // ICU select on the `SslMode` enum
  'connection.form.ssl.mode':
    '{mode, select, disable {Disabled} require {Required} verifyFull {Verified} other {{mode}}}',
  'connection.form.test.succeeded': 'Connection succeeded.',
  'connection.form.title.create': 'New connection',
  'connection.form.title.edit': 'Edit {name}',
  'connection.form.url.fill': 'Fill',
  // the fields a connection URL held, as their labels: `PostgreSQL, Host, Port, User`
  'connection.form.url.filled': 'Filled: {fields}.',
  'connection.form.url.invalid':
    'Unrecognised URL: postgres://, postgresql://, mysql:// or mariadb://',
  'connection.form.url.label': 'Connection URL',
  'connection.form.url.placeholder':
    'Fill from a URL: postgres://user:password@host:5432/database',
  'connection.form.user.label': 'User',
  'connection.list.addToGroup': 'Add to {group}',
  'connection.list.count': '{count, plural, one {# saved} other {# saved}}',
  'connection.list.filter':
    'Filter {count, plural, one {the connection} other {the # connections}}, or paste a URL…',
  'connection.list.keys': '1–9 to open · type to filter',
  'connection.list.noMatch': 'No connection matches “{query}”.',
  'connection.list.title': 'Connections',
  // ICU select on the `SshQuestionKind` enum
  'connection.pasted.complete': 'Complete the form',
  'connection.pasted.passwordMissing': 'Not in the URL',
  'connection.pasted.title': 'New connection from this URL',
  'connection.sample.description':
    'A small news site in SQLite: its articles, readers and subscriptions.',
  'connection.sample.explore': 'Explore',
  'connection.sample.failed': 'The sample database could not be copied.',
  // the connection the sample database is saved as
  'connection.sample.name': 'Le Fil (sample)',
  'connection.sample.open': 'Open the sample database',
  'connection.sample.title': 'Just to see?',
  'connection.ssh.question.answer':
    '{kind, select, hostKey {Trust} secret {Send} confirm {Allow} other {OK}}',
  // ICU select on the `SshQuestionKind` enum
  'connection.ssh.question.cancel':
    '{kind, select, hostKey {Refuse} confirm {Deny} notice {Close} other {Cancel}}',
  'connection.ssh.question.hostKeyHelp':
    'ssh does not know this server by this name. Trust it only if this fingerprint is the server’s: ssh then adds it to your known_hosts.',
  // ICU select on the `SshQuestionKind` enum
  'connection.ssh.question.title':
    '{kind, select, hostKey {{connection}: unknown SSH server} other {{connection}: ssh asks}}',
  'connection.welcome.engine':
    '{engine, select, sqlite {A file on this disk, nothing to install} other {A server, directly or through SSH}}',
  'connection.welcome.engines': 'or choose an engine',
  // a table name in the poster's query: lower case, words joined by `_`
  'connection.welcome.table': 'your_databases',
  'connection.welcome.title': 'First connection',
  'connection.welcome.url': 'Paste a URL: postgres://user@host:5432/database',
  'dateDisplay.assumed':
    'Dates with no time zone (DATETIME, timestamp) are read as the server’s time ({zone}), then converted.',
  'dateDisplay.label': 'Dates',
  // ICU select on the `DateDisplay` enum
  'dateDisplay.option':
    '{display, select, server {Server} utc {UTC} local {Local} other {Server}}',
  'dateDisplay.unresolved':
    'The server names its zone “{zone}”, which gives no rules to convert dates with, summer time included. Set its time zone to a name, such as America/New_York.',
  'error.connection.notFound': 'Connection not found',
  'errorPage.goHome': 'Go back to the home page',
  'errorPage.sorry': 'Sorry, an unexpected error has occurred.',
  'errorPage.title': 'Oops!',
  'findBar.close': 'Close',
  'findBar.count':
    '{matches, plural, =0 {No results} other {{active} of {matches}}}',
  'findBar.next': 'Next match',
  'findBar.placeholder': 'Find in page',
  'findBar.previous': 'Previous match',
  'language.switch.label': 'Language',
  'menu.app.about': 'About {name}',
  'menu.app.hide': 'Hide {name}',
  'menu.app.hideOthers': 'Hide Others',
  'menu.app.quit': 'Quit {name}',
  'menu.app.services': 'Services',
  'menu.app.unhide': 'Show All',
  'menu.edit.copy': 'Copy',
  'menu.edit.cut': 'Cut',
  'menu.edit.find': 'Find…',
  'menu.edit.paste': 'Paste',
  'menu.edit.pasteAndMatchStyle': 'Paste and Match Style',
  'menu.edit.redo': 'Redo',
  'menu.edit.selectAll': 'Select All',
  'menu.edit.speech': 'Speech',
  'menu.edit.startSpeaking': 'Start Speaking',
  'menu.edit.stopSpeaking': 'Stop Speaking',
  'menu.edit.undo': 'Undo',
  'menu.edit': 'Edit',
  'menu.file': 'File',
  'menu.help.configuration': 'Configuration',
  'menu.help.dataFolders': 'Data folders',
  'menu.help.githubRepository': 'GitHub repository',
  'menu.help.logs': 'Logs',
  'menu.help': 'Help',
  'menu.navigate.newConnection': 'New Connection',
  'menu.navigate.next': 'Next',
  'menu.navigate.nextConnection': 'Next Connection',
  'menu.navigate.openNavigationPanel': 'Open navigation panel',
  'menu.navigate.previous': 'Previous',
  'menu.navigate.previousConnection': 'Previous Connection',
  'menu.navigate.sqlPanel': 'SQL Panel',
  'menu.navigate': 'Navigate',
  'menu.settings': 'Settings…',
  'menu.title': 'Menu',
  'menu.view.devTools': 'Developer tools',
  'menu.view.forceReload': 'Force Reload',
  'menu.view.reload': 'Reload',
  'menu.view.resetZoom': 'Actual Size',
  'menu.view.toggleDevTools': 'Toggle Developer Tools',
  'menu.view.toggleFullScreen': 'Toggle Full Screen',
  'menu.view.togglePath': 'Toggle path bar',
  'menu.view.toggleQueryDevtools': 'Toggle query devtools',
  'menu.view.zoomIn': 'Zoom In',
  'menu.view.zoomOut': 'Zoom Out',
  'menu.view': 'View',
  'menu.window.close': 'Close',
  'menu.window.front': 'Bring All to Front',
  'menu.window.minimize': 'Minimize',
  'menu.window.zoom': 'Zoom',
  'menu.window': 'Window',
  'navigation_modal.search.placeholder': 'Start searching…',
  'navigation_modal.title': 'Navigate',
  'rawSql.query.statementCount':
    '{count, plural, one {# statement} other {# statements}}',
  'rawSql.query.title': 'Query',
  'rawSql.result.affectedRows': 'Affected rows:',
  'rawSql.result.compare.columnsChanged':
    'The columns changed since {time}: nothing to compare.',
  'rawSql.result.compare.count':
    '{change, select, added {+{count, number}} removed {−{count, number}} other {~{count, number}}}',
  'rawSql.result.compare.count.title':
    '{change, select,' +
    ' added {{count, plural, one {# row added} other {# rows added}}}' +
    ' removed {{count, plural, one {# row removed} other {# rows removed}}}' +
    ' other {{count, plural, one {# row changed} other {# rows changed}}}}',
  'rawSql.result.compare.hidden':
    '{count, plural, one {# unchanged row hidden} other {# unchanged rows hidden}}',
  'rawSql.result.compare.limit':
    'The query has a LIMIT: a row that leaves its window reads as removed, though it still exists.',
  'rawSql.result.compare.matching':
    '{matching, select,' +
    ' primaryKey {Rows matched by primary key · kept result: {time}, in memory for this session}' +
    ' other {No primary key in the result: rows matched by their whole content, so a changed row reads as removed and added}}',
  'rawSql.result.compare.nothingChanged': 'Nothing changed since {time}.',
  'rawSql.result.compare.rerun': 'Run again & compare',
  'rawSql.result.compare.rerun.title':
    'Run the same query again and compare with the result kept in memory',
  'rawSql.result.compare.rows':
    '{rows, select, changes {Changes} other {All rows}}',
  'rawSql.result.compare.stop': 'Stop comparing',
  'rawSql.result.compare.versus': 'vs {time}',
  'rawSql.result.compare.with': 'Compare with {time}',
  'rawSql.result.insertId': 'Insert ID:',
  'rawSql.result.meta.duration': '{ms, number} ms',
  'rawSql.result.meta.rows':
    '{count, plural, one {# row} other {# rows}} · {ms, number} ms',
  'rawSql.result.meta.selectedRows':
    '{selected, plural, one {# row} other {# rows}} / {count, plural, one {# row} other {# rows}} · {ms, number} ms',
  'rawSql.result.noStatement': 'The editor holds no query to run.',
  'rawSql.result.title': 'Result',
  'rawSql.run.description':
    '{mode, select,' +
    ' all {Every query of the editor, in order, stopping at the first error.}' +
    ' other {Only the query the caret sits in is sent.}}',
  'rawSql.run.label':
    '{mode, select,' +
    ' all {Run all queries}' +
    ' other {Run the query under the caret}}',
  'rawSql.run.more': 'Other ways to run',
  'rawSql.submit': 'Run',
  'settings.queryHistory.clear': 'Clear query history…',
  'settings.queryHistory.cleared': 'Query history cleared',
  'settings.queryHistory.confirm.description':
    'The SQL editor suggests what was already run. Every query it learnt from, on every connection, is forgotten, with no way back.',
  'settings.queryHistory.confirm.ok': 'Clear',
  'settings.queryHistory.confirm.title': 'Clear the query history?',
  'settings.title': 'Settings',
  'sqlPanel.callerButton': 'SQL',
  'table.cell.stale': 'Read before the last write: run the query again',
  'table.columns.count': '{count, plural, one {# column} other {# columns}}',
  'table.contextMenu.copy':
    '{count, plural, one {Copy value} other {Copy # values}}',
  'table.contextMenu.copyRow': 'Copy row as',
  'table.contextMenu.delete':
    '{count, plural, one {Delete row…} other {Delete # rows…}}',
  'table.contextMenu.delete.shortcut': 'Del',
  'table.contextMenu.duplicate': 'Duplicate row…',
  'table.contextMenu.edit': '{editable, select, true {Edit…} other {View…}}',
  'table.contextMenu.edit.shortcut': 'Enter / Double-click',
  'table.contextMenu.edit.doubleClick': 'Double-click',
  'table.contextMenu.filter': 'Filter',
  'table.contextMenu.filter.cellValue': 'Cell value',
  'table.contextMenu.filter.clipboard': 'Clipboard',
  'table.contextMenu.filter.freeText': '…',
  'table.contextMenu.filter.freeText.title': 'Filter on a value',
  'table.contextMenu.setNull':
    '{count, plural, one {Set to NULL} other {Set # values to NULL…}}',
  'table.copy.columnNames': 'Column names',
  'table.copy.columnNames.formats': 'TSV, CSV',
  'table.copy.format':
    '{format, select, tsv {TSV} csv {CSV} markdown {Markdown} json {JSON} sqlInsert {SQL INSERT} other {{format}}}',
  'table.copy.rowsAs': 'Copy {count, plural, one {# row} other {# rows}} as',
  'table.delete.cancel': 'Cancel',
  'table.delete.confirm': 'Delete',
  'table.delete.description':
    '{count, plural, one {The row is deleted} other {The # rows are deleted}} from the database, which cannot be undone.',
  'table.delete.title':
    '{count, plural, one {Delete this row?} other {Delete these # rows?}}',
  'table.filters.history': 'Filters used before',
  'table.filters.title': 'Filters',
  'table.goToId': 'Go to id…',
  'table.goToId.title': 'Go to id',
  'table.insert.auto': 'auto',
  'table.insert.button': 'Row',
  'table.insert.close': 'Cancel the new row',
  'table.insert.default': 'Default',
  'table.insert.emptyString': 'empty string',
  'table.insert.hint': 'Esc cancels',
  'table.insert.inserted':
    '+ {count, plural, one {# inserted row} other {# inserted rows}}',
  'table.insert.required': '{count, number} required',
  'table.insert.submit': 'Insert',
  'table.insert.title': 'New row',
  'table.insert.type.autoIncrement': 'auto-increment',
  'table.insert.type.enum':
    'enum · {count, plural, one {# value} other {# values}}',
  'table.insert.type.generated': 'generated',
  'table.insert.type.notCopied': 'not copied',
  'table.insert.type.required': 'required',
  'table.insert.type.unique': 'unique',
  'table.rowDetail.close': 'Close the row panel',
  'table.rowDetail.collapse': 'Collapse',
  'table.rowDetail.copied': '{name} copied',
  'table.rowDetail.expand':
    'Show all · {length, plural, one {# character} other {# characters}}',
  'table.rowDetail.fieldCount':
    '{shown, number} / {count, plural, one {# column} other {# columns}}',
  'table.rowDetail.filter': 'Column or value…',
  'table.rowDetail.hint': '↑ ↓ in the grid change the row · Esc closes',
  'table.rowDetail.moreSelected': 'and {count, number} more',
  'table.rowDetail.noField': 'No column matches.',
  'table.rowDetail.position': '{position, number} / {count, number}',
  'table.rowDetail.referencedBy': 'Referenced by',
  'table.rowDetail.referencedBy.rows': 'rows',
  'table.rowDetail.row': 'row {position, number}',
  'table.rowDetail.selected':
    '{count, plural, one {# selected row} other {# selected rows}}',
  'table.rowDetail.title': 'Row',
  'table.rowDetail.toggle':
    '{shown, select, true {Close the row panel} other {Show this row beside the grid}}',
  'table.rowDetail.view.fields': 'Data',
  'table.rowDetail.view.referencing': 'References',
  'table.rows.count': '{count, plural, one {# row} other {# rows}}',
  'table.rows.copied':
    '{count, plural, one {# row copied} other {# rows copied}} as {format, select, tsv {TSV} csv {CSV} markdown {Markdown} json {JSON} sqlInsert {SQL INSERT} other {{format}}}',
  'table.rows.selected':
    '{selected, plural, one {# row} other {# rows}} / {count, plural, one {# row} other {# rows}}',
  'table.rows.loadMore': 'Load more…',
  'table.setNull.cancel': 'Cancel',
  'table.setNull.confirm': 'Set to NULL',
  'table.setNull.description':
    '{count, plural, one {The value is set to NULL in the database.} other {The # values are set to NULL in the database.}}',
  'table.setNull.title':
    '{count, plural, one {Set this value to NULL?} other {Set these # values to NULL?}}',
  'table.sort.hint': 'Click to sort, Shift+click to add to the sort',
  'table.structure.extendedType': 'Extended type',
  'table.structure.displayAfter': 'Displays after',
  'table.structure.displayAfter.none': 'Database order',
  'table.structure.displayAfter.overriddenByPrimaryKey':
    'The primary key columns are shown first: this column does not come right after the one chosen',
  'table.tab.data': 'Data',
  'table.tab.structure': 'Structure',
  'table.values.copied':
    '{count, plural, one {# value copied} other {# values copied}}',
  'table.view.label': 'Table view',
  'tableList.count': '{count, plural, one {# table} other {# tables}}',
  'tableList.navigate': 'Go to table…',
  'tableList.view': 'View',
  'tableTabs.close': 'Close tab',
  'theme.group.dark': 'Dark',
  'theme.group.light': 'Light',
  'theme.switch.label': 'Theme',
  'titleBar.devMode': '(dev mode)',
  'update.available':
    '{source, select,' +
    ' appimage {Version {version} is available — download the new AppImage from GitHub.}' +
    ' linuxPackage {Version {version} is available — download the new package from GitHub.}' +
    ' selfUpdating {Version {version} is available. The automatic update did not apply it: download it from GitHub.}' +
    ' other {Version {version} is available on GitHub.}}',
  'update.restart':
    'An update is downloaded — click to restart and install it.',
};
