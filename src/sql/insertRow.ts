import { z } from 'zod';
import type { SelectedRow } from './selectRow';

/** The value one column is given, as typed: a text, or `NULL`. */
export interface InsertedValue {
  column: string;
  value: string | null;
}

/** One row to insert into a table: the columns left out get what the server gives them. */
export interface InsertRowRequest {
  database: string;
  table: string;
  values: Array<InsertedValue>;
  /** the primary key columns, which the inserted row is read back by where the INSERT answers no row */
  primaryKey: Array<string>;
}

/** The row as the server stored it, `row` being `null` when nothing identifies it to read it back. */
export type InsertedRow = SelectedRow;

export const insertRowRequestSchema: z.ZodType<InsertRowRequest> = z.object({
  database: z.string().min(1),
  table: z.string().min(1),
  values: z.array(
    z.object({ column: z.string().min(1), value: z.string().nullable() })
  ),
  primaryKey: z.array(z.string().min(1)),
});
