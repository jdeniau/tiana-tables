import {
  KeyboardEvent,
  ReactElement,
  ReactNode,
  Ref,
  memo,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { CaretDownFilled, CaretUpFilled, EyeOutlined } from '@ant-design/icons';
import {
  type Atom,
  createAtom,
  useCreateAtom,
  useSelector,
} from '@tanstack/react-store';
import {
  columnOrderingFeature,
  columnPinningFeature,
  columnResizingFeature,
  columnSizingFeature,
  rowSelectionFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
} from '@tanstack/react-table';
import type {
  ReactTable,
  RowSelectionState,
  SortingState,
  Row as TanstackRow,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Empty } from 'antd';
import { styled } from 'styled-components';
import type { ColumnWidthByColumn } from '../../configuration/type';
import { useAllColumnsContext } from '../../contexts/AllColumnsContext';
import { useDatabaseContext } from '../../contexts/DatabaseContext';
import { useForeignKeysContext } from '../../contexts/ForeignKeysContext';
import { t as translate, useTranslation } from '../../i18n';
import { NotEditableReason } from '../../sql/columnEditing';
import type { ColumnDetail } from '../../sql/dialect/metadata';
import type { Dialect } from '../../sql/dialect/types';
import {
  type ColumnOrigin,
  FieldKind,
  type ResultField,
  originIn,
} from '../../sql/resultField';
import type { TableKey, TableKeys } from '../../sql/tableKeys';
import type { ResultRow } from '../../sql/types';
import type { PrimaryKeyPart } from '../../sql/updateCell';
import { useDialect } from '../hooks/useDialect';
import {
  accent,
  background,
  changedForeground,
  commentForeground,
  deletedForeground,
  fontSize,
  foreground,
  insertedForeground,
  selection,
  size,
  space,
  staleOpacity,
  supportForeground,
} from '../theme';
import { isCmdOrCtrlKey } from '../utils/isCmdOrCtrlKey';
import { isNullish } from '../utils/isNullish';
import Cell from './Cell';
import CellContextMenu, { type CellMenuTarget } from './CellContextMenu';
import CellDetailModal, { CellDetail } from './CellDetailModal';
import { type CellWrite, CellWriteProvider } from './CellWrite';
import CellsNull from './CellsNull';
import ForeignKeyLink from './ForeignKeyLink';
import { RowChange, type RowDiff } from './Query/RawSqlResult/resultDiff';
import ReferencingKeysButton, {
  type ColumnReferencingKeys,
  type ReferencingKeysTarget,
} from './ReferencingKeysButton';
import ReferencingKeysMenu from './ReferencingKeysMenu';
import RowsDeleteModal from './RowsDeleteModal';
import SkeletonBody, { skeletonStyle } from './SkeletonBody';
import { fill } from './Style/fill';
import cellValueToText from './cellValueToText';
import {
  type CellSelection,
  NO_CURSOR,
  type RowCursor,
  type SelectionModifiers,
} from './gridSelectionGesture';
import { buildRowKey, rowIdOf } from './rowId';
import { OpenCellMenu, ShowCellDetail, useCellDialogs } from './useCellDialogs';
import { type ColumnDrop, useColumnDrag } from './useColumnDrag';
import { leftVar, useColumnWidthVars, widthVar } from './useColumnWidthVars';
import type { LabelOf, LabelsByColumn } from './useForeignKeyLabels';
import { columnId, useGridColumns } from './useGridColumns';
import { type GridCopied, columnValue, useGridCopy } from './useGridCopy';
import {
  type SelectCell,
  type ShowRow,
  cellsOfSelection,
  useGridSelection,
} from './useGridSelection';
import { useRowsDelete } from './useRowsDelete';
import { flashCell, writtenCellFlashStyle } from './writtenCellFlash';

const features = tableFeatures({
  // columnOrderingFeature provides `getIsLastColumn`, used to draw the shadow
  // on the edge of the pinned region
  columnOrderingFeature,
  columnPinningFeature,
  columnResizingFeature,
  columnSizingFeature,
  rowSelectionFeature,
  rowSortingFeature,
});

export type GridFeatures = typeof features;

const ROW_HEIGHT = parseInt(size.row, 10);

/** subscribes the grid to no table state: the widths reach the DOM on their own */
const NO_TABLE_STATE = (): Record<string, never> => ({});

const EMPTY_DATA: Array<ResultRow> = [];

const PANEL_CLOSED = createAtom(false);

/** pressed with Ctrl (⌘ on macOS) in the grid, the key that duplicates the lead row */
const DUPLICATE_KEY = 'd';

/** TanStack's values, as `getIsSorted()` answers */
enum SortDirection {
  Asc = 'asc',
  Desc = 'desc',
}

/** the indexes of fields in `fields`, for each row by its position in `result` */
export type StaleFields = Readonly<Record<number, ReadonlyArray<number>>>;

interface TableGridProps<R extends ResultRow> {
  rowsAsArray?: boolean;
  result: null | Array<R>;
  fields: null | Array<ResultField>;
  /** the rows are on their way: the body is a skeleton of the columns, whatever `result` holds */
  loading?: boolean;
  primaryKeys?: Array<string>;
  /** how the cells of each table a raw result reads reach their row; without it they are read-only */
  tableKeys?: TableKeys;
  /** the cells drawn faded, with a tooltip: read before a write changed what they show */
  staleFields?: StaleFields;
  /** how each row differs from a result kept to compare with, by its position in `result`; a removed row is read-only */
  rowDiffs?: ReadonlyArray<RowDiff>;
  /**
   * Called once a cell has been written, with the value the server now holds.
   * The owner of `result` patches the row with it — without this the grid keeps
   * showing what was loaded.
   */
  onValueUpdated?: (detail: CellDetail, value: unknown) => void;
  /**
   * Called with the `WHERE` clause a secondary click built, which replaces the
   * current filter. Providing it is what gives the context menu its filter
   * entry: a raw query result has no filter to feed.
   */
  onFilterChange?: (where: string) => void;
  /** opens "Go to id…"; the context menu offers it only when given */
  onGoToId?: () => void;
  /** columns of the caller's own, holding no value of the row */
  extraColumns?: Array<ExtraColumn<R>>;

  /** the label shown after each foreign key, from `useForeignKeyLabels` on the same fields */
  labels?: LabelsByColumn;

  /** the widths the columns were dragged to before, by column name */
  columnWidths?: ColumnWidthByColumn;

  /**
   * Called with the width a column was dragged to, once the drag ends. Every
   * grid resizes; only the one given this remembers it.
   */
  onColumnResized?: (columnName: string, width: number) => void;

  /**
   * Where a column head may be dropped, by the gap between the columns on screen.
   * Providing it is what lets the heads of the columns that are not pinned be dragged; the owner writes the new order and hands the grid its `fields` in it.
   */
  columnDrop?: ColumnDrop;

  /**
   * The order the headers write: a click sorts ascending, then descending, then not at all; Shift adds the column to the order.
   * The caller fetches the rows in that order; it must be the same atom for the grid's whole life.
   */
  sortingAtom?: Atom<SortingState>;

  /** off leaves the headers inert, even with a `sortingAtom` */
  enableSorting?: boolean;

  /**
   * The rows a Shift+click selects, by row id: the primary key, or the position without one.
   * Cells and rows are selectable only when given; it must be the same atom for the grid's whole life.
   */
  selectionAtom?: Atom<RowSelectionState>;

  /** Called once values or rows have been copied, by Ctrl+C or from the context menu. */
  onCopied?: (copied: GridCopied) => void;

  /**
   * Deletes rows by their primary key, resolving once `result` no longer holds them.
   * Providing it, with `selectionAtom`, is what lets the context menu and the Delete key delete the selected rows, after a confirmation.
   */
  onDeleteRows?: (rowKeys: Array<Array<PrimaryKeyPart>>) => Promise<void>;

  /**
   * Opens a new row on the values of `row`.
   * Providing it is what gives the context menu its "Duplicate row" entry, and Ctrl+D (⌘D) on the lead row.
   */
  onDuplicateRow?: (row: ResultRow, rowId: string) => void;

  /**
   * Where the next gestures start from, its lead being the row the side panel shows.
   * The grid holds its own when not given; it must be the same atom for the grid's whole life.
   */
  cursorAtom?: Atom<RowCursor>;

  /**
   * Whether the side panel shows the lead: given with `selectionAtom`, each row gets an eye that opens it.
   * It closes when nothing is selected; it must be the same atom for the grid's whole life.
   */
  panelOpenAtom?: Atom<boolean>;

  /** how many rows inserted from the grid lead `result`: a dashed rule sets them apart */
  pinnedRowCount?: number;

  /** Called with the first and last rows on screen, by position in `result`, once the scroll stops. */
  onRowsShown?: (first: number, last: number) => void;

  /** what the row panel asks of the grid on one of its fields */
  ref?: Ref<TableGridHandle>;
}

/** The grid's modal and menu, opened on a cell by the ids the grid knows it by, the selection left as it is. */
export interface TableGridHandle {
  /** opens the detail modal on the cell, as a double click does */
  editCell(rowId: string, columnId: string): void;
  /** opens the context menu at that point, acting on the cell and its row alone */
  openCellMenu(rowId: string, columnId: string, x: number, y: number): void;
  /** scrolls up to a row just inserted, focuses the grid and flashes the row's cells, as a written cell's */
  showInsertedRow(rowId: string): void;
}

/**
 * A column the caller renders itself.
 * `render` runs on every mounted cell, so a rich control belongs in a grid of few rows — see the performance note below.
 */
export interface ExtraColumn<Row extends ResultRow> {
  id: string;
  header: string;
  size: number;
  /** the column of the result it follows; last when absent or unknown */
  after?: string;
  render: (row: Row) => ReactNode;
}

const NO_EXTRA_COLUMNS: Array<never> = [];

/** how much of the value a changed cell held it draws before the value it holds now */
const MAX_WAS_LENGTH = 200;

/** the value a changed cell held, on one line, as the cell draws a NULL */
function wasText(value: unknown, kind: FieldKind): string {
  return isNullish(value)
    ? '(NULL)'
    : cellValueToText(value, kind)
        .replace(/\s+/g, ' ')
        .slice(0, MAX_WAS_LENGTH);
}

/**
 * PERFORMANCE NOTE: the virtualized body is the hot path of this component —
 * scrolling vertically MOUNTS new rows continuously (memo only prevents
 * re-renders, not mounts). Row and cell shells are plain DOM elements styled
 * with static .tg-* classes (declared once on ScrollContainer), and per-cell
 * work (FK detection, pinning offsets) is precomputed per column in
 * `columnsMeta`. Inside cells, React components are fine (GridCell/Cell,
 * measured free) but antd components are forbidden (antd Flex alone doubled
 * the mount cost) and every *extra element* mounted per cell costs (~+15% for
 * one more styled span). Chained `styled(...)` variants are free: they fold
 * into the single element they style. See the CLAUDE.md gotcha for the
 * benchmark details.
 */
function TableGrid<Row extends ResultRow>({
  fields,
  result,
  loading = false,
  primaryKeys,
  tableKeys,
  staleFields,
  rowDiffs,
  rowsAsArray = false,
  onValueUpdated,
  onFilterChange,
  onGoToId,
  extraColumns = NO_EXTRA_COLUMNS,
  labels,
  columnWidths,
  onColumnResized,
  columnDrop,
  sortingAtom,
  enableSorting,
  selectionAtom,
  onCopied,
  onDeleteRows,
  onDuplicateRow,
  cursorAtom,
  panelOpenAtom,
  pinnedRowCount = 0,
  onRowsShown,
  ref,
}: TableGridProps<Row>): ReactElement {
  const { t } = useTranslation();

  // the table element the column widths are written on
  const tableRef = useRef<HTMLTableElement>(null);

  // store the scroll element in a state (not a ref): the virtualizer reads it
  // in a layout effect that runs before the parent ref is attached, so a ref
  // would stay null until an unrelated re-render happens
  const [scrollElement, setScrollElement] = useState<HTMLDivElement | null>(
    null
  );

  const foreignKeys = useForeignKeysContext();
  const allColumns = useAllColumnsContext();
  const { database } = useDatabaseContext();
  const dialect = useDialect();

  // the list of the keys pointing at a row, opened by the arrow of one of its cells
  const [referencingTarget, setReferencingTarget] =
    useState<ReferencingKeysTarget | null>(null);

  const { columnPinning, columnSources, columns } = useGridColumns({
    fields,
    primaryKeys,
    extraColumns,
    rowsAsArray,
  });

  const table = useTable(
    {
      features,
      columns,
      data: result ?? (EMPTY_DATA as Array<Row>),
      // the columns dragged before; the others open at the width their type gives them
      initialState: { columnSizing: columnWidths ?? {} },
      columnResizeMode: 'onChange' as const,
      state: { columnPinning },
      onColumnPinningChange: () => undefined,
      // TanStack reads every key it is given: an absent atom must be no key at all
      atoms: {
        ...(sortingAtom && { sorting: sortingAtom }),
        ...(selectionAtom && { rowSelection: selectionAtom }),
      },
      // the rows arrive sorted by the server, one column at a time, and always in some order
      manualSorting: true,
      // a default read from another prop, in the destructuring, makes React Compiler skip the whole grid
      enableSorting: enableSorting ?? sortingAtom !== undefined,
      sortDescFirst: false,
      enableRowSelection: selectionAtom !== undefined,
      // the side panel finds its row by the same id
      getRowId: (row: Row, index: number) => rowIdOf(row, index, primaryKeys),
    },
    NO_TABLE_STATE
  );

  // everything the body needs to render a cell, resolved once per column
  // (foreign keys, pinning offsets, widths) instead of once per cell.
  // Read from the column sources, never `table`: a new object whenever its options are (a new `result` included), it would hand every row new props.
  const ids = columnSources.map((source) => columnId(source, rowsAsArray));
  // TanStack's `getIsLastColumn('start')`: the last of the pinned ids the grid holds
  const lastPinned = columnPinning.start.findLast((id) => ids.includes(id));

  const columnsMeta: Array<ColumnMeta> = columnSources.map(
    ({ field, fieldIndex, extra }, index) => {
      const id = ids[index];
      const isPinned = columnPinning.start.includes(id);
      const origin = field ? originIn(field, database) : null;
      const foreignKey = origin
        ? foreignKeys.getForeignKey(origin.table, origin.column)
        : null;
      const labelOf = labels?.get(id);
      const referencingKeys = origin
        ? foreignKeys.getReferencingKeysAt(origin.table, origin.column)
        : [];

      return {
        id,
        fieldIndex,
        name: field?.name ?? id,
        origin,
        kind: field?.kind ?? FieldKind.Unknown,
        width: `var(${widthVar(index)})`,
        pinnedLeft: isPinned ? `var(${leftVar(index)})` : null,
        isLastPinned: id === lastPinned,
        // a key followed by its label reads as a name, whatever its type
        numeric: field?.kind === FieldKind.Number && !labelOf,
        hasForeignKey: foreignKey !== null,
        referencingKeys:
          referencingKeys.length > 0
            ? { keys: referencingKeys, openList: setReferencingTarget }
            : undefined,
        labelOf,
        dialect,
        // the schema of the column, resolved here rather than in the modal so
        // that no context lookup happens per mounted cell
        detail: origin
          ? allColumns.getColumn(origin.table, origin.column)
          : undefined,
        tableKey:
          field && tableKeys?.viewFields.includes(fieldIndex)
            ? { reason: NotEditableReason.IndirectRead }
            : origin
              ? tableKeys?.byTable[origin.table]
              : tableKeys && { reason: tableKeys.withoutTable },
        render: extra?.render as ColumnMeta['render'],
      };
    }
  );

  const {
    cellDetail,
    setCellDetail,
    menuTarget,
    setMenuTarget,
    showCellDetail,
    openCellMenu,
    saveCell,
  } = useCellDialogs({ onValueUpdated, scrollElement, columnsMeta });

  useColumnWidthVars({
    table,
    tableRef,
    columns,
    columnPinning,
    onColumnResized,
  });

  const { areaProps, ruleRef } = useColumnDrag(
    columnDrop,
    () => table.atoms.columnResizing.get().isResizingColumn !== false
  );

  // a new order starts from the first row
  useEffect(() => {
    const sorts = table.atoms.sorting.subscribe(() => {
      scrollElement?.scrollTo({ top: 0 });
    });

    return () => sorts.unsubscribe();
  }, [table, scrollElement]);

  const ownCursorAtom = useCreateAtom<RowCursor>(NO_CURSOR);
  // the cells a click selects; the rows are the caller's `selectionAtom`
  const cellsAtom = useCreateAtom<CellSelection>({});
  const { selectCell, handleKeyDown, showRow } = useGridSelection(table, {
    enabled: selectionAtom !== undefined,
    scrollElement,
    rowHeight: ROW_HEIGHT,
    columnsMeta,
    cellsAtom,
    cursorAtom: cursorAtom ?? ownCursorAtom,
    panelOpenAtom,
  });

  const cellAt = (rowId: string | null, columnId: string | null) => {
    const row =
      rowId === null ? undefined : table.getRowModel().rowsById[rowId];
    const column = columnsMeta.find(({ id }) => id === columnId);

    return row && column ? { row, column } : null;
  };

  // Enter opens the detail modal on the lead cell, as a double click does
  const openLeadCell = (event: KeyboardEvent<HTMLDivElement>): void => {
    const { leadId, leadColumnId } = (cursorAtom ?? ownCursorAtom).get();
    const cell = cellAt(leadId, leadColumnId);

    if (cell && cellsAtom.get()[cell.row.id]?.includes(cell.column.id)) {
      event.preventDefault();
      showCellDetail(
        cellDetailOf(
          cell.row,
          cell.column,
          columnsMeta,
          rowsAsArray,
          primaryKeys,
          staleFields?.[cell.row.index],
          rowDiffs?.[cell.row.index]?.change === RowChange.Removed
        )
      );
    }
  };

  const duplicateLeadRow = (event: KeyboardEvent<HTMLDivElement>): void => {
    const { leadId } = (cursorAtom ?? ownCursorAtom).get();
    const row =
      leadId === null ? undefined : table.getRowModel().rowsById[leadId];

    if (row && onDuplicateRow) {
      event.preventDefault();
      onDuplicateRow(row.original, row.id);
    }
  };

  useImperativeHandle(ref, () => ({
    editCell: (rowId, columnId) => {
      const cell = cellAt(rowId, columnId);

      if (cell) {
        showCellDetail(
          cellDetailOf(
            cell.row,
            cell.column,
            columnsMeta,
            rowsAsArray,
            primaryKeys,
            staleFields?.[cell.row.index],
            rowDiffs?.[cell.row.index]?.change === RowChange.Removed
          )
        );
      }
    },
    openCellMenu: (rowId, columnId, x, y) => {
      const cell = cellAt(rowId, columnId);

      if (cell) {
        openCellMenu({
          ...menuTargetOf(
            cell.row,
            cell.column,
            columnsMeta,
            rowsAsArray,
            primaryKeys,
            staleFields?.[cell.row.index],
            rowDiffs?.[cell.row.index]?.change === RowChange.Removed
          ),
          x,
          y,
          alone: true,
        });
      }
    },
    showInsertedRow: (rowId) => {
      if (!scrollElement) {
        return;
      }

      scrollElement.scrollTo({ top: 0 });
      scrollElement.focus({ preventScroll: true });
      flashRowOnceMounted(scrollElement, rowId);
    },
  }));

  const { selectedRows, selectedValues, copyValues, copyRows, canCopyAs } =
    useGridCopy(table, {
      enabled: selectionAtom !== undefined,
      scrollElement,
      columnsMeta,
      rowsAsArray,
      cellsAtom,
      onCopied,
    });

  const canDeleteRows =
    onDeleteRows !== undefined && selectionAtom !== undefined && !rowsAsArray;
  const { selectedRowKeys, pendingRowKeys, askToDelete, closeConfirmation } =
    useRowsDelete(table, {
      enabled: canDeleteRows,
      scrollElement,
      primaryKeys,
      cellsAtom,
    });

  const [pendingNullWrites, setPendingNullWrites] =
    useState<ReadonlyArray<CellWrite> | null>(null);

  const selectedCells = (): Array<CellDetail> =>
    cellsOfSelection(table, cellsAtom.get(), columnsMeta).flatMap(
      ({ row, columns }) =>
        columns.map((column) =>
          cellDetailOf(
            row,
            column,
            columnsMeta,
            rowsAsArray,
            primaryKeys,
            staleFields?.[row.index],
            rowDiffs?.[row.index]?.change === RowChange.Removed
          )
        )
    );

  const menuOnSelection = menuTarget !== null && !menuTarget.alone;
  // read when the menu opens, after its secondary click selected the cell
  const menuRowKeys = menuOnSelection
    ? selectedRowKeys()
    : canDeleteRows && menuTarget?.rowKey
      ? [menuTarget.rowKey]
      : null;
  // the menu acts on the selected cells when it was opened on one of them, on its own cell otherwise
  const menuOnCells =
    menuOnSelection &&
    (cellsAtom.get()[menuTarget.rowId]?.includes(menuTarget.column.id) ??
      false);
  const rowsSelected =
    menuOnSelection && Object.keys(table.atoms.rowSelection.get()).length > 0;

  return (
    <Wrapper>
      <ScrollContainer
        ref={setScrollElement}
        {...areaProps}
        // focusable for the keys of the selection
        tabIndex={selectionAtom ? 0 : undefined}
        onKeyDown={(event) => {
          // a link or a button focused in the grid keeps its own Enter
          if (event.key === 'Enter' && event.target === event.currentTarget) {
            openLeadCell(event);
          } else if (isCmdOrCtrlKey(event, DUPLICATE_KEY)) {
            duplicateLeadRow(event);
          } else {
            handleKeyDown?.(event);
          }
        }}
      >
        <StyledTable ref={tableRef}>
          <StyledThead>
            {/* the heads alone follow the order: the grid itself subscribes to no table state */}
            <table.Subscribe selector={(state) => state.sorting}>
              {(sorting) =>
                table.getHeaderGroups().map((headerGroup) => (
                  <HeaderRow key={headerGroup.id}>
                    {headerGroup.headers.map((header, index) => {
                      const isPinned = header.column.getIsPinned();
                      const sorted =
                        header.column.getCanSort() &&
                        header.column.getIsSorted();
                      const sortIndex = header.column.getSortIndex();

                      return (
                        <HeaderCell
                          key={header.id}
                          data-column-head={header.column.id}
                          draggable={columnDrop && !isPinned}
                          // ARIA marks one sorted header at a time: the first of the order
                          aria-sort={
                            sorted && sortIndex === 0
                              ? sorted === SortDirection.Asc
                                ? 'ascending'
                                : 'descending'
                              : undefined
                          }
                          data-last-pinned={
                            (isPinned === 'start' &&
                              header.column.getIsLastColumn('start')) ||
                            undefined
                          }
                          style={{
                            width: `var(${widthVar(index)})`,
                            left:
                              isPinned === 'start'
                                ? `var(${leftVar(index)})`
                                : undefined,
                            position: isPinned ? 'sticky' : undefined,
                            zIndex: isPinned ? 3 : undefined,
                          }}
                        >
                          {header.column.getCanSort() ? (
                            <SortButton
                              type="button"
                              title={t('table.sort.hint')}
                              data-sorted={sorted || undefined}
                              onClick={header.column.getToggleSortingHandler()}
                            >
                              <HeaderLabel>
                                <table.FlexRender header={header} />
                              </HeaderLabel>
                              {sorted === SortDirection.Asc && (
                                <CaretUpFilled />
                              )}
                              {sorted === SortDirection.Desc && (
                                <CaretDownFilled />
                              )}
                              {sorted && sorting.length > 1 && sortIndex + 1}
                            </SortButton>
                          ) : (
                            <table.FlexRender header={header} />
                          )}

                          {header.column.getCanResize() && (
                            <ResizeHandle
                              onMouseDown={header.getResizeHandler()}
                              onTouchStart={header.getResizeHandler()}
                            />
                          )}
                        </HeaderCell>
                      );
                    })}
                    {showRow && <EyeHeaderCell aria-hidden />}
                  </HeaderRow>
                ))
              }
            </table.Subscribe>
          </StyledThead>

          {loading ? (
            <SkeletonBody columnsMeta={columnsMeta} />
          ) : (
            <TableBody
              table={table}
              columnsMeta={columnsMeta}
              rowsAsArray={rowsAsArray}
              primaryKeys={primaryKeys}
              scrollElement={scrollElement}
              onShowCellDetail={showCellDetail}
              onCellContextMenu={openCellMenu}
              onSelectCell={selectCell}
              cellsAtom={cellsAtom}
              cursorAtom={cursorAtom ?? ownCursorAtom}
              panelOpenAtom={panelOpenAtom ?? PANEL_CLOSED}
              onShowRow={showRow}
              pinnedRowCount={pinnedRowCount}
              onRowsShown={onRowsShown}
              staleFields={staleFields}
              rowDiffs={rowDiffs}
            />
          )}
        </StyledTable>

        {!loading && result && result.length === 0 && (
          <EmptyWrapper>
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} />
          </EmptyWrapper>
        )}
      </ScrollContainer>
      {columnDrop && <DropRule ref={ruleRef} hidden />}

      {/* every write of a cell goes through here, whichever of the two starts it */}
      <CellWriteProvider save={saveCell} onValueUpdated={onValueUpdated}>
        <CellDetailModal
          detail={cellDetail}
          onClose={() => {
            setCellDetail(null);
          }}
        />

        <CellContextMenu
          target={menuTarget}
          valuesCopy={{
            lines: menuOnCells
              ? selectedValues()
              : menuTarget
                ? [[{ column: menuTarget.column, value: menuTarget.value }]]
                : [],
            shortcut: menuOnCells,
            onCopy: copyValues,
          }}
          rowsCopy={{
            // read when the menu opens, after its secondary click selected the cell
            selectedRows: menuOnSelection ? selectedRows() : [],
            shortcut: rowsSelected,
            copyRows,
            canCopyAs,
          }}
          cellsNull={{
            details: menuOnCells
              ? selectedCells()
              : menuTarget
                ? [menuTarget]
                : [],
            shortcut: menuOnCells,
            onAsk: setPendingNullWrites,
          }}
          rowDuplicate={
            onDuplicateRow && menuTarget
              ? {
                  shortcut:
                    !menuTarget.alone &&
                    (cursorAtom ?? ownCursorAtom).get().leadId ===
                      menuTarget.rowId,
                  onDuplicate: () =>
                    onDuplicateRow(menuTarget.rowByColumn, menuTarget.rowId),
                }
              : undefined
          }
          rowsDelete={
            menuRowKeys
              ? {
                  count: menuRowKeys.length,
                  shortcut: rowsSelected,
                  onDelete: () => askToDelete(menuRowKeys),
                }
              : undefined
          }
          onFilterChange={onFilterChange}
          onGoToId={onGoToId}
          // the cell was remembered on the secondary click, so a save still flashes it
          onEdit={setCellDetail}
          onClose={() => {
            setMenuTarget(null);
          }}
        />

        <ReferencingKeysMenu
          target={referencingTarget}
          onClose={() => setReferencingTarget(null)}
        />

        {selectionAtom && (
          <CellsNull
            scrollElement={scrollElement}
            selectedCells={selectedCells}
            pending={pendingNullWrites}
            onPendingChange={setPendingNullWrites}
          />
        )}
      </CellWriteProvider>

      {onDeleteRows && (
        <RowsDeleteModal
          rowKeys={pendingRowKeys}
          onDelete={onDeleteRows}
          onClose={closeConfirmation}
        />
      )}
    </Wrapper>
  );
}

