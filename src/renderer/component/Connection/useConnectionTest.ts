import { useMutation } from '@tanstack/react-query';
import type { TestedConnection } from '../../../sql/testConnection';

export enum ConnectionTestStatus {
  Idle = 'idle',
  Testing = 'testing',
  Succeeded = 'succeeded',
  Failed = 'failed',
}

export type ConnectionTestOutcome =
  | { status: Exclude<ConnectionTestStatus, ConnectionTestStatus.Failed> }
  | { status: ConnectionTestStatus.Failed; error: unknown };

export interface ConnectionTest {
  outcome: ConnectionTestOutcome;
  /** opens the connection described, then closes it */
  run: (connection: TestedConnection) => void;
  /** forgets the outcome, and the answer of a test still running: the fields it tested changed */
  reset: () => void;
}

/** Testing the connection a form describes, `storedSlug` lending its password to an empty field. */
export function useConnectionTest(storedSlug?: string): ConnectionTest {
  // a reset, or a second test, detaches the mutation running: its answer reaches nobody
  const { mutate, reset, isPending, isSuccess, isError, error } = useMutation({
    mutationFn: (connection: TestedConnection) =>
      window.sql.testConnection({ connection, storedSlug }),
  });

  return {
    outcome: isError
      ? { status: ConnectionTestStatus.Failed, error }
      : {
          status: isPending
            ? ConnectionTestStatus.Testing
            : isSuccess
              ? ConnectionTestStatus.Succeeded
              : ConnectionTestStatus.Idle,
        },
    run: (connection) => mutate(connection),
    reset,
  };
}
