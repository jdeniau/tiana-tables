import { ReactElement, RefObject, createRef, useState } from 'react';
import { type Atom, createAtom, useSelector } from '@tanstack/react-store';
import type { RowSelectionState } from '@tanstack/react-table';
import { Empty } from 'antd';
import { styled } from 'styled-components';
import type { DisplayAfterByTable } from '../../../../configuration/columnOrder';
import { useTranslation } from '../../../../i18n';
import { FieldKind, type ResultField } from '../../../../sql/resultField';
import type { SqlError } from '../../../../sql/sqlError';
import type { TableKeys } from '../../../../sql/tableKeys';
import { QueryResult, isWriteResult } from '../../../../sql/types';
import { space } from '../../../theme';
import type { CellDetail } from '../../CellDetailModal';
import ChartPanel from '../../Chart/ChartPanel';
import { chartUnavailableReason } from '../../Chart/chartConfig';
import DateDisplaySwitch from '../../DateDisplaySwitch';
import { WithRowDetailPanel } from '../../RowDetailPanel/RowDetailPanel';
import {
  Centered,
  Region,
  RegionBody,
  RegionGroup,
  RegionHeader,
  RegionMeta,
  RegionName,
  RegionTools,
  SelectionRegionMeta,
} from '../../Style/Region';
import { RegionSegmented } from '../../Style/RegionSegmented';
import { TabStrip, TabStripItem } from '../../Style/TabStrip';
import { fill } from '../../Style/fill';
import TableGrid, {
  type StaleFields,
  type TableGridHandle,
} from '../../TableGrid';
import { NO_CURSOR, type RowCursor } from '../../gridSelectionGesture';
import {
  type LabelsByColumn,
  useForeignKeyLabels,
  useSeenPages,
} from '../../useForeignKeyLabels';
import { type GridCopied, copiedText } from '../../useGridCopy';
import { useLastCopy } from '../../useLastCopy';
import SqlErrorComponent from '../SqlErrorComponent';

/** What one statement of the editor answered with. */
export type StatementOutcome =
  | {
      sql: string;
      result: Awaited<QueryResult>;
      /**
       * Whether the statement carries a `LIMIT`. Read where the query text is,
       * so the result panel can tell a complete result set from a truncated
       * one without having to hold on to the SQL.
       */
      hasLimit: boolean;
      /** how long the server took to answer */
      durationMs: number;
      /** how the cells of each table it reads reach their row, none for a write */
      tableKeys: TableKeys;
      /** the fields a cell written since the run may have changed, by row */
      staleFields?: StaleFields;
      error?: undefined;
    }
  | {
      sql: string;
      error: SqlError;
      result?: undefined;
      hasLimit?: undefined;
      durationMs?: undefined;
      tableKeys?: undefined;
      staleFields?: undefined;
    };

// unnamed until the server answers: `rowsAsArray` tells them apart by position
const PLACEHOLDER_FIELDS: Array<ResultField> = Array.from(
  { length: 5 },
  () => ({ name: '', origin: null, kind: FieldKind.Unknown })
);

export type SqlActionReturnTypes = {
  outcomes: Array<StatementOutcome>;
  /** a new id for each run: a cell written patches the rows of a run, which stays the same run */
  runId: string;
};

type Props = {
  rowsAsArray: boolean;
  /** the last run, kept by the page across visits */
  data: SqlActionReturnTypes | undefined;
  /** a run is on its way */
  submitting: boolean;
  /** the column order of the database's tables, which picks the label of a foreign key; no label without it */
  displayAfterByTable?: DisplayAfterByTable;
  /** writes into the run what a cell of a statement's result holds once written; without it the grid keeps showing what ran */
  onValueUpdated?: (
    statement: number,
    detail: CellDetail,
    value: unknown
  ) => void;
};

enum View {
  Data = 'data',
  Chart = 'chart',
}

const NO_OUTCOMES: Array<StatementOutcome> = [];

const NO_SELECTION = createAtom<RowSelectionState>({});

const NO_CURSOR_ATOM = createAtom<RowCursor>(NO_CURSOR);

const PANEL_CLOSED = createAtom(false);

const NO_ROWS: Array<never> = [];

const NO_FIELDS: Array<ResultField> = [];

/** a page of rows scrolled back to within it asks nothing again: a run asks every label anew (the page's action) */
const LABELS_STALE_TIME = 10 * 60 * 1000;

/** The rows selected in each result of one execution of the editor. */
interface ExecutionSelections {
  /** the run of that execution */
  runId: string | undefined;
  /** a new number for each execution: as their key, it remounts the grids, which keep their atom for life */
  gridKey: number;
  /** one per result, by position */
  atoms: Array<Atom<RowSelectionState>>;
  /** where the next gestures start from, one per result */
  cursors: Array<Atom<RowCursor>>;
  /** whether the side panel shows the lead, one per result */
  panelsOpen: Array<Atom<boolean>>;
  /** the grid of each result, whose modal and menu the side panel opens */
  grids: Array<RefObject<TableGridHandle | null>>;
}