export interface ColumnMeta {
  id: string;
  fieldIndex: number;
  /** the name the result gives it, its alias when it has one */
  name: string;
  /** `null` for an expression, and for a table of another database */
  origin: ColumnOrigin | null;
  kind: FieldKind;
  /** `var(--tg-w-N)`, the property the table holds the width in */
  width: string;
  /** `var(--tg-l-N)` for a pinned column, `null` for the others */
  pinnedLeft: string | null;
  isLastPinned: boolean;
  /** numbers are set flush right, as in a ledger */
  numeric: boolean;
  // resolved once per column so that non-FK cells (the vast majority) don't
  // mount a ForeignKeyLink that would render null
  hasForeignKey: boolean;
  /** the keys pointing at the row by this column, absent for most columns */
  referencingKeys?: ColumnReferencingKeys;
  /** the label of the row the key of this column points at, for a column that shows one */
  labelOf?: LabelOf;
  /** the dialect of the connection, carried here so no cell looks it up */
  dialect: Dialect;
  /**
   * What INFORMATION_SCHEMA says about the column: nullability, the whole type
   * declaration, whether the server computes it. Undefined for a column that
   * belongs to no table of the current database — a computed column of a raw
   * query, or a table of another schema.
   */
  detail: ColumnDetail | undefined;
  /** how a cell of a raw result reaches its row, `undefined` on the table page */
  tableKey?: TableKey;
  /** what an extra column renders, `undefined` for a column of the result */
  render?: (row: ResultRow) => ReactNode;
}

