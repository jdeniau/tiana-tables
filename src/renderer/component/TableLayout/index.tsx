import { useParams } from 'react-router-dom';
import type {
  DisplayAfterByTable,
  DisplayAfterChanges,
} from '../../../configuration/columnOrder';
import type {
  ColumnWidthByColumn,
  TableSorting,
} from '../../../configuration/type';
import { useConnectionContext } from '../../../contexts/ConnectionContext';
import { useDatabaseContext } from '../../../contexts/DatabaseContext';
import { TableLayout } from './TableLayout';

type Props = {
  primaryKeys: Array<string>;
  where?: string;
  filterHistory: Array<string>;
  sorting: TableSorting;
  displayAfterByTable: DisplayAfterByTable;
  onColumnsMoved: (changes: DisplayAfterChanges) => void;
  columnWidths: ColumnWidthByColumn;
};

function TableLayoutPageContent({
  primaryKeys,
  where,
  filterHistory,
  sorting,
  displayAfterByTable,
  onColumnsMoved,
  columnWidths,
}: Props) {
  const { currentConnectionSlug } = useConnectionContext();
  const { database } = useDatabaseContext();
  const { tableName } = useParams();

  if (!currentConnectionSlug || !database || !tableName) {
    return null;
  }

  return (
    <TableLayout
      key={`${currentConnectionSlug}|${database}|${tableName}`}
      connectionSlug={currentConnectionSlug}
      tableName={tableName}
      database={database}
      primaryKeys={primaryKeys}
      where={where}
      filterHistory={filterHistory}
      sorting={sorting}
      displayAfterByTable={displayAfterByTable}
      onColumnsMoved={onColumnsMoved}
      columnWidths={columnWidths}
    />
  );
}

export default TableLayoutPageContent;
