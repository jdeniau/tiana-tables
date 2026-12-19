import { Translation } from './type';

const fr: Translation = {
  cancel: 'Annuler',
  edit: 'Modifier',
  save: 'Enregistrer',
  filter: 'Filtrer',
  // ICU select on the `ValidationError` enum
  'cell.detail.error':
    "{error, select, invalidJson {Ce n'est pas du JSON valide.} other {Cette valeur ne peut pas être enregistrée.}}",
  'cell.detail.linkedRow.label': 'Ligne liée',
  'cell.detail.linkedRow.noRow': "Aucune ligne dans {table} n'a {key}",
  'cell.detail.linkedRow.searching': 'recherche…',
  'cell.detail.linkedRow.showMore':
    "{count, plural, one {Afficher l'autre colonne} other {Afficher les # autres colonnes}}",
  'cell.detail.nullPlaceholder': '(NULL)',
  // ICU select on the `NotEditableReason` enum
  'cell.detail.readOnly':
    '{reason, select,' +
    ' binary {Lecture seule : une colonne binaire ne peut pas être modifiée comme du texte.}' +
    ' generated {Lecture seule : cette colonne est calculée par le serveur.}' +
    ' indirectRead {Lecture seule : la requête ne lit pas cette colonne directement dans sa table (vue, sous-requête, UNION ou WITH).}' +
    ' keyNotInResult {Lecture seule : sélectionnez toute la clé primaire de la table de cette colonne pour la modifier.}' +
    " keysUnread {Lecture seule : la clé primaire de la table de cette colonne n'a pas pu être lue.}" +
    " noPrimaryKey {Lecture seule : aucune clé primaire n'identifie cette ligne.}" +
    " removed {Lecture seule : cette ligne n'est plus dans le résultat, montrée pour comparer avec celui gardé.}" +
    ' stale {Lecture seule : lue avant la dernière écriture dans sa ligne. Relancez la requête pour la modifier.}' +
    ' tableReadTwice {Lecture seule : la requête lit deux fois la table de cette colonne, sa ligne est ambiguë.}' +
    " unknownColumn {Lecture seule : cette colonne n'appartient à aucune table de cette base.}" +
    ' other {Lecture seule.}}',
  'cell.detail.serverTime':
    '{zone, select,' +
    ' none {Heure du serveur : la valeur est lue et écrite telle que le serveur la stocke, quel que soit le fuseau d’affichage de la grille.}' +
    ' other {Heure du serveur ({zone}) : la valeur est lue et écrite telle que le serveur la stocke, quel que soit le fuseau d’affichage de la grille.}}',
  'cell.detail.setNull': 'Mettre à NULL',
  'cell.foreignKey.open': 'Ouvrir la ligne référencée',
  'cell.foreignKey.referencing': 'Les lignes qui pointent ici',
  'cell.foreignKey.referencingList': 'Pointent vers {table} {key}',
  'cell.write.cancel': 'Annuler ma modification',
  'cell.write.changed.description':
    "Cette cellule a été modifiée par quelqu'un d'autre depuis le chargement de la ligne. Écrasez-la avec votre valeur, ou annulez votre modification.",
  'cell.write.changed.title': 'La valeur a changé dans la base de données',
  'cell.write.close': 'Fermer',
  'cell.write.deleted.description':
    "La ligne a été supprimée depuis son chargement : rien n'a été écrit.",
  'cell.write.deleted.title': "La ligne n'existe plus",
  'cell.write.failed.title': "La valeur n'a pas pu être écrite",
  'cell.write.overwrite': 'Écraser',
  'cell.write.serverValue': 'Dans la base de données',
  'cell.write.yourValue': 'Votre valeur',
  'config.encryption.insecureBackend.detail':
    'Backend de stockage : {backend}. Installez un trousseau (gnome-keyring, KWallet) et redémarrez l’application pour chiffrer vos mots de passe.',
  'config.encryption.insecureBackend.message':
    'Aucun trousseau système n’a été trouvé : vos mots de passe de connexion sont seulement obfusqués, pas chiffrés.',
  'config.encryption.insecureBackend.title': 'Mots de passe non chiffrés',
  'config.encryption.unavailable.message':
    'Votre système a refusé de chiffrer les mots de passe de connexion, la configuration n’a donc pas été enregistrée. Déverrouillez votre trousseau puis redémarrez Tiana Tables.',
  'config.encryption.unavailable.title': 'Configuration non enregistrée',
  'config.unreadable.blank': 'Repartir d’une configuration vierge',
  'config.unreadable.detail':
    'Restaurer ou repartir d’une configuration vierge garde le fichier illisible sous {backupPath}.',
  'config.unreadable.empty': 'Le fichier est vide.',
  'config.unreadable.message':
    'Votre fichier de configuration est illisible : {path}',
  'config.unreadable.notAnObject':
    'Le fichier ne contient pas de configuration.',
  'config.unreadable.quit': 'Quitter pour corriger le fichier',
  'config.unreadable.restore':
    'Restaurer la version du {date, date, medium} à {date, time, short}',
  'config.unreadable.title': 'Configuration illisible',
  'config.writeFailed.message':
    'Vos changements restent dans l’app, et chaque nouveau changement réessaie de les enregistrer : ils sont perdus si vous quittez avant qu’un enregistrement réussisse. Raison : {reason}',
  'config.writeFailed.title': 'Configuration non enregistrée',
  'chart.axis.x': 'Axe X',
  'chart.axis.y': 'Séries',
  'chart.export.copied': 'Copié',
  'chart.export.copy': 'Copier en image',
  'chart.export.download': 'Enregistrer en PNG',
  'chart.kind.bar': 'Barres',
  'chart.kind.line': 'Courbe',
  'chart.tab.chart': 'Graphe',
  'chart.tab.data': 'Données',
  'chart.truncated':
    'Seules les {count, number} premières lignes sont tracées.',
  // ICU select on the `ChartUnavailableReason` enum
  'chart.unavailable':
    '{reason, select,' +
    " notTabular {Ce résultat n'a pas de lignes à tracer.}" +
    ' hasLimit {La requête a un LIMIT : le résultat est partiel, et un graphe en serait trompeur. Retirez le LIMIT pour le tracer.}' +
    " noRow {La requête n'a retourné aucune ligne.}" +
    " noNumericColumn {Il faut une colonne numérique à tracer en face d'une autre colonne.}" +
    ' other {Ce résultat ne peut pas être tracé.}}',
  'connect.new': 'Nouvelle connexion',
  'connection.card.neverOpened': 'Jamais ouverte',
  'connection.card.open': 'Ouvrir',
  'connection.card.resume': 'Reprendre dans',
  'connection.card.sql': 'Éditeur SQL',
  'connection.close': 'Fermer la connexion',
  'connection.connecting': 'Connexion…',
  'connection.delete.confirm': 'Supprimer',
  'connection.delete.description':
    'La connexion disparaît de la liste avec son mot de passe enregistré, sans retour possible.',
  'connection.delete.title': 'Supprimer {name} ?',
  // ICU select on `DatabaseEngine`: product names, the same in every language
  'connection.engine.name':
    '{engine, select, mysql {MySQL / MariaDB} postgresql {PostgreSQL} sqlite {SQLite} other {{engine}}}',
  'connection.failed.back': 'Retour aux connexions',
  // ICU select on the `ConnectionFailure` enum
  'connection.failed.reason':
    '{reason, select,' +
    " timeout {Le serveur n'a pas répondu en {seconds} secondes.}" +
    " refused {Le serveur a refusé la connexion. Vérifiez qu'il tourne, et que le port est le bon.}" +
    " unknownHost {Ce nom d'hôte n'a pas pu être résolu.}" +
    ' accessDenied {Le serveur a rejeté ces identifiants.}' +
    ' unknownDatabase {Le serveur n’a pas de base de données de ce nom.}' +
    ' tooManyConnections {Le serveur n’accepte plus de connexion pour l’instant, de cet utilisateur ou de personne.}' +
    ' encryptionRequired {Le serveur n’accepte que les connexions chiffrées. Passez SSL à Requis dans le formulaire de connexion.}' +
    ' encryptionUnsupported {Le serveur n’accepte pas les connexions chiffrées. Passez SSL à Désactivé dans le formulaire de connexion.}' +
    ' certificateRejected {Le certificat du serveur n’a pas pu être vérifié. Passez SSL à Requis pour chiffrer sans le vérifier.}' +
    ' reset {Le serveur a fermé la connexion pendant son ouverture. C’est ce que fait un serveur qui n’accepte que les connexions chiffrées : essayez de passer SSL à Requis dans le formulaire de connexion.}' +
    ' keyringLocked {Votre trousseau est verrouillé, le mot de passe enregistré n’a donc pas pu être lu. Déverrouillez-le, puis réessayez.}' +
    ' passwordUnreadable {Le mot de passe enregistré a été chiffré avec une clé que cette machine n’a plus. Saisissez-le à nouveau dans le formulaire de connexion.}' +
    ' sshMissing {Aucune commande ssh n’a été trouvée sur cette machine : le tunnel SSH utilise le client OpenSSH du système. Installez-le, puis réessayez.}' +
    ' sshAuthFailed {Le serveur SSH a refusé de vous connecter. Vérifiez que ssh s’y connecte depuis un terminal, avec le même utilisateur.}' +
    ' sshHostKeyChanged {Le serveur SSH ne présente pas la clé d’hôte que votre known_hosts a pour lui : il a peut-être été réinstallé, ou quelqu’un s’est peut-être placé entre vous deux. S’il a été réinstallé, supprimez son ancienne clé avec ssh-keygen -R, puis réessayez.}' +
    ' sshHostKeyRejected {La clé d’hôte du serveur SSH n’a pas été acceptée.}' +
    ' sshForwardFailed {Le serveur SSH n’a pas pu joindre la base de données. L’hôte et le port sont ceux que voit le serveur SSH.}' +
    ' cannotOpenFile {Ce fichier n’a pas pu être ouvert : il n’existe pas, c’est un dossier, ou votre compte n’a pas le droit de l’ouvrir.}' +
    ' notADatabase {Ce fichier n’est pas une base de données SQLite.}' +
    " other {La connexion n'a pas pu être ouverte.}}",
  'connection.failed.retry': 'Réessayer',
  'connection.failed.target': 'La connexion à {address} a échoué',
  'connection.failed.title': 'Connexion impossible',
  'connection.form.action.connect': 'Connecter',
  'connection.form.action.delete': 'Supprimer',
  'connection.form.action.saveAndConnect': 'Enregistrer et connecter',
  'connection.form.action.test': 'Tester la connexion',
  'connection.form.color.custom': 'Une couleur à vous',
  'connection.form.color.label': 'Couleur',
  'connection.form.color.none': 'Aucune couleur',
  'connection.form.color.palette': 'Couleur {hex} du thème',
  'connection.form.database.label': 'Base de données',
  'connection.form.file.anyFile': 'Tous les fichiers',
  'connection.form.file.browse': 'Parcourir…',
  'connection.form.file.filter': 'Bases de données SQLite',
  'connection.form.file.label': 'Fichier',
  'connection.form.group.label': 'Groupe',
  'connection.form.group.placeholder': 'Aucun groupe',
  'connection.form.host.label': 'Hôte',
  'connection.form.name.label': 'Nom',
  'connection.form.password.label': 'Mot de passe',
  'connection.form.password.placeholder':
    'Laissez vide pour conserver le mot de passe enregistré',
  'connection.form.port.label': 'Port',
  // ICU select on the form's `Route` enum: where the server's host and port are reached from
  'connection.form.route.help':
    '{route, select,' +
    ' direct {Depuis cette machine.}' +
    ' ssh {Par la commande ssh de cette machine : ~/.ssh/config, known_hosts et agent s’appliquent.}' +
    ' other {}}',
  'connection.form.route.label': 'Accès',
  // ICU select on the form's `Route` enum
  'connection.form.route.option':
    '{route, select, direct {Direct} ssh {Tunnel SSH} other {{route}}}',
  'connection.form.section.database': 'Base de données',
  'connection.form.section.network': 'Réseau',
  'connection.form.section.server': 'Serveur',
  'connection.form.ssh.host.label': 'Hôte SSH',
  'connection.form.ssh.user.label': 'Utilisateur SSH',
  'connection.form.ssh.user.placeholder': 'Selon ~/.ssh/config',
  'connection.form.ssl.help':
    '{mode, select,' +
    ' disable {En clair.}' +
    ' require {Chiffrée, le certificat du serveur pris tel quel.}' +
    ' verifyFull {Chiffrée, vers un certificat reconnu par votre système et au nom de cet hôte.}' +
    ' other {}}',
  'connection.form.ssl.label': 'SSL',
  'connection.form.ssl.mode':
    '{mode, select, disable {Désactivé} require {Requis} verifyFull {Vérifié} other {{mode}}}',
  'connection.form.test.succeeded': 'Connexion réussie.',
  'connection.form.title.create': 'Nouvelle connexion',
  'connection.form.title.edit': 'Modifier {name}',
  'connection.form.url.fill': 'Remplir',
  'connection.form.url.filled': 'Rempli : {fields}.',
  'connection.form.url.invalid':
    'URL non reconnue : postgres://, postgresql://, mysql:// ou mariadb://',
  'connection.form.url.label': 'URL de connexion',
  'connection.form.url.placeholder':
    'Remplir depuis une URL : postgres://utilisateur:mot de passe@hôte:5432/base',
  'connection.form.user.label': 'Utilisateur',
  'connection.list.addToGroup': 'Ajouter à {group}',
  'connection.list.count':
    '{count, plural, one {# enregistrée} other {# enregistrées}}',
  'connection.list.filter':
    'Filtrer {count, plural, one {la connexion} other {les # connexions}}, ou coller une URL…',
  'connection.list.keys': '1–9 pour ouvrir · tapez pour filtrer',
  'connection.list.noMatch': 'Aucune connexion ne correspond à « {query} ».',
  'connection.list.title': 'Connexions',
  'connection.pasted.complete': 'Compléter le formulaire',
  'connection.pasted.passwordMissing': "Absent de l'URL",
  'connection.pasted.title': 'Nouvelle connexion depuis cette URL',
  'connection.sample.description':
    "Un petit site d'actualité en SQLite : ses articles, ses lecteurs et ses abonnements.",
  'connection.sample.explore': 'Explorer',
  'connection.sample.failed': "La base d'exemple n'a pas pu être copiée.",
  'connection.sample.name': 'Le Fil (exemple)',
  'connection.sample.open': "Ouvrir la base d'exemple",
  'connection.sample.title': 'Juste pour voir ?',
  'connection.ssh.question.answer':
    '{kind, select, hostKey {Faire confiance} secret {Envoyer} confirm {Autoriser} other {OK}}',
  'connection.ssh.question.cancel':
    '{kind, select, hostKey {Refuser} confirm {Refuser} notice {Fermer} other {Annuler}}',
  'connection.ssh.question.hostKeyHelp':
    'ssh ne connaît pas ce serveur sous ce nom. Ne lui faites confiance que si cette empreinte est bien la sienne : ssh l’ajoute alors à votre known_hosts.',
  'connection.ssh.question.title':
    '{kind, select, hostKey {{connection} : serveur SSH inconnu} other {{connection} : ssh demande}}',
  'connection.welcome.engine':
    '{engine, select, sqlite {Un fichier sur ce disque, rien à installer} other {Un serveur, en direct ou par SSH}}',
  'connection.welcome.engines': 'ou choisissez un moteur',
  'connection.welcome.table': 'vos_bases',
  'connection.welcome.title': 'Première connexion',
  'connection.welcome.url':
    'Coller une URL : postgres://utilisateur@hôte:5432/base',
  'dateDisplay.assumed':
    'Les dates sans fuseau (DATETIME, timestamp) sont lues comme l’heure du serveur ({zone}), puis converties.',
  'dateDisplay.label': 'Dates',
  'dateDisplay.option':
    '{display, select, server {Serveur} utc {UTC} local {Local} other {Serveur}}',
  'dateDisplay.unresolved':
    'Le serveur nomme son fuseau « {zone} », qui ne donne aucune règle pour convertir les dates, heure d’été comprise. Réglez son fuseau sur un nom, par exemple America/New_York.',
  'error.connection.notFound': 'Connexion introuvable',
  'errorPage.goHome': "Retourner à la page d'accueil",
  'errorPage.sorry': "Désolé, une erreur inattendue s'est produite.",
  'errorPage.title': 'Oups !',
  'findBar.close': 'Fermer',
  'findBar.count':
    '{matches, plural, =0 {Aucun résultat} other {{active} sur {matches}}}',
  'findBar.next': 'Résultat suivant',
  'findBar.placeholder': 'Rechercher dans la page',
  'findBar.previous': 'Résultat précédent',
  'language.switch.label': 'Langue',
  'menu.app.about': 'À propos de {name}',
  'menu.app.hide': 'Masquer {name}',
  'menu.app.hideOthers': 'Masquer les autres',
  'menu.app.quit': 'Quitter {name}',
  'menu.app.services': 'Services',
  'menu.app.unhide': 'Tout afficher',
  'menu.edit.copy': 'Copier',
  'menu.edit.cut': 'Couper',
  'menu.edit.find': 'Rechercher…',
  'menu.edit.paste': 'Coller',
  'menu.edit.pasteAndMatchStyle': 'Coller et adapter le style',
  'menu.edit.redo': 'Rétablir',
  'menu.edit.selectAll': 'Tout sélectionner',
  'menu.edit.speech': 'Parole',
  'menu.edit.startSpeaking': 'Commencer la lecture',
  'menu.edit.stopSpeaking': 'Arrêter la lecture',
  'menu.edit.undo': 'Annuler',
  'menu.edit': 'Édition',
  'menu.file': 'Fichier',
  'menu.help.configuration': 'Configuration',
  'menu.help.dataFolders': 'Dossiers de données',
  'menu.help.githubRepository': 'Dépôt GitHub',
  'menu.help.logs': 'Journaux',
  'menu.help': 'Aide',
  'menu.navigate.newConnection': 'Nouvelle connexion',
  'menu.navigate.next': 'Suivant',
  'menu.navigate.nextConnection': 'Connexion suivante',
  'menu.navigate.openNavigationPanel': 'Ouvrir le panneau de navigation',
  'menu.navigate.previous': 'Précédent',
  'menu.navigate.previousConnection': 'Connexion précédente',
  'menu.navigate.sqlPanel': 'Panneau SQL',
  'menu.navigate': 'Naviguer',
  'menu.settings': 'Réglages…',
  'menu.title': 'Menu',
  'menu.view.devTools': 'Outils de développement',
  'menu.view.forceReload': 'Forcer le rechargement',
  'menu.view.reload': 'Recharger',
  'menu.view.resetZoom': 'Taille réelle',
  'menu.view.toggleDevTools': 'Afficher les outils de développement',
  'menu.view.toggleFullScreen': 'Plein écran',
  'menu.view.togglePath': "Afficher la barre d'adresse",
  'menu.view.toggleQueryDevtools': 'Afficher les devtools de TanStack Query',
  'menu.view.zoomIn': 'Zoom avant',
  'menu.view.zoomOut': 'Zoom arrière',
  'menu.view': 'Affichage',
  'menu.window.close': 'Fermer',
  'menu.window.front': 'Tout ramener au premier plan',
  'menu.window.minimize': 'Réduire',
  'menu.window.zoom': 'Zoom',
  'menu.window': 'Fenêtre',
  'navigation_modal.search.placeholder': 'Commencer à chercher…',
  'navigation_modal.title': 'Naviguer',
  'rawSql.query.statementCount':
    '{count, plural, one {# requête} other {# requêtes}}',
  'rawSql.query.title': 'Requête',
  'rawSql.result.affectedRows': 'Lignes affectées :',
  'rawSql.result.compare.columnsChanged':
    'Les colonnes ont changé depuis {time} : rien à comparer.',
  'rawSql.result.compare.count':
    '{change, select, added {+{count, number}} removed {−{count, number}} other {~{count, number}}}',
  'rawSql.result.compare.count.title':
    '{change, select,' +
    ' added {{count, plural, one {# ligne ajoutée} other {# lignes ajoutées}}}' +
    ' removed {{count, plural, one {# ligne supprimée} other {# lignes supprimées}}}' +
    ' other {{count, plural, one {# ligne modifiée} other {# lignes modifiées}}}}',
  'rawSql.result.compare.hidden':
    '{count, plural, one {# ligne inchangée masquée} other {# lignes inchangées masquées}}',
  'rawSql.result.compare.limit':
    'La requête a un LIMIT : une ligne qui sort de sa fenêtre paraît supprimée, alors qu’elle existe encore.',
  'rawSql.result.compare.matching':
    '{matching, select,' +
    ' primaryKey {Lignes rapprochées par clé primaire · résultat gardé : {time}, en mémoire pour cette session}' +
    ' other {Pas de clé primaire dans le résultat : lignes rapprochées sur tout leur contenu, une ligne modifiée paraît donc supprimée puis ajoutée}}',
  'rawSql.result.compare.nothingChanged': 'Rien n’a changé depuis {time}.',
  'rawSql.result.compare.rerun': 'Relancer et comparer',
  'rawSql.result.compare.rerun.title':
    'Relance la même requête et compare avec le résultat gardé en mémoire',
  'rawSql.result.compare.rows':
    '{rows, select, changes {Changements} other {Toutes les lignes}}',
  'rawSql.result.compare.stop': 'Arrêter la comparaison',
  'rawSql.result.compare.versus': 'vs {time}',
  'rawSql.result.compare.with': 'Comparer avec {time}',
  'rawSql.result.insertId': 'ID inséré :',
  'rawSql.result.meta.duration': '{ms, number} ms',
  'rawSql.result.meta.rows':
    '{count, plural, one {# ligne} other {# lignes}} · {ms, number} ms',
  'rawSql.result.meta.selectedRows':
    '{selected, plural, one {# ligne} other {# lignes}} / {count, plural, one {# ligne} other {# lignes}} · {ms, number} ms',
  'rawSql.result.noStatement':
    "L'éditeur ne contient aucune requête à exécuter.",
  'rawSql.result.title': 'Résultat',
  'rawSql.run.description':
    '{mode, select,' +
    " all {Toutes les requêtes de l'éditeur, dans l'ordre, en s'arrêtant à la première erreur.}" +
    ' other {Seule la requête où se trouve le curseur est envoyée.}}',
  'rawSql.run.label':
    '{mode, select,' +
    ' all {Exécuter toutes les requêtes}' +
    ' other {Exécuter la requête sous le curseur}}',
  'rawSql.run.more': "Autres façons d'exécuter",
  'rawSql.submit': 'Exécuter',
  'settings.queryHistory.clear': 'Effacer l’historique des requêtes…',
  'settings.queryHistory.cleared': 'Historique des requêtes effacé',
  'settings.queryHistory.confirm.description':
    'L’éditeur SQL suggère ce qui a déjà été exécuté. Toutes les requêtes dont il a appris, sur toutes les connexions, sont oubliées, sans retour possible.',
  'settings.queryHistory.confirm.ok': 'Effacer',
  'settings.queryHistory.confirm.title': 'Effacer l’historique des requêtes ?',
  'settings.title': 'Réglages',
  'sqlPanel.callerButton': 'SQL',
  'table.cell.stale': 'Lue avant la dernière écriture : relancez la requête',
  'table.columns.count': '{count, plural, one {# colonne} other {# colonnes}}',
  'table.contextMenu.copy':
    '{count, plural, one {Copier la valeur} other {Copier les # valeurs}}',
  'table.contextMenu.copyRow': 'Copier la ligne en',
  'table.contextMenu.delete':
    '{count, plural, one {Supprimer la ligne…} other {Supprimer # lignes…}}',
  'table.contextMenu.delete.shortcut': 'Suppr',
  'table.contextMenu.duplicate': 'Dupliquer la ligne…',
  'table.contextMenu.edit':
    '{editable, select, true {Modifier…} other {Afficher…}}',
  'table.contextMenu.edit.shortcut': 'Entrée / Double-clic',
  'table.contextMenu.edit.doubleClick': 'Double-clic',
  'table.contextMenu.filter': 'Filtre',
  'table.contextMenu.filter.cellValue': 'Valeur de la cellule',
  'table.contextMenu.filter.clipboard': 'Presse-papier',
  'table.contextMenu.filter.freeText': '…',
  'table.contextMenu.filter.freeText.title': 'Filtrer sur une valeur',
  'table.contextMenu.setNull':
    '{count, plural, one {Mettre à NULL} other {Mettre # valeurs à NULL…}}',
  'table.copy.columnNames': 'Noms de colonnes',
  'table.copy.columnNames.formats': 'TSV, CSV',
  'table.copy.format':
    '{format, select, tsv {TSV} csv {CSV} markdown {Markdown} json {JSON} sqlInsert {INSERT SQL} other {{format}}}',
  'table.copy.rowsAs':
    'Copier {count, plural, one {# ligne} other {# lignes}} en',
  'table.delete.cancel': 'Annuler',
  'table.delete.confirm': 'Supprimer',
  'table.delete.description':
    '{count, plural, one {La ligne est supprimée} other {Les # lignes sont supprimées}} de la base de données, sans retour possible.',
  'table.delete.title':
    '{count, plural, one {Supprimer cette ligne ?} other {Supprimer ces # lignes ?}}',
  'table.filters.history': 'Filtres déjà utilisés',
  'table.filters.title': 'Filtres',
  'table.goToId': "Aller à l'id…",
  'table.goToId.title': "Aller à l'id",
  'table.insert.auto': 'auto',
  'table.insert.button': 'Ligne',
  'table.insert.close': 'Annuler la nouvelle ligne',
  'table.insert.default': 'Par défaut',
  'table.insert.emptyString': 'chaîne vide',
  'table.insert.hint': 'Échap annule',
  'table.insert.inserted':
    '+ {count, plural, one {# ligne insérée} other {# lignes insérées}}',
  'table.insert.required': '{count, number} requis',
  'table.insert.submit': 'Insérer',
  'table.insert.title': 'Nouvelle ligne',
  'table.insert.type.autoIncrement': 'auto-incrément',
  'table.insert.type.enum':
    'enum · {count, plural, one {# valeur} other {# valeurs}}',
  'table.insert.type.generated': 'généré',
  'table.insert.type.notCopied': 'non copié',
  'table.insert.type.required': 'requis',
  'table.insert.type.unique': 'unique',
  'table.rowDetail.close': 'Fermer le panneau de la ligne',
  'table.rowDetail.collapse': 'Replier',
  'table.rowDetail.copied': '{name} copié',
  'table.rowDetail.expand':
    'Tout afficher · {length, plural, one {# caractère} other {# caractères}}',
  'table.rowDetail.fieldCount':
    '{shown, number} / {count, plural, one {# colonne} other {# colonnes}}',
  'table.rowDetail.filter': 'Colonne ou valeur…',
  'table.rowDetail.hint': '↑ ↓ dans la grille changent de ligne · Échap ferme',
  'table.rowDetail.moreSelected': 'et {count, number} de plus',
  'table.rowDetail.noField': 'Aucune colonne ne correspond.',
  'table.rowDetail.position': '{position, number} / {count, number}',
  'table.rowDetail.referencedBy': 'Référencée par',
  'table.rowDetail.referencedBy.rows': 'lignes',
  'table.rowDetail.row': 'ligne {position, number}',
  'table.rowDetail.selected':
    '{count, plural, one {# ligne sélectionnée} other {# lignes sélectionnées}}',
  'table.rowDetail.title': 'Ligne',
  'table.rowDetail.toggle':
    '{shown, select, true {Fermer le panneau de la ligne} other {Voir cette ligne à côté de la grille}}',
  'table.rowDetail.view.fields': 'Données',
  'table.rowDetail.view.referencing': 'Références',
  'table.rows.count': '{count, plural, one {# ligne} other {# lignes}}',
  'table.rows.copied':
    '{count, plural, one {# ligne copiée} other {# lignes copiées}} en {format, select, tsv {TSV} csv {CSV} markdown {Markdown} json {JSON} sqlInsert {INSERT SQL} other {{format}}}',
  'table.rows.selected':
    '{selected, plural, one {# ligne} other {# lignes}} / {count, plural, one {# ligne} other {# lignes}}',
  'table.rows.loadMore': 'Charger plus…',
  'table.setNull.cancel': 'Annuler',
  'table.setNull.confirm': 'Mettre à NULL',
  'table.setNull.description':
    '{count, plural, one {La valeur est mise à NULL} other {Les # valeurs sont mises à NULL}} dans la base de données.',
  'table.setNull.title':
    '{count, plural, one {Mettre cette valeur à NULL ?} other {Mettre ces # valeurs à NULL ?}}',
  'table.sort.hint': 'Clic pour trier, Maj+clic pour ajouter au tri',
  'table.structure.extendedType': 'Type étendu',
  'table.structure.displayAfter': "S'affiche après",
  'table.structure.displayAfter.none': 'Ordre de la base',
  'table.structure.displayAfter.overriddenByPrimaryKey':
    "Les colonnes de la clé primaire s'affichent en premier : cette colonne ne suit pas directement celle choisie",
  'table.tab.data': 'Données',
  'table.tab.structure': 'Structure',
  'table.values.copied':
    '{count, plural, one {# valeur copiée} other {# valeurs copiées}}',
  'table.view.label': 'Vue de la table',
  'tableList.count': '{count, plural, one {# table} other {# tables}}',
  'tableList.navigate': 'Aller à une table…',
  'tableList.view': 'Vue',
  'tableTabs.close': "Fermer l'onglet",
  'theme.group.dark': 'Sombres',
  'theme.group.light': 'Clairs',
  'theme.switch.label': 'Thème',
  'titleBar.devMode': '(mode dev)',
  'update.available':
    '{source, select,' +
    ' appimage {La version {version} est disponible — télécharge le nouvel AppImage depuis GitHub.}' +
    ' linuxPackage {La version {version} est disponible — télécharge le nouveau paquet depuis GitHub.}' +
    " selfUpdating {La version {version} est disponible. La mise à jour automatique ne l'a pas appliquée : télécharge-la depuis GitHub.}" +
    ' other {La version {version} est disponible sur GitHub.}}',
  'update.restart':
    "Une mise à jour est téléchargée — clique pour redémarrer et l'installer.",
};

export default fr;
