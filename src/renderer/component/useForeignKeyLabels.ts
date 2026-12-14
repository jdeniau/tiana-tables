import { useMemo, useState } from 'react';
import {
  type QueryClient,
  type QueryObserverResult,
  hashKey,
  queryOptions,
  useQueries,
  useQueryClient,
} from '@tanstack/react-query';
import type { DisplayAfterByTable } from '../../configuration/columnOrder';
import { useAllColumnsContext } from '../../contexts/AllColumnsContext';
import { useConnectionContext } from '../../contexts/ConnectionContext';
import { useDatabaseContext } from '../../contexts/DatabaseContext';
import { useDateDisplay } from '../../contexts/DateDisplayContext';
import { useForeignKeysContext } from '../../contexts/ForeignKeysContext';
import { type ResultField, originIn } from '../../sql/resultField';
import type { SelectLabelsRequest } from '../../sql/selectLabels';
import type { ResultRow } from '../../sql/types';
import { queryKeys } from '../queryKeys';
import { formatDateText, isDateKind } from '../utils/dateFormatter';
import {
  TABLE_ROWS_GC_TIME,
  TABLE_ROWS_PAGE_SIZE,
  TABLE_ROWS_STALE_TIME,
} from './TableLayout/tableRowsQuery';
import {
  type ColumnLabels,
  type GridColumn,
  type LabelledKey,
  findLabel,
  labelledKeys,
  labelsByKey,
  labelsRequest,
} from './foreignKeyLabels';
import { columnId } from './useGridColumns';
import { columnValue } from './useGridCopy';

/** The label a row's key points at, `undefined` until it is known or when there is none. */
export type LabelOf = (row: ResultRow) => string | undefined;

/** The label of each column holding a foreign key, by the id the grid gives the column (`columnId`). */
export type LabelsByColumn = ReadonlyMap<string, LabelOf>;

/** what tells the labels of one column of one table from those of another */
function labelSource({
  table,
  keyColumn,
  labelColumn,
}: SelectLabelsRequest): string {
  return JSON.stringify([table, keyColumn, labelColumn]);
}

/** Several answers for one label column as one, `undefined` for none. */
function mergeLabels(
  answers: ReadonlyArray<ColumnLabels>
): ColumnLabels | undefined {
  const [first] = answers;

  return (
    first && {
      kind: first.kind,
      byKey: Object.assign({}, ...answers.map(({ byKey }) => byKey)),
    }
  );
}

/** Every label already answered for the column the request reads, whichever rows asked for it. */
function knownLabels(
  queryClient: QueryClient,
  connectionSlug: string,
  request: SelectLabelsRequest
): ColumnLabels | undefined {
  const source = labelSource(request);

  return mergeLabels(
    queryClient
      .getQueriesData<ColumnLabels>({
        queryKey: queryKeys.databaseForeignKeyLabels(
          connectionSlug,
          request.database
        ),
      })
      .flatMap(([queryKey, labels]) =>
        labels && labelSource(queryKey[3] as SelectLabelsRequest) === source
          ? [labels]
          : []
      )
  );
}

function labelsQuery(
  queryClient: QueryClient,
  connectionSlug: string,
  request: SelectLabelsRequest,
  staleTime: number
) {
  return queryOptions({
    queryKey: queryKeys.foreignKeyLabels(connectionSlug, request),
    queryFn: async (): Promise<ColumnLabels> => {
      const { kind, labels } = await window.sql.selectLabels(request);

      return { kind, byKey: labelsByKey(labels) };
    },
    // a key edited in a page keeps the labels of the others on screen while the page is asked again
    placeholderData: () => knownLabels(queryClient, connectionSlug, request),
    gcTime: TABLE_ROWS_GC_TIME,
    staleTime,
  });
}

// declared once, so that TanStack hands the same array back until an answer changes
function answersOf(
  results: Array<QueryObserverResult<ColumnLabels>>
): Array<ColumnLabels | undefined> {
  return results.map(({ data }) => data);
}

/** The page of `TABLE_ROWS_PAGE_SIZE` rows a row falls in. */
function pageOf(rowIndex: number): number {
  return Math.floor(rowIndex / TABLE_ROWS_PAGE_SIZE);
}

/** The questions for the labels of these rows, a page of the table at a time, and the positions of those of each key. */
function labelsRequests(
  rows: ReadonlyArray<ResultRow> | null,
  keys: ReadonlyArray<LabelledKey>,
  rowsAsArray: boolean,
  pinnedCount: number,
  pages: ReadonlySet<number> | undefined
): {
  requests: Array<SelectLabelsRequest>;
  requestsOfKey: Array<Array<number>>;
} {
  // the rows inserted from the grid apart, so that the pages after them keep their questions
  const chunks: Array<ReadonlyArray<ResultRow>> =
    rows && pinnedCount > 0 ? [rows.slice(0, pinnedCount)] : [];

  for (
    let start = pinnedCount;
    rows && start < rows.length;
    start += TABLE_ROWS_PAGE_SIZE
  ) {
    if (!pages || pages.has(pageOf(start - pinnedCount))) {
      chunks.push(rows.slice(start, start + TABLE_ROWS_PAGE_SIZE));
    }
  }

  // pages holding the same keys share one query: `useQueries` warns on a duplicate
  const requests = new Map<string, SelectLabelsRequest>();
  const hashesOfKey = keys.map((key) =>
    chunks.flatMap((chunk) => {
      const request = labelsRequest(chunk, key, rowsAsArray);

      if (!request) {
        return [];
      }

      const hash = hashKey([request]);
      requests.set(hash, request);

      return [hash];
    })
  );
  const hashes = [...requests.keys()];

  return {
    requests: [...requests.values()],
    requestsOfKey: hashesOfKey.map((ofKey) =>
      ofKey.map((hash) => hashes.indexOf(hash))
    ),
  };
}

