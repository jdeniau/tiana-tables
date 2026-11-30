import { ReactElement, useEffect, useRef, useState } from 'react';
import { useCreateAtom, useSelector } from '@tanstack/react-store';
import type { RowSelectionState, SortingState } from '@tanstack/react-table';
import { Button, Splitter } from 'antd';
import { useNavigate } from 'react-router-dom';
import {
  DisplayAfterByTable,
  applyColumnOrder,
} from '../../../configuration/columnOrder';
import { PANEL } from '../../../configuration/panels';
import type {
  ColumnWidthByColumn,
  TableSorting,
} from '../../../configuration/type';
import { useAllColumnsContext } from '../../../contexts/AllColumnsContext';
import { useTranslation } from '../../../i18n';
import { FieldKind } from '../../../sql/resultField';
import { useDialect } from '../../hooks/useDialect';
import { usePanelSize } from '../../hooks/usePanelSize';
import GoToIdModal from '../CellContextMenu/GoToIdModal';
import DateDisplaySwitch from '../DateDisplaySwitch';
import SqlErrorComponent from '../Query/SqlErrorComponent';
import WhereFilter from '../Query/WhereFilter';
import { WithRowDetailPanel } from '../RowDetailPanel/RowDetailPanel';
import {
  Region,
  RegionBody,
  RegionFoot,
  RegionGroup,
  RegionHeader,
  RegionMeta,
  RegionName,
  RegionTools,
  SelectionRegionMeta,
} from '../Style/Region';
import TableGrid, { type TableGridHandle } from '../TableGrid';
import TableViewSwitch from '../TableViewSwitch';
import { NO_CURSOR, type RowCursor } from '../gridSelectionGesture';
import { useForeignKeyLabels } from '../useForeignKeyLabels';
import { copiedText } from '../useGridCopy';
import { useLastCopy } from '../useLastCopy';
import { hasOrderByToken } from './tableQuery';
import { tableSearch } from './tableSearch';
import { useGoToIdKey } from './useGoToIdKey';
import { useTableRows } from './useTableRows';

interface TableNameProps {
  connectionSlug: string;
  tableName: string;
  database: string;
  primaryKeys: Array<string>;
  where?: string;

  /** the filters this table was given, most recent first */
  filterHistory: Array<string>;

  /** the order the URL gives, which the rows are fetched in */
  sorting: TableSorting;

  /** the column order of each table of the database, set on the structure page */
  displayAfterByTable: DisplayAfterByTable;

  /** the widths the columns of this table were dragged to */
  columnWidths: ColumnWidthByColumn;
}

