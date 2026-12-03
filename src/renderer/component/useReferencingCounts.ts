import { queryOptions, skipToken, useQueries } from '@tanstack/react-query';
import { useConnectionContext } from '../../contexts/ConnectionContext';
import type { CountRowsRequest } from '../../sql/countRows';
import { type ErrorLike, isErrorLike } from '../../sql/errorSerializer';
import { queryKeys } from '../queryKeys';

/** a count answered this recently is shown again without being asked: a row left and come back to costs the server nothing */
const REFERENCING_COUNT_STALE_TIME = 30 * 1000;

/** How many rows one key points at a row with. */
export interface ReferencingCount {
  /** `undefined` until answered, and while an older answer is asked again */
  count: number | undefined;
  error: ErrorLike | null;
}

function referencingCountQuery(
  connectionSlug: string | null,
  request: CountRowsRequest,
  enabled: boolean
) {
  return queryOptions({
    queryKey: queryKeys.referencingCount(connectionSlug ?? '', request),
    queryFn:
      enabled && connectionSlug !== null
        ? () => window.sql.countRows(request)
        : skipToken,
    staleTime: REFERENCING_COUNT_STALE_TIME,
  });
}

/** The count of each request, in its order: asked only while `enabled`, read from the cache meanwhile. */
export function useReferencingCounts(
  requests: ReadonlyArray<CountRowsRequest>,
  enabled: boolean
): Array<ReferencingCount> {
  const { currentConnectionSlug } = useConnectionContext();

  const results = useQueries({
    queries: requests.map((request) =>
      referencingCountQuery(currentConnectionSlug, request, enabled)
    ),
  });

  return results.map(({ data, error, isFetching }) => ({
    count: isFetching ? undefined : data,
    error: isErrorLike(error) ? error : null,
  }));
}