const PLAIN_CLICK: SelectionModifiers = { toggle: false, extend: false };

/** What the detail modal and the context menu open on. */
function cellDetailOf<Row extends ResultRow>(
  row: TanstackRow<typeof features, Row>,
  column: ColumnMeta,
  columnsMeta: ReadonlyArray<ColumnMeta>,
  rowsAsArray: boolean,
  primaryKeys: Array<string> | undefined,
  /** the indexes of the row's fields read before a write */
  staleFields: ReadonlyArray<number> | undefined,
  /** the row is no longer in the result, shown to compare with */
  removed: boolean
): CellDetail {
  const cell = {
    column,
    value: columnValue(row.original, column, rowsAsArray),
    rowIndex: row.index,
    rowId: row.id,
  };

  if (!rowsAsArray) {
    const rowKey = removed ? null : buildRowKey(row.original, primaryKeys);

    return {
      ...cell,
      rowByColumn: row.original,
      rowKey,
      noKeyReason: removed
        ? NotEditableReason.Removed
        : rowKey
          ? null
          : NotEditableReason.NoPrimaryKey,
    };
  }

  const { origin, tableKey } = column;
  // the row of the cell's table, by its columns: the first of a column read twice, the same row
  const rowByColumn: ResultRow = {};

  for (const other of columnsMeta) {
    if (
      other.origin &&
      other.origin.table === origin?.table &&
      // a column a view may have answered can show another row of the table
      other.tableKey?.reason !== NotEditableReason.IndirectRead
    ) {
      rowByColumn[other.origin.column] ??= columnValue(
        row.original,
        other,
        true
      );
    }
  }

  const rowKey = tableKey?.primaryKey
    ? buildRowKey(rowByColumn, tableKey.primaryKey)
    : null;

  if (rowKey && removed) {
    return {
      ...cell,
      rowByColumn,
      rowKey: null,
      noKeyReason: NotEditableReason.Removed,
    };
  }

  if (rowKey && staleFields?.includes(column.fieldIndex)) {
    return {
      ...cell,
      rowByColumn,
      rowKey: null,
      noKeyReason: NotEditableReason.Stale,
    };
  }

  return {
    ...cell,
    rowByColumn,
    rowKey,
    noKeyReason: rowKey
      ? null
      : (tableKey?.reason ??
        (origin
          ? NotEditableReason.NoPrimaryKey
          : NotEditableReason.UnknownColumn)),
  };
}

