import type { SelectRowRequest } from './selectRow';

/** The rows of one table whose columns hold the given values: those a foreign key points at one row with. */
export type CountRowsRequest = SelectRowRequest;

/** Past this, the server cuts a count: one that reads a whole table would hold the editor's statements behind it. */
export const COUNT_TIMEOUT_MS = 1000;