interface LabelsOptions {
  /** how many rows inserted from the grid lead `rows`, asked apart from the pages */
  pinnedCount?: number;
  /** the pages of rows to ask, from `useSeenPages`; every page when absent */
  pages?: ReadonlySet<number>;
  /** how long an answer is fresh, the table page's by default */
  staleTime?: number;
}

/**
 * The label shown after the value of each foreign key of a grid of `fields`: the row it points at, named by one of its columns.
 * Two statements per key and per page of the table; nothing is asked without `displayAfterByTable`.
 */
export function useForeignKeyLabels(
  rows: ReadonlyArray<ResultRow> | null,
  fields: ReadonlyArray<ResultField>,
  rowsAsArray: boolean,
  displayAfterByTable: DisplayAfterByTable | undefined,
  {
    pinnedCount = 0,
    pages,
    staleTime = TABLE_ROWS_STALE_TIME,
  }: LabelsOptions = {}
): LabelsByColumn {
  const foreignKeys = useForeignKeysContext();
  const allColumns = useAllColumnsContext();
  const { database } = useDatabaseContext();
  const { currentConnectionSlug } = useConnectionContext();
  const queryClient = useQueryClient();
  const { shift } = useDateDisplay();

  // read past `useQueries`, React Compiler would build them again on every render, and the map with them
  const { keys, requests, requestsOfKey } = useMemo(() => {
    const columns = fields.map((field, fieldIndex): GridColumn => ({
      id: columnId({ field, fieldIndex }, rowsAsArray),
      fieldIndex,
      name: field.name,
      origin: originIn(field, database),
    }));
    const labelled =
      displayAfterByTable && database && currentConnectionSlug
        ? labelledKeys(
            columns,
            foreignKeys,
            allColumns,
            database,
            (table) => displayAfterByTable[table]
          )
        : [];

    return {
      keys: labelled,
      ...labelsRequests(rows, labelled, rowsAsArray, pinnedCount, pages),
    };
  }, [
    rows,
    pinnedCount,
    pages,
    fields,
    rowsAsArray,
    displayAfterByTable,
    foreignKeys,
    allColumns,
    database,
    currentConnectionSlug,
  ]);

  const answers = useQueries({
    queries: requests.map((request) =>
      labelsQuery(queryClient, currentConnectionSlug ?? '', request, staleTime)
    ),
    combine: answersOf,
  });

  return new Map(
    keys.map((key, keyIndex) => {
      const labels = mergeLabels(
        requestsOfKey[keyIndex].flatMap((index) => answers[index] ?? [])
      );
      const labelOf: LabelOf = (row) => {
        const label =
          labels &&
          findLabel(labels.byKey, columnValue(row, key.column, rowsAsArray));

        // a date follows the date switch, as its cell does, without the offset a label has no room for
        return labels && label !== undefined && isDateKind(labels.kind)
          ? formatDateText(label, labels.kind, shift).text
          : label;
      };

      return [key.column.id, labelOf];
    })
  );
}

/** The pages of rows a grid has shown, for its labels to be asked. */
export interface SeenPages {
  /** every page shown since the rows arrived, the first one until the grid reports */
  pages: ReadonlySet<number>;
  /** what the grid reports its rows on screen to, as `onRowsShown` */
  onRowsShown: (first: number, last: number) => void;
}

const FIRST_PAGE: ReadonlySet<number> = new Set([0]);

/**
 * The pages of the rows `source` names its grid has shown so far, from the first one again for another source.
 * A page seen stays asked: a row scrolled away keeps its label in the side panel.
 */
export function useSeenPages(source: string | null): SeenPages {
  const [seen, setSeen] = useState({ source, pages: FIRST_PAGE });

  if (seen.source !== source) {
    setSeen({ source, pages: FIRST_PAGE });
  }

  const onRowsShown = (first: number, last: number) => {
    setSeen((previous) => {
      const pages = new Set(previous.pages);

      for (let page = pageOf(first); page <= pageOf(last); page++) {
        pages.add(page);
      }

      // the same state when nothing is new: the labels ask nothing again
      return pages.size === previous.pages.size
        ? previous
        : { source: previous.source, pages };
    });
  };

  return { pages: seen.pages, onRowsShown };
}