/** What the context menu opens on, wherever it opens: the cell, and every value of its row. */
function menuTargetOf<Row extends ResultRow>(
  row: TanstackRow<typeof features, Row>,
  column: ColumnMeta,
  columnsMeta: ReadonlyArray<ColumnMeta>,
  rowsAsArray: boolean,
  primaryKeys: Array<string> | undefined,
  staleFields: ReadonlyArray<number> | undefined,
  removed: boolean
): Omit<CellMenuTarget, 'x' | 'y'> {
  return {
    ...cellDetailOf(
      row,
      column,
      columnsMeta,
      rowsAsArray,
      primaryKeys,
      staleFields,
      removed
    ),
    // the columns of the result, without the caller's own
    row: columnsMeta
      .filter((other) => !other.render)
      .map((other) => ({
        column: other,
        value: columnValue(row.original, other, rowsAsArray),
      })),
  };
}

interface TableBodyProps<Row extends ResultRow> {
  table: ReactTable<typeof features, Row, ReturnType<typeof NO_TABLE_STATE>>;
  columnsMeta: Array<ColumnMeta>;
  rowsAsArray: boolean;
  primaryKeys: Array<string> | undefined;
  scrollElement: HTMLDivElement | null;
  onShowCellDetail: ShowCellDetail;
  onCellContextMenu: OpenCellMenu;
  /** absent on a grid whose cells cannot be selected */
  onSelectCell: SelectCell<Row> | undefined;
  cellsAtom: Atom<CellSelection>;
  cursorAtom: Atom<RowCursor>;
  panelOpenAtom: Atom<boolean>;
  /** absent on a grid with no side panel, whose rows have no eye */
  onShowRow: ShowRow<Row> | undefined;
  pinnedRowCount: number;
  onRowsShown: ((first: number, last: number) => void) | undefined;
  staleFields: StaleFields | undefined;
  rowDiffs: ReadonlyArray<RowDiff> | undefined;
}

