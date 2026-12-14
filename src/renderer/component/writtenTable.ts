import type { QueryClient } from '@tanstack/react-query';
import type { CountRowsRequest } from '../../sql/countRows';
import type { SelectLabelsRequest } from '../../sql/selectLabels';
import { queryKeys } from '../queryKeys';

/**
 * Asks again what a cell written in `table` can change: the labels and the counts read from that table.
 * Its rows are the caller's: the table page patches its own, the SQL page invalidates them.
 */
export function invalidateWrittenTable(
  queryClient: QueryClient,
  connectionSlug: string,
  database: string,
  table: string
): void {
  // a label is read from the table its key points at: a write elsewhere changes none
  void queryClient.invalidateQueries({
    queryKey: queryKeys.databaseForeignKeyLabels(connectionSlug, database),
    predicate: ({ queryKey }) =>
      (queryKey[3] as SelectLabelsRequest).table === table,
  });
  // a count is read from the table the key belongs to
  void queryClient.invalidateQueries({
    queryKey: queryKeys.databaseReferencingCounts(connectionSlug, database),
    predicate: ({ queryKey }) =>
      (queryKey[3] as CountRowsRequest).table === table,
  });
}
