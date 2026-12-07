import { queryOptions, useQuery } from '@tanstack/react-query';
import { useAllColumnsContext } from '../../../contexts/AllColumnsContext';
import { useConnectionContext } from '../../../contexts/ConnectionContext';
import { type ErrorLike, isErrorLike } from '../../../sql/errorSerializer';
import { useDialect } from '../../hooks/useDialect';
import { queryKeys } from '../../queryKeys';
import { type InsertColumn, insertColumns } from './insertDraft';

/** read again at each opening: a column added in the editor shows up */
function tableStructureQuery(
  connectionSlug: string,
  database: string,
  tableName: string
) {
  return queryOptions({
    queryKey: queryKeys.tableStructure(connectionSlug, database, tableName),
    queryFn: async () =>
      (await window.sql.getTableStructure(database, tableName))[0],
  });
}

interface InsertColumns {
  /** `undefined` until the structure answers */
  columns: Array<InsertColumn> | undefined;
  error: ErrorLike | null;
}

/** The columns of the new row, in the order of `fieldNames`, the grid's. */
export function useInsertColumns(
  database: string,
  tableName: string,
  fieldNames: ReadonlyArray<string>
): InsertColumns {
  const { currentConnectionSlug } = useConnectionContext();
  const dialect = useDialect();
  const allColumns = useAllColumnsContext();
  const { data, error } = useQuery(
    tableStructureQuery(currentConnectionSlug ?? '', database, tableName)
  );

  return {
    columns:
      data &&
      insertColumns(
        fieldNames,
        data,
        (name) => allColumns.getColumn(tableName, name),
        dialect.autoIncrementColumns(data)
      ),
    error: isErrorLike(error) ? error : null,
  };
}