// keep the virtualizer in the lowest component possible: it re-renders on
// every scroll event, so only the body must be affected
function TableBody<Row extends ResultRow>({
  table,
  columnsMeta,
  rowsAsArray,
  primaryKeys,
  scrollElement,
  onShowCellDetail,
  onCellContextMenu,
  onSelectCell,
  cellsAtom,
  cursorAtom,
  panelOpenAtom,
  onShowRow,
  pinnedRowCount,
  onRowsShown,
  staleFields,
  rowDiffs,
}: TableBodyProps<Row>): ReactElement {
  const { rows } = table.getRowModel();
  const selection = useSelector(table.atoms.rowSelection);
  const cells = useSelector(cellsAtom);
  const panelOpen = useSelector(panelOpenAtom);
  const leadId = useSelector(cursorAtom, (cursor) => cursor.leadId);
  const shownId = panelOpen ? leadId : null;

  const rowVirtualizer = useVirtualizer<HTMLDivElement, HTMLTableRowElement>({
    count: rows.length,
    estimateSize: () => ROW_HEIGHT,
    getScrollElement: () => scrollElement,
    overscan: 10,
    // `range` leaves the overscan out; `isScrolling` falls back to false 150 ms after the last scroll event
    onChange: ({ range }, isScrolling) => {
      if (range && !isScrolling) {
        onRowsShown?.(range.startIndex, range.endIndex);
      }
    },
  });

  return (
    <StyledTbody style={{ height: rowVirtualizer.getTotalSize() }}>
      {rowVirtualizer.getVirtualItems().map((virtualRow) => {
        const row = rows[virtualRow.index];

        return (
          <BodyRow
            key={row.id}
            row={row}
            start={virtualRow.start}
            columnsMeta={columnsMeta}
            rowsAsArray={rowsAsArray}
            primaryKeys={primaryKeys}
            onShowCellDetail={onShowCellDetail}
            onCellContextMenu={onCellContextMenu}
            selected={selection[row.id] === true}
            selectedColumns={cells[row.id]}
            staleFields={staleFields?.[row.index]}
            diff={rowDiffs?.[row.index]}
            onSelectCell={onSelectCell}
            shown={shownId === row.id}
            onShowRow={onShowRow}
          />
        );
      })}
      {pinnedRowCount > 0 && (
        <tr
          className="tg-pinned-rule"
          aria-hidden
          // over the bottom border of the last pinned row
          style={{
            transform: `translateY(${pinnedRowCount * ROW_HEIGHT - 1}px)`,
          }}
        />
      )}
    </StyledTbody>
  );
}