export function TableLayout({
  connectionSlug,
  tableName,
  database,
  primaryKeys,
  where,
  filterHistory,
  sorting,
  displayAfterByTable,
  columnWidths,
}: TableNameProps): ReactElement {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const dialect = useDialect();
  const { panelProps, onResizeEnd } = usePanelSize(PANEL.TABLE_FILTERS);
  // what the headers show: a click writes it, then the URL, whose loader hands the rows their order
  const sortingAtom = useCreateAtom<SortingState>(sorting);
  // by primary key, so it follows its rows to the next page; a new order empties it
  const selectionAtom = useCreateAtom<RowSelectionState>({});
  const cursorAtom = useCreateAtom<RowCursor>(NO_CURSOR);
  const panelOpenAtom = useCreateAtom(false);
  const gridRef = useRef<TableGridHandle>(null);
  const [lastCopy, onCopied] = useLastCopy();
  const [goToIdOpen, setGoToIdOpen] = useState(false);
  // a row without a primary key has no id to go to
  const canGoToId = primaryKeys.length > 0;
  const openGoToId = () => setGoToIdOpen(true);
  useGoToIdKey(canGoToId, openGoToId);
  const selectedCount = useSelector(
    selectionAtom,
    (selection) => Object.keys(selection).length
  );

  useEffect(() => {
    const sorts = sortingAtom.subscribe((next) => {
      navigate(tableSearch(where ?? '', next), { replace: true });
    });

    return () => sorts.unsubscribe();
  }, [sortingAtom, navigate, where]);

  const allColumns = useAllColumnsContext();
  const {
    result,
    fields,
    error,
    loading,
    loadingMore,
    loadMore,
    updateValue,
    deleteRows,
  } = useTableRows(connectionSlug, {
    database,
    tableName,
    primaryKeys,
    where,
    sorting,
  });

  // until the first page answers, the schema's columns: their kind comes with the rows
  const shownFields =
    fields ??
    allColumns.getColumnsForTable(tableName).map(({ name }) => ({
      name,
      table: tableName,
      kind: FieldKind.Unknown,
    }));

  // the query stays a `SELECT *`: ordering here means a column added to or dropped from the table needs no new query to be placed
  const fieldsByName = new Map(shownFields.map((field) => [field.name, field]));
  const orderedFields = applyColumnOrder(
    shownFields.map((field) => field.name),
    displayAfterByTable[tableName]
  ).flatMap((name) => fieldsByName.get(name) ?? []);

  // a column's kind comes with the rows: until they answer, the key is typed as text
  const primaryKeyColumns = primaryKeys.map((column) => ({
    column,
    kind: fieldsByName.get(column)?.kind ?? FieldKind.Unknown,
  }));

  // the grid and the row panel both show them: asked once, here, after the last `fieldsByName.get()`,
  // which React Compiler takes for a write: past a hook call, it would rebuild `orderedFields` on every render
  const labels = useForeignKeyLabels(
    result,
    orderedFields,
    false,
    displayAfterByTable
  );

  // written, then read back by the loader on the next visit, rather than
  // mirrored in a state that the next table would leave stale
  const handleColumnResized = (columnName: string, width: number) => {
    window.config.setColumnWidth(
      connectionSlug,
      database,
      tableName,
      columnName,
      width
    );
  };

  // a filter's own `ORDER BY` wins, so the headers have nothing to sort
  const sortable = !hasOrderByToken(dialect, where);

  // the filter built by the grid's context menu replaces the current one, and
  // takes the same route as the filter form: the loader reads `?where`, saves it
  // and remounts this layout, so the editor reopens on the clause
  const handleFilterChange = (where: string) => {
    navigate(`?where=${encodeURIComponent(where)}`);
  };

  // the same two-region split as the SQL page, so the two screens read as
  // siblings: filters on top, data below
  return (
    <Splitter orientation="vertical" onResizeEnd={onResizeEnd}>
      <Splitter.Panel {...panelProps}>
        <WhereFilter
          defaultValue={where ?? ''}
          tableName={tableName}
          history={filterHistory}
        />
      </Splitter.Panel>

      <Splitter.Panel>
        <WithRowDetailPanel
          rows={result ?? []}
          fields={orderedFields}
          primaryKeys={primaryKeys}
          rowsAsArray={false}
          selectionAtom={selectionAtom}
          cursorAtom={cursorAtom}
          panelOpenAtom={panelOpenAtom}
          labels={labels}
          gridRef={gridRef}
        >
          <Region>
            <RegionHeader>
              <RegionGroup>
                <RegionName>{tableName}</RegionName>
                {lastCopy ? (
                  <SelectionRegionMeta>
                    {copiedText(lastCopy, t)}
                  </SelectionRegionMeta>
                ) : (
                  result &&
                  (selectedCount > 0 ? (
                    <SelectionRegionMeta>
                      {t('table.rows.selected', {
                        selected: selectedCount,
                        count: result.length,
                      })}
                    </SelectionRegionMeta>
                  ) : (
                    <RegionMeta>
                      {t('table.rows.count', { count: result.length })}
                    </RegionMeta>
                  ))
                )}
              </RegionGroup>

              <RegionTools>
                {fields && <DateDisplaySwitch fields={fields} />}
                <TableViewSwitch />
              </RegionTools>
            </RegionHeader>

            {/* the grid stays under an error: its headers are how a failed sort is left */}
            <RegionBody>
              {error && <SqlErrorComponent error={error} />}

              <TableGrid
                fields={orderedFields}
                result={result}
                loading={loading}
                primaryKeys={primaryKeys}
                labels={labels}
                onValueUpdated={updateValue}
                onFilterChange={handleFilterChange}
                onGoToId={canGoToId ? openGoToId : undefined}
                columnWidths={columnWidths}
                onColumnResized={handleColumnResized}
                sortingAtom={sortingAtom}
                enableSorting={sortable}
                selectionAtom={selectionAtom}
                onCopied={onCopied}
                onDeleteRows={deleteRows}
                cursorAtom={cursorAtom}
                panelOpenAtom={panelOpenAtom}
                ref={gridRef}
              />
            </RegionBody>

            {!error && (
              <RegionFoot>
                <Button
                  type="text"
                  size="small"
                  loading={loadingMore}
                  onClick={loadMore}
                >
                  {t('table.rows.loadMore')}
                </Button>
              </RegionFoot>
            )}
          </Region>
        </WithRowDetailPanel>

        <GoToIdModal
          open={goToIdOpen}
          primaryKey={primaryKeyColumns}
          onCancel={() => setGoToIdOpen(false)}
          // a clause equal to the current filter remounts nothing, so the modal closes itself
          onSubmit={(where) => {
            setGoToIdOpen(false);
            handleFilterChange(where);
          }}
        />
      </Splitter.Panel>
    </Splitter>
  );
}
