import type {
  DisplayAfterByColumn,
  DisplayAfterChanges,
} from '../configuration/columnOrder';
import type { DateDisplay } from '../configuration/dateDisplay';
import { PANEL } from '../configuration/panels';
import type { Configuration, TableSorting } from '../configuration/type';
import type { ConnectionObjectWithoutSlug } from '../sql/types';
import { bindChannel } from './bindChannel';
import { CONFIGURATION_CHANNEL } from './configurationChannel';

interface Config {
  getConfiguration(): Promise<Configuration>;

  addConnectionToConfig(
    connection: ConnectionObjectWithoutSlug
  ): Promise<Configuration>;

  changeTheme(theme: string): void;

  changeLanguage(language: string): Promise<Configuration>;

  setActiveDatabase(connectionSlug: string, value: string): Promise<void>;

  /** `null` clears it: the last tab of the database was closed */
  setActiveTable(
    connectionSlug: string,
    database: string,
    tableName: string | null
  ): Promise<void>;

  /** stores the kind of page the database reopens on, a `DatabasePage` */
  setActivePathKey(
    connectionSlug: string,
    database: string,
    activePathKey: string
  ): Promise<void>;

  /** stores the tables kept open as tabs, in their order */
  setOpenTables(
    connectionSlug: string,
    database: string,
    openTables: Array<string>
  ): Promise<void>;

  /** stores the filter a table is now showing, and answers its new history */
  setTableFilter(
    connectionSlug: string,
    database: string,
    tableName: string,
    filter: string
  ): Promise<Array<string>>;

  /** stores the columns a table is now sorted on */
  setTableSorting(
    connectionSlug: string,
    database: string,
    tableName: string,
    sorting: TableSorting
  ): Promise<void>;

  /** a column dragged moves up to two neighbours with it; answers the anchors of the table once written */
  setColumnsDisplayAfter(
    connectionSlug: string,
    database: string,
    tableName: string,
    changes: DisplayAfterChanges
  ): Promise<DisplayAfterByColumn>;

  /** stores the width a column was dragged to, on a table page only */
  setColumnWidth(
    connectionSlug: string,
    database: string,
    tableName: string,
    columnName: string,
    width: number
  ): Promise<void>;

  setPanelSize(panel: PANEL, size: string): Promise<Configuration>;

  setDateDisplay(dateDisplay: DateDisplay): Promise<Configuration>;

  editConnection(
    connectionSlug: string,
    connection: ConnectionObjectWithoutSlug
  ): Promise<Configuration>;

  deleteConnection(connectionSlug: string): Promise<Configuration>;

  /** the database file the user picks in the system's dialog, `null` when they cancel */
  pickDatabaseFile(defaultPath?: string): Promise<string | null>;
}

export const config: Config = {
  getConfiguration: bindChannel(CONFIGURATION_CHANNEL.GET),
  addConnectionToConfig: bindChannel(CONFIGURATION_CHANNEL.ADD_CONNECTION),
  changeTheme: bindChannel(CONFIGURATION_CHANNEL.CHANGE_THEME),
  changeLanguage: bindChannel(CONFIGURATION_CHANNEL.CHANGE_LANGUAGE),
  setActiveDatabase: bindChannel(CONFIGURATION_CHANNEL.SET_ACTIVE_DATABASE),
  setActiveTable: bindChannel(CONFIGURATION_CHANNEL.SET_ACTIVE_TABLE),
  setActivePathKey: bindChannel(CONFIGURATION_CHANNEL.SET_ACTIVE_PATH_KEY),
  setOpenTables: bindChannel(CONFIGURATION_CHANNEL.SET_OPEN_TABLES),
  setTableFilter: bindChannel(CONFIGURATION_CHANNEL.SET_TABLE_FILTER),
  setTableSorting: bindChannel(CONFIGURATION_CHANNEL.SET_TABLE_SORTING),
  setColumnsDisplayAfter: bindChannel(
    CONFIGURATION_CHANNEL.SET_COLUMNS_DISPLAY_AFTER
  ),
  setColumnWidth: bindChannel(CONFIGURATION_CHANNEL.SET_COLUMN_WIDTH),
  setPanelSize: bindChannel(CONFIGURATION_CHANNEL.SET_PANEL_SIZE),
  setDateDisplay: bindChannel(CONFIGURATION_CHANNEL.SET_DATE_DISPLAY),
  editConnection: bindChannel(CONFIGURATION_CHANNEL.EDIT_CONNECTION),
  deleteConnection: bindChannel(CONFIGURATION_CHANNEL.DELETE_CONNECTION),
  pickDatabaseFile: bindChannel(CONFIGURATION_CHANNEL.PICK_DATABASE_FILE),
};