interface BodyRowProps<Row extends ResultRow> {
  row: TanstackRow<typeof features, Row>;
  start: number;
  columnsMeta: Array<ColumnMeta>;
  rowsAsArray: boolean;
  primaryKeys: Array<string> | undefined;
  onShowCellDetail: ShowCellDetail;
  onCellContextMenu: OpenCellMenu;
  selected: boolean;
  /** the ids of the columns whose cell is selected, `undefined` for a row with none */
  selectedColumns: ReadonlyArray<string> | undefined;
  /** the indexes of the fields read before a write, `undefined` for a row with none */
  staleFields: ReadonlyArray<number> | undefined;
  /** how the row differs from a result kept to compare with, `undefined` outside a comparison */
  diff: RowDiff | undefined;
  onSelectCell: SelectCell<Row> | undefined;
  /** the row the side panel shows */
  shown: boolean;
  onShowRow: ShowRow<Row> | undefined;
}

function BodyRowInner<Row extends ResultRow>({
  row,
  start,
  columnsMeta,
  rowsAsArray,
  primaryKeys,
  onShowCellDetail,
  onCellContextMenu,
  selected,
  selectedColumns,
  staleFields,
  diff,
  onSelectCell,
  shown,
  onShowRow,
}: BodyRowProps<Row>): ReactElement {
  const original = row.original;
  const valueOf = (column: ColumnMeta): unknown =>
    columnValue(original, column, rowsAsArray);
  const removed = diff?.change === RowChange.Removed;

  return (
    <tr
      className="tg-row"
      // what `findCellElement` finds the row by
      data-row-id={row.id}
      data-selected={selected || undefined}
      data-change={
        diff && diff.change !== RowChange.Same ? diff.change : undefined
      }
      style={{ transform: `translateY(${start}px)` }}
    >
      {columnsMeta.map((column) => {
        const value = valueOf(column);
        const pinned = column.pinnedLeft !== null;
        const className = [
          'tg-cell',
          pinned && 'tg-pinned',
          column.numeric && 'tg-num',
        ]
          .filter(Boolean)
          .join(' ');

        // no value, so no detail modal and no context menu
        if (column.render) {
          return (
            <td
              key={column.id}
              className={className}
              style={{ width: column.width }}
            >
              {column.render(original)}
            </td>
          );
        }

        const cellSelected = selectedColumns?.includes(column.id) ?? false;
        const stale = staleFields?.includes(column.fieldIndex) ?? false;
        // a gesture on a cell out of the selection selects it alone first
        const selectAloneUnlessSelected = (): void => {
          if (onSelectCell && !selected && !cellSelected) {
            onSelectCell(row, column.id, PLAIN_CLICK);
          }
        };

        return (
          <td
            key={column.id}
            className={className}
            data-selected={cellSelected || undefined}
            data-last-pinned={column.isLastPinned || undefined}
            data-stale={stale || undefined}
            data-was={
              diff?.was?.has(column.fieldIndex)
                ? wasText(diff.was.get(column.fieldIndex), column.kind)
                : undefined
            }
            title={stale ? translate('table.cell.stale') : undefined}
            style={{
              width: column.width,
              left: column.pinnedLeft ?? undefined,
            }}
            onMouseDown={(event) => {
              // a modified click selects, never text up to the last click
              if (
                onSelectCell &&
                event.button === 0 &&
                (event.shiftKey || event.ctrlKey || event.metaKey)
              ) {
                event.preventDefault();
                window.getSelection()?.removeAllRanges();
              }
            }}
            onClick={(event) => {
              // the second click of a double click, a text highlighted in the cell, a link followed, the list of the keys opened: no selection
              if (
                !onSelectCell ||
                event.detail > 1 ||
                window.getSelection()?.toString() ||
                (event.target as Element).closest('a, .tg-in')
              ) {
                return;
              }

              onSelectCell(row, column.id, {
                toggle: event.ctrlKey || event.metaKey,
                extend: event.shiftKey,
              });
            }}
            onDoubleClick={() => {
              // the first click of the pair deselected the only selected cell: the detail opens on a selected one
              selectAloneUnlessSelected();
              onShowCellDetail(
                cellDetailOf(
                  row,
                  column,
                  columnsMeta,
                  rowsAsArray,
                  primaryKeys,
                  staleFields,
                  removed
                )
              );
            }}
            onContextMenu={(event) => {
              event.preventDefault();
              // as in a file manager, the menu acts on the selection, which then holds the cell
              selectAloneUnlessSelected();
              onCellContextMenu({
                ...menuTargetOf(
                  row,
                  column,
                  columnsMeta,
                  rowsAsArray,
                  primaryKeys,
                  staleFields,
                  removed
                ),
                x: event.clientX,
                y: event.clientY,
              });
            }}
          >
            <GridCell
              column={column}
              value={value}
              label={column.labelOf?.(original)}
            />
            {column.referencingKeys && column.origin && (
              <ReferencingKeysButton
                referencingKeys={column.referencingKeys}
                tableName={column.origin.table}
                value={value}
                valueOf={(name) => {
                  // a self-join holds two columns of this name: the cell's own is this one
                  if (name === column.origin?.column) {
                    return value;
                  }

                  const other = columnsMeta.find(
                    ({ origin }) =>
                      origin?.table === column.origin?.table &&
                      origin?.column === name
                  );

                  return other && valueOf(other);
                }}
              />
            )}
          </td>
        );
      })}

      {onShowRow && (
        <td className="tg-cell tg-eye">
          <button
            type="button"
            className="tg-eye-button"
            aria-pressed={shown}
            title={translate('table.rowDetail.toggle', { shown })}
            onClick={() => onShowRow(row)}
          >
            <EyeOutlined />
          </button>
        </td>
      )}
    </tr>
  );
}

