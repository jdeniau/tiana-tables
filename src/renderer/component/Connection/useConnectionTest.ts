import { useRef, useState } from 'react';
import type { TestedConnection } from '../../../sql/testConnection';

export enum ConnectionTestStatus {
  Idle = 'idle',
  Testing = 'testing',
  Succeeded = 'succeeded',
  Failed = 'failed',
}

export type ConnectionTestOutcome =
  | {
      status:
        | ConnectionTestStatus.Idle
        | ConnectionTestStatus.Testing
        | ConnectionTestStatus.Succeeded;
    }
  | { status: ConnectionTestStatus.Failed; error: unknown };

export interface ConnectionTest {
  outcome: ConnectionTestOutcome;
  /** opens the connection described, then closes it */
  run: (connection: TestedConnection) => Promise<void>;
  /** forgets the outcome, and the answer of a test still running: the fields it tested changed */
  reset: () => void;
}

const IDLE = { status: ConnectionTestStatus.Idle } as const;

/** Testing the connection a form describes, `storedSlug` lending its password to an empty field. */
export function useConnectionTest(storedSlug?: string): ConnectionTest {
  const [outcome, setOutcome] = useState<ConnectionTestOutcome>(IDLE);
  // each test and each reset draws a number: an answer is shown only if no other was drawn since
  const latest = useRef(0);

  const run = async (connection: TestedConnection): Promise<void> => {
    const ticket = ++latest.current;

    setOutcome({ status: ConnectionTestStatus.Testing });

    try {
      await window.sql.testConnection({ connection, storedSlug });

      if (ticket === latest.current) {
        setOutcome({ status: ConnectionTestStatus.Succeeded });
      }
    } catch (error) {
      if (ticket === latest.current) {
        setOutcome({ status: ConnectionTestStatus.Failed, error });
      }
    }
  };

  const reset = (): void => {
    latest.current++;
    setOutcome(IDLE);
  };

  return { outcome, run, reset };
}