/** Nothing selected yet in the results of a new execution. */
function emptySelections(
  data: SqlActionReturnTypes | undefined,
  gridKey: number
): ExecutionSelections {
  const outcomes = data?.outcomes ?? NO_OUTCOMES;

  return {
    runId: data?.runId,
    gridKey,
    atoms: outcomes.map(() => createAtom<RowSelectionState>({})),
    cursors: outcomes.map(() => createAtom<RowCursor>(NO_CURSOR)),
    panelsOpen: outcomes.map(() => createAtom(false)),
    grids: outcomes.map(() => createRef<TableGridHandle>()),
  };
}

/** how much of a statement a tab label shows before eliding it */
const LABEL_LENGTH = 40;

/** the statement on one line, short enough to sit in a tab */
function statementSummary(sql: string): string {
  const oneLine = sql.replace(/\s+/g, ' ').trim();

  return oneLine.length > LABEL_LENGTH
    ? `${oneLine.slice(0, LABEL_LENGTH)}…`
    : oneLine;
}

/** the tabular part of an outcome, when it has one */
function rowsOf(outcome: StatementOutcome) {
  const first = outcome.result?.[0];

  return first && !isWriteResult(first) ? first : null;
}

/**
 * Every pane stays mounted, so `TableGrid`'s virtualization state and the
 * chart's axis selection survive switching statements or views; only the
 * active one is displayed.
 */
const Pane = styled.div<{ $active: boolean }>`
  ${fill}
  display: ${({ $active }) => ($active ? 'flex' : 'none')};
  flex-direction: column;
`;

/** the hard right gutter: the run can never touch the row count */
const StatementTabStrip = styled(TabStrip)`
  margin-inline-end: ${space.xl};
`;

const Written = styled.div`
  padding: ${space.md};
`;

function OutcomePane({
  outcome,
  view,
  rowsAsArray,
  gridKey,
  selectionAtom,
  cursorAtom,
  panelOpenAtom,
  gridRef,
  onCopied,
  labels,
  onRowsShown,
  onValueUpdated,
}: {
  outcome: StatementOutcome;
  view: View;
  rowsAsArray: boolean;
  gridKey: number;
  selectionAtom: Atom<RowSelectionState>;
  cursorAtom: Atom<RowCursor>;
  panelOpenAtom: Atom<boolean>;
  gridRef: RefObject<TableGridHandle | null>;
  onCopied: (copied: GridCopied) => void;
  /** the labels of the active statement's foreign keys, absent on the others */
  labels: LabelsByColumn | undefined;
  onRowsShown: ((first: number, last: number) => void) | undefined;
  onValueUpdated: ((detail: CellDetail, value: unknown) => void) | undefined;
}): ReactElement {
  const { t } = useTranslation();
  const { result, error } = outcome;

  if (error) {
    return <SqlErrorComponent error={error} />;
  }

  const rows = rowsOf(outcome);
  const fields = result[1] ?? [];

  if (rows) {
    return (
      <>
        <Pane $active={view === View.Data}>
          <TableGrid
            key={gridKey}
            result={rows}
            fields={fields}
            rowsAsArray={rowsAsArray}
            selectionAtom={selectionAtom}
            onCopied={onCopied}
            cursorAtom={cursorAtom}
            panelOpenAtom={panelOpenAtom}
            labels={labels}
            onRowsShown={onRowsShown}
            tableKeys={outcome.tableKeys}
            staleFields={outcome.staleFields}
            onValueUpdated={onValueUpdated}
            ref={gridRef}
          />
        </Pane>
        <Pane $active={view === View.Chart}>
          <ChartPanel result={rows} fields={fields} rowsAsArray={rowsAsArray} />
        </Pane>
      </>
    );
  }

  const written = result[0];

  if (isWriteResult(written)) {
    return (
      <Written>
        <div>
          {t('rawSql.result.affectedRows')} {written.affectedRows}
        </div>
        {written.insertId !== null && (
          <div>
            {t('rawSql.result.insertId')} {written.insertId}
          </div>
        )}
      </Written>
    );
  }

  // TODO handle all other types of query result
  return <></>;
}

/**
 * The result region of the SQL page: one header row holding the name, the
 * statements of the last run as a strip, what the active one answered in
 * numbers, and the Data / Chart switch. The body shows the active statement.
 */