// rows never change position in the virtual space while scrolling, so a row
// only re-renders when it mounts or when its data changes
const BodyRow = memo(
  BodyRowInner,
  (prevProps, nextProps) =>
    prevProps.row === nextProps.row &&
    prevProps.start === nextProps.start &&
    prevProps.columnsMeta === nextProps.columnsMeta &&
    prevProps.rowsAsArray === nextProps.rowsAsArray &&
    prevProps.primaryKeys === nextProps.primaryKeys &&
    prevProps.onShowCellDetail === nextProps.onShowCellDetail &&
    prevProps.onCellContextMenu === nextProps.onCellContextMenu &&
    prevProps.selected === nextProps.selected &&
    prevProps.selectedColumns === nextProps.selectedColumns &&
    prevProps.staleFields === nextProps.staleFields &&
    prevProps.diff === nextProps.diff &&
    prevProps.onSelectCell === nextProps.onSelectCell &&
    prevProps.shown === nextProps.shown &&
    prevProps.onShowRow === nextProps.onShowRow
) as typeof BodyRowInner;

// one React component per cell (measured free, 2026-08-18 benchmark): hosts
// the per-type rendering (Cell) and the future inline cell editor. Rule of
// thumb for cell content: React components are fine, per-cell antd
// components are not (antd Flex alone cost ~+120% per row mount)
const GridCell = memo(function GridCell({
  column,
  value,
  label,
}: {
  column: ColumnMeta;
  value: unknown;
  label: string | undefined;
}): ReactElement {
  return (
    <Cell
      kind={column.kind}
      value={value}
      label={label}
      link={
        column.hasForeignKey && column.origin ? (
          <ForeignKeyLink
            dialect={column.dialect}
            tableName={column.origin.table}
            columnName={column.origin.column}
            value={value}
          />
        ) : undefined
      }
    />
  );
});

// DESIGN.md: the grid sits flush at the region edge, with no frame of its own.
// Column heads are 11px caps over a base03 rule, rows are 26px,
// cells and rows are divided by base02 hairlines.
// A selected row or cell takes 70% of the selection fill over the background,
// the row under the cursor the fill itself:
// the stronger mark follows the pointer, and both keep the colours of their text.
// A selected cell is also framed in the text colour, which the hovered row's fill cannot hide.
type StyledProps = Parameters<typeof selection>[0];

// opaque: a pinned cell must hide the cells scrolling under it
const selectedBackground = (props: StyledProps): string =>
  `color-mix(in srgb, ${selection(props)} 70%, ${background(props)})`;

// the eye's button, and the padding of a cell around it
const EYE_WIDTH = `calc(${size.control} + ${space.sm})`;

// the grid scrolls itself, so its host has to bound its height
const Wrapper = styled.div`
  ${fill}
  position: relative;
  display: flex;
  flex-direction: column;
  background: ${background};
`;

