import { z } from 'zod';
import { DatabaseEngine } from './engine';
import { SslMode } from './sslMode';
import type { FileConnection, ServerConnection } from './types';

type Untested = 'slug' | 'color' | 'group';

/** What opening a connection reads of the form's fields. */
export type TestedConnection =
  Omit<ServerConnection, Untested> | Omit<FileConnection, Untested | 'sample'>;

export interface TestConnectionRequest {
  /** the password is in clear; left empty, the stored one is used */
  connection: TestedConnection;
  /** the connection being edited, absent for a new one */
  storedSlug?: string;
}

const port = z.number().int().min(1).max(65535);

export const testConnectionRequestSchema: z.ZodType<TestConnectionRequest> =
  z.object({
    connection: z.discriminatedUnion('engine', [
      z.object({
        name: z.string(),
        engine: z.enum([DatabaseEngine.MySQL, DatabaseEngine.PostgreSQL]),
        host: z.string().min(1),
        port,
        user: z.string(),
        password: z.string(),
        database: z.string().optional(),
        ssl: z.enum(SslMode).optional(),
        ssh: z
          .object({
            host: z.string().min(1),
            port: port.optional(),
            user: z.string().optional(),
          })
          .optional(),
      }),
      z.object({
        name: z.string(),
        engine: z.literal(DatabaseEngine.SQLite),
        file: z.string().min(1),
      }),
    ]),
    storedSlug: z.string().optional(),
  });