export default function RawSqlResult({
  data,
  submitting,
  rowsAsArray = false,
  displayAfterByTable,
  onValueUpdated,
}: Props) {
  const { t } = useTranslation();
  const outcomes = data?.outcomes ?? NO_OUTCOMES;

  // `null` until the user picks one: a new run, with other statements, must
  // not keep pointing at a tab that no longer exists
  const [chosen, setChosen] = useState<number | null>(null);
  const [view, setView] = useState<View>(View.Data);

  // a result is selected by position, which means nothing in the next run
  const [selections, setSelections] = useState(() => emptySelections(data, 0));

  if (selections.runId !== data?.runId) {
    setSelections(emptySelections(data, selections.gridKey + 1));
    setChosen(null);
  }

  // A run stops at the first error, so a failed statement is always the last
  // one — and the one worth reading first.
  const failedIndex = outcomes.findIndex(({ error }) => error);
  const active = chosen ?? Math.max(failedIndex, 0);
  const outcome = outcomes[active];
  const rows = outcome ? rowsOf(outcome) : null;
  const fields = outcome?.result?.[1] ?? NO_FIELDS;

  const { pages, onRowsShown } = useSeenPages(
    rows && `${data?.runId}/${active}`
  );
  const labels = useForeignKeyLabels(
    rows,
    fields,
    rowsAsArray,
    displayAfterByTable,
    { pages, staleTime: LABELS_STALE_TIME }
  );

  const unavailable = outcome
    ? chartUnavailableReason({
        isTabular: rows !== null,
        hasLimit: outcome.hasLimit ?? false,
        rowCount: rows?.length ?? 0,
        fields: outcome.result?.[1] ?? [],
      })
    : null;
  const shownView = unavailable === null ? view : View.Data;

  const [lastCopy, onCopied] = useLastCopy();

  const selectedCount = useSelector(
    selections.atoms[active] ?? NO_SELECTION,
    (selection) => Object.keys(selection).length
  );

  const meta = lastCopy
    ? copiedText(lastCopy, t)
    : outcome && outcome.durationMs !== undefined
      ? rows
        ? selectedCount > 0
          ? t('rawSql.result.meta.selectedRows', {
              selected: selectedCount,
              count: rows.length,
              ms: outcome.durationMs,
            })
          : t('rawSql.result.meta.rows', {
              count: rows.length,
              ms: outcome.durationMs,
            })
        : t('rawSql.result.meta.duration', { ms: outcome.durationMs })
      : null;

  let body: ReactElement | null = null;

  if (submitting) {
    body = (
      <TableGrid
        loading
        rowsAsArray
        fields={PLACEHOLDER_FIELDS}
        result={null}
      />
    );
  } else if (data && outcomes.length === 0) {
    body = (
      <Centered>
        <Empty description={t('rawSql.result.noStatement')} />
      </Centered>
    );
  } else if (data) {
    body = (
      <>
        {outcomes.map((one, index) => (
          <Pane key={index} $active={index === active}>
            <OutcomePane
              outcome={one}
              view={shownView}
              rowsAsArray={rowsAsArray}
              gridKey={selections.gridKey}
              selectionAtom={selections.atoms[index]}
              cursorAtom={selections.cursors[index]}
              panelOpenAtom={selections.panelsOpen[index]}
              gridRef={selections.grids[index]}
              onCopied={onCopied}
              labels={index === active ? labels : undefined}
              onRowsShown={index === active ? onRowsShown : undefined}
              onValueUpdated={
                onValueUpdated &&
                ((detail, value) => onValueUpdated(index, detail, value))
              }
            />
          </Pane>
        ))}
      </>
    );
  }

  // always the same tree, or a switch of view or statement would remount every grid
  return (
    <WithRowDetailPanel
      rows={(!submitting && shownView === View.Data && rows) || NO_ROWS}
      fields={fields}
      rowsAsArray={rowsAsArray}
      labels={labels}
      staleFields={outcome?.staleFields}
      selectionAtom={selections.atoms[active] ?? NO_SELECTION}
      cursorAtom={selections.cursors[active] ?? NO_CURSOR_ATOM}
      panelOpenAtom={selections.panelsOpen[active] ?? PANEL_CLOSED}
      gridRef={selections.grids[active]}
    >
      <Region>
        <RegionHeader>
          <RegionGroup>
            <RegionName>{t('rawSql.result.title')}</RegionName>
            {outcomes.length > 1 && (
              <StatementTabStrip>
                {outcomes.map((one, index) => (
                  <TabStripItem
                    key={index}
                    active={index === active}
                    failed={one.error !== undefined}
                    title={one.sql}
                    onClick={() => setChosen(index)}
                  >
                    {statementSummary(one.sql)}
                  </TabStripItem>
                ))}
              </StatementTabStrip>
            )}
          </RegionGroup>

          {outcome && !outcome.error && (
            <RegionTools>
              {meta &&
                (selectedCount > 0 || lastCopy ? (
                  <SelectionRegionMeta>{meta}</SelectionRegionMeta>
                ) : (
                  <RegionMeta>{meta}</RegionMeta>
                ))}
              {rows && <DateDisplaySwitch fields={outcome.result?.[1] ?? []} />}
              {rows && (
                <RegionSegmented<View>
                  value={shownView}
                  onChange={setView}
                  options={[
                    { label: t('chart.tab.data'), value: View.Data },
                    {
                      label: t('chart.tab.chart'),
                      value: View.Chart,
                      // The option stays in place when it cannot be used: an
                      // absent option is a mystery, a greyed one that says why
                      // on hover is not.
                      disabled: unavailable !== null,
                      tooltip: unavailable
                        ? t('chart.unavailable', { reason: unavailable })
                        : undefined,
                    },
                  ]}
                />
              )}
            </RegionTools>
          )}
        </RegionHeader>

        <RegionBody>{body}</RegionBody>
      </Region>
    </WithRowDetailPanel>
  );
}