// the .tg-* classes below style the virtualized body cells: they are plain
// DOM elements on purpose (see the performance note on TableGrid)
const ScrollContainer = styled.div`
  flex: 1;
  min-height: 0;
  overflow: auto;
  position: relative;
  scrollbar-width: thin;
  scrollbar-color: ${selection} ${background};
  font-variant-numeric: tabular-nums;

  .tg-row {
    display: flex;
    position: absolute;
    width: 100%;
    height: ${ROW_HEIGHT}px;
  }

  /* later than the rows, so over their pinned cells */
  .tg-pinned-rule {
    position: absolute;
    z-index: 1;
    width: 100%;
    border-top: 1px dashed ${commentForeground};
    pointer-events: none;
  }

  &:focus-visible {
    outline: 1px solid ${accent};
    outline-offset: -1px;
  }

  /* a comparison: a rule of its colour opens each row that differs, a frame marks a cell changed; the selection wins over both */
  :where(.tg-row[data-change]) > .tg-cell:first-child {
    box-shadow: inset 3px 0 0 var(--tg-change);
  }

  :where(.tg-row[data-change]) > .tg-cell[data-was]:first-child {
    box-shadow:
      inset 3px 0 0 var(--tg-change),
      inset 0 0 0 1px ${changedForeground};
  }

  .tg-row[data-change='changed'] {
    --tg-change: ${changedForeground};
  }

  .tg-row[data-change='added'] {
    --tg-change: ${insertedForeground};
  }

  .tg-row[data-change='removed'] {
    --tg-change: ${deletedForeground};
  }

  .tg-row[data-change='removed'] .tg-cell > * {
    color: ${commentForeground};
    text-decoration: line-through;
  }

  .tg-cell[data-was] {
    box-shadow: inset 0 0 0 1px ${changedForeground};
  }

  /* generated: a double click on the cell selects its value alone */
  .tg-cell[data-was]::before {
    content: attr(data-was);
    flex-shrink: 1;
    min-width: 0;
    overflow: hidden;
    margin-inline-end: ${space.sm};
    color: ${commentForeground};
    text-decoration: line-through;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* before the hover, which wins over it */
  .tg-row[data-selected] .tg-cell,
  .tg-cell[data-selected] {
    background: ${selectedBackground};
  }

  /* inset: a border would shift the cell's content */
  .tg-cell[data-selected] {
    box-shadow: inset 0 0 0 1px ${foreground};
  }

  /* the value and its links, not the cell, whose selection stays whole */
  .tg-cell[data-stale] > * {
    opacity: ${staleOpacity};
  }

  .tg-row:hover .tg-cell {
    background: ${selection};
  }

  .tg-cell {
    display: flex;
    align-items: center;
    overflow: hidden;
    flex-shrink: 0;
    box-sizing: border-box;
    padding: 0 ${space.md};
    font-size: ${fontSize.base};
    background: ${background};
    border-bottom: 1px solid ${selection};
    border-inline-end: 1px solid ${selection};
  }

  .tg-cell:last-child,
  .tg-cell:has(+ .tg-eye) {
    border-inline-end: none;
  }

  /* past the columns, or over them while they scroll: never out of view */
  .tg-eye {
    position: sticky;
    right: 0;
    z-index: 1;
    width: ${EYE_WIDTH};
    justify-content: center;
    padding: 0;
    border-inline-start: 1px solid ${selection};
  }

  .tg-eye-button {
    display: flex;
    align-items: center;
    justify-content: center;
    width: ${size.control};
    height: ${size.control};
    padding: 0;
    border: 0;
    background: none;
    color: ${commentForeground};
    cursor: pointer;

    &:hover {
      color: ${foreground};
    }

    &[aria-pressed='true'] {
      color: ${accent};
    }
  }

  ${writtenCellFlashStyle}

  .tg-num {
    justify-content: flex-end;
    text-align: right;
  }

  .tg-pinned {
    position: sticky;
    z-index: 1;
  }

  .tg-cell[data-last-pinned] {
    border-inline-end-color: ${commentForeground};
  }

  ${skeletonStyle}

  /* foreign key links (ForeignKeyLink) rendered next to the cell value */
  .tg-cell > a {
    margin-left: ${space.xs};
    flex-shrink: 0;
  }

  /* the rows pointing at this one (ReferencingKeysButton), after the value and its foreign key link, coloured as that link */
  .tg-cell > .tg-in {
    display: flex;
    flex-shrink: 0;
    margin: 0 0 0 ${space.xs};
    padding: 0;
    border: 0;
    background: none;
    color: ${supportForeground};
    cursor: pointer;

    &:hover {
      color: ${foreground};
    }
  }
`;

const StyledTable = styled.table`
  display: grid;
  min-width: 100%;
  border-collapse: collapse;
`;

const StyledThead = styled.thead`
  display: grid;
  position: sticky;
  top: 0;
  z-index: 2;
`;

// the rule under the column heads runs the whole width of the region, not
// only under the columns
const HeaderRow = styled.tr`
  display: flex;
  box-sizing: border-box;
  height: ${ROW_HEIGHT}px;
  background: ${background};
  border-bottom: 1px solid ${commentForeground};
`;

const HeaderCell = styled.th`
  display: flex;
  align-items: center;
  overflow: hidden;
  position: relative;
  flex-shrink: 0;
  box-sizing: border-box;
  padding: 0 ${space.md};
  font-size: ${fontSize.sm};
  font-weight: normal;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  text-align: left;
  white-space: nowrap;
  color: ${commentForeground};
  background: ${background};
  border-inline-end: 1px solid ${selection};

  &[data-last-pinned] {
    border-inline-end-color: ${commentForeground};
  }

  &[data-dragged] {
    opacity: ${staleOpacity};
  }
`;

// where a dragged head would land, over the heads and the rows; moved by `useColumnDrag`
const DropRule = styled.div`
  position: absolute;
  top: 0;
  bottom: 0;
  left: -1px;
  width: 2px;
  z-index: 4;
  pointer-events: none;
  background: ${accent};
`;

// the head of the eyes, so that the rule under the heads runs over them too
const EyeHeaderCell = styled.th`
  position: sticky;
  right: 0;
  z-index: 3;
  flex-shrink: 0;
  width: ${EYE_WIDTH};
  padding: 0;
  background: ${background};
  border-inline-start: 1px solid ${selection};
`;

// the whole head is the target, short of the resize handle; the sorted one reads as body text
const SortButton = styled.button`
  display: flex;
  flex: 1;
  align-items: center;
  gap: ${space.xs};
  min-width: 0;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  letter-spacing: inherit;
  text-transform: inherit;
  color: inherit;
  cursor: pointer;
  /* a Shift+click would otherwise select the text up to the last click */
  user-select: none;

  &:hover,
  &[data-sorted] {
    color: ${foreground};
  }
`;

const HeaderLabel = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
`;

// the rule between two column heads is what one grabs to resize: the zone is
// wider than the line it draws, and the line takes the accent under the cursor
const ResizeHandle = styled.div`
  position: absolute;
  top: 0;
  right: 0;
  height: 100%;
  width: ${space.sm};
  cursor: col-resize;
  user-select: none;
  touch-action: none;
  border-inline-end: 1px solid transparent;

  &:hover,
  &:active {
    border-inline-end-color: ${accent};
  }
`;

/** how many frames a row just inserted may take to mount: the cache and the scroll render it */
const MOUNT_FRAMES = 10;

/** Flashes the cells of a row once the virtualizer has mounted it. */
function flashRowOnceMounted(
  scrollElement: HTMLElement,
  rowId: string,
  frames = MOUNT_FRAMES
): void {
  const row = scrollElement.querySelector(
    `tr[data-row-id="${CSS.escape(rowId)}"]`
  );

  if (row) {
    row.querySelectorAll<HTMLElement>('.tg-cell').forEach(flashCell);
  } else if (frames > 0) {
    requestAnimationFrame(() =>
      flashRowOnceMounted(scrollElement, rowId, frames - 1)
    );
  }
}

const StyledTbody = styled.tbody`
  display: grid;
  position: relative;
`;

const EmptyWrapper = styled.div`
  padding: ${space.xl};
`;

export default TableGrid;
