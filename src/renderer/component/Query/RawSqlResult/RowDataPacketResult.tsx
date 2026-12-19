import { ReactElement, RefObject, createRef, useMemo, useState } from 'react';
import { type Atom, createAtom, useSelector } from '@tanstack/react-store';
import type { RowSelectionState } from '@tanstack/react-table';
import { Empty } from 'antd';
import { styled } from 'styled-components';
import type { DisplayAfterByTable } from '../../../../configuration/columnOrder';
import { useDatabaseContext } from '../../../../contexts/DatabaseContext';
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
import {
  ComparisonCounts,
  ComparisonFoot,
  ComparisonTools,
} from './ResultComparison';
import {
  type Comparison,
  type ShownResult,
  rowsOf,
  shownResult,
} from './shownResult';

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
      /** when the server answered */
      ranAt: Temporal.Instant;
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
      ranAt?: undefined;
      tableKeys?: undefined;
      staleFields?: undefined;
    };

// unnamed until the server answers: `rowsAsArray` tells them apart by position
const PLACEHOLDER_FIELDS: Array<ResultField> = Array.from(
  { length: 5 },
  () => ({ name: '', origin: null, kind: FieldKind.Unknown })
);

/** The last outcome of one statement of the editor. */
export type StatementRun = StatementOutcome & {
  /** the statement it answers, by its `statementIdentity`: its tab, and how the caret finds it */
  statement: string;
  /** a new id each time the statement runs: a cell written patches its rows, which stay the same run */
  runId: string;
  /** what the statement last answered before this run, kept in memory to compare with */
  previous?: AnsweredOutcome;
};

/** An outcome the server answered without an error. */
export type AnsweredOutcome = Exclude<StatementOutcome, { error: SqlError }>;

export type SqlActionReturnTypes = {
  /** the outcome of each statement of the editor that ran, in the editor's order */
  outcomes: Array<StatementRun>;
  /** the statement this run of the editor stopped at, by its `statementIdentity`: its tab opens first */
  failedStatement?: string;
  /** a new id for each run of the editor */
  runId: string;
};

type Props = {
  rowsAsArray: boolean;
  /** what the statements answered, kept by the page across visits */
  data: SqlActionReturnTypes | undefined;
  /** a run is on its way */
  submitting: boolean;
  /** the `statementIdentity` of the statement the caret is in: its result is shown as the caret reaches it, and once a run answers */
  caretStatement?: string;
  /** the column order of the database's tables, which picks the label of a foreign key; no label without it */
  displayAfterByTable?: DisplayAfterByTable;
  /** writes into the run what a cell of a statement's result holds once written; without it the grid keeps showing what ran */
  onValueUpdated?: (
    statement: number,
    detail: CellDetail,
    value: unknown
  ) => void;
  /** runs one statement again, by its `statementIdentity`, wherever the caret is */
  onRerun?: (statement: string) => void;
};

enum View {
  Data = 'data',
  Chart = 'chart',
}

const NO_OUTCOMES: Array<StatementRun> = [];

const NO_SELECTION = createAtom<RowSelectionState>({});

const NO_CURSOR_ATOM = createAtom<RowCursor>(NO_CURSOR);

const PANEL_CLOSED = createAtom(false);

const NO_ROWS: Array<never> = [];

const NO_FIELDS: Array<ResultField> = [];

/** a page of rows scrolled back to within it asks nothing again: a run asks every label anew (the page's action) */
const LABELS_STALE_TIME = 10 * 60 * 1000;

/** The rows selected in the result of one run of a statement. */
interface StatementSelection {
  atom: Atom<RowSelectionState>;
  /** where the next gestures start from */
  cursor: Atom<RowCursor>;
  /** whether the side panel shows the lead */
  panelOpen: Atom<boolean>;
  /** the grid of the result, whose modal and menu the side panel opens */
  grid: RefObject<TableGridHandle | null>;
}

/** nothing selected in the grid `grid` */
function emptySelection(
  grid = createRef<TableGridHandle>()
): StatementSelection {
  return {
    atom: createAtom<RowSelectionState>({}),
    cursor: createAtom<RowCursor>(NO_CURSOR),
    panelOpen: createAtom(false),
    grid,
  };
}

/** The selection of each result by its `runId`: a statement run again starts with nothing selected, the others keep theirs. */
function selectionsOf(
  outcomes: Array<StatementRun>,
  previous: Record<string, StatementSelection>
): Record<string, StatementSelection> {
  return Object.fromEntries(
    outcomes.map(({ runId }) => [runId, previous[runId] ?? emptySelection()])
  );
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
  shown,
  comparison,
  view,
  rowsAsArray,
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
  /** the rows the grid shows, `null` for an outcome without rows */
  shown: ShownResult | null;
  comparison: Comparison | undefined;
  view: View;
  rowsAsArray: boolean;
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

  if (rows && shown) {
    return (
      <>
        <Pane $active={view === View.Data}>
          <TableGrid
            // the grid binds its selection once, and keeps it by position: other rows start a grid anew
            key={comparison ? `compared/${comparison.onlyChanges}` : 'as-ran'}
            result={shown.rows}
            rowDiffs={shown.rowDiffs}
            fields={fields}
            rowsAsArray={rowsAsArray}
            selectionAtom={selectionAtom}
            onCopied={onCopied}
            cursorAtom={cursorAtom}
            panelOpenAtom={panelOpenAtom}
            labels={labels}
            onRowsShown={onRowsShown}
            tableKeys={outcome.tableKeys}
            staleFields={shown.staleFields}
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
 * statements that answered as a strip, what the active one answered in
 * numbers, and the Data / Chart switch. The body shows the active statement.
 */
export default function RawSqlResult({
  data,
  submitting,
  caretStatement,
  rowsAsArray = false,
  displayAfterByTable,
  onValueUpdated,
  onRerun,
}: Props) {
  const { t } = useTranslation();
  const { database } = useDatabaseContext();
  const outcomes = data?.outcomes ?? NO_OUTCOMES;

  // the tab picked, or the failure of the run that answered; `null` shows the caret's
  const [chosen, setChosen] = useState(data?.failedStatement ?? null);
  const [view, setView] = useState<View>(View.Data);
  const [selections, setSelections] = useState(() =>
    selectionsOf(outcomes, {})
  );
  const [answeredRun, setAnsweredRun] = useState(data?.runId);
  const [reachedStatement, setReachedStatement] = useState(caretStatement);
  // by `statementIdentity`: a statement run again stays compared
  const [comparisons, setComparisons] = useState<
    Readonly<Record<string, Comparison>>
  >({});

  // built in this render: the panes read the selection of a result run again at once
  const known = outcomes.some(({ runId }) => !(runId in selections))
    ? selectionsOf(outcomes, selections)
    : selections;

  if (known !== selections) {
    setSelections(known);
  }

  const indexOf = (statement: string | null | undefined) =>
    outcomes.findIndex((one) => one.statement === statement);
  const chosenIndex = indexOf(chosen);
  const caretIndex = indexOf(caretStatement);
  const active =
    chosenIndex >= 0 ? chosenIndex : caretIndex >= 0 ? caretIndex : 0;
  const outcome = outcomes.at(active);

  if (answeredRun !== data?.runId) {
    setAnsweredRun(data?.runId);
    setChosen(data?.failedStatement ?? null);
  }

  if (reachedStatement !== caretStatement) {
    setReachedStatement(caretStatement);
    // the caret on a statement without a result leaves the tab shown as it is
    setChosen(
      (caretIndex >= 0 ? outcomes[caretIndex] : outcome)?.statement ?? null
    );
  }

  // the compiler rebuilds a `.map()` of `outcomes` on every render: each grid would redraw every row
  const shownResults = useMemo(
    () =>
      outcomes.map((one) =>
        shownResult(
          one,
          comparisons[one.statement] ?? null,
          rowsAsArray,
          database
        )
      ),
    [outcomes, comparisons, rowsAsArray, database]
  );
  const shown = shownResults.at(active) ?? null;
  const comparison = (outcome && comparisons[outcome.statement]) ?? null;
  const keptAt =
    outcome?.previous && rowsOf(outcome.previous)
      ? outcome.previous.ranAt
      : undefined;

  const compare = (next: Comparison | null) => {
    if (!outcome) {
      return;
    }

    const { statement } = outcome;

    setComparisons(
      next
        ? { ...comparisons, [statement]: next }
        : Object.fromEntries(
            Object.entries(comparisons).filter(([one]) => one !== statement)
          )
    );
    // a selection is kept by position, which the rows shown no longer hold
    setSelections({
      ...known,
      [outcome.runId]: emptySelection(known[outcome.runId].grid),
    });
  };

  const selection = outcome && known[outcome.runId];
  const rows = shown?.rows ?? null;
  const fields = outcome?.result?.[1] ?? NO_FIELDS;
  const ranRows = outcome ? rowsOf(outcome) : null;

  const { pages, onRowsShown } = useSeenPages(
    outcome && rows ? outcome.runId : null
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
        isTabular: ranRows !== null,
        hasLimit: outcome.hasLimit ?? false,
        rowCount: ranRows?.length ?? 0,
        fields: outcome.result?.[1] ?? [],
      })
    : null;
  const shownView = unavailable === null ? view : View.Data;

  const [lastCopy, onCopied] = useLastCopy();

  const selectedCount = useSelector(
    selection?.atom ?? NO_SELECTION,
    (selection) => Object.keys(selection).length
  );

  const meta = lastCopy
    ? copiedText(lastCopy, t)
    : outcome && outcome.durationMs !== undefined
      ? ranRows
        ? selectedCount > 0
          ? t('rawSql.result.meta.selectedRows', {
              selected: selectedCount,
              count: ranRows.length,
              ms: outcome.durationMs,
            })
          : t('rawSql.result.meta.rows', {
              count: ranRows.length,
              ms: outcome.durationMs,
            })
        : t('rawSql.result.meta.duration', { ms: outcome.durationMs })
      : null;

  let body: ReactElement;

  if (!submitting && data && outcomes.length === 0) {
    body = (
      <Centered>
        <Empty description={t('rawSql.result.noStatement')} />
      </Centered>
    );
  } else {
    body = (
      <>
        {outcomes.map((one, index) => (
          // keyed by its run: a statement run again remounts its grid alone
          <Pane key={one.runId} $active={!submitting && index === active}>
            <OutcomePane
              outcome={one}
              shown={shownResults[index]}
              comparison={comparisons[one.statement]}
              view={shownView}
              rowsAsArray={rowsAsArray}
              selectionAtom={known[one.runId].atom}
              cursorAtom={known[one.runId].cursor}
              panelOpenAtom={known[one.runId].panelOpen}
              gridRef={known[one.runId].grid}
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
        {submitting && (
          <Pane $active>
            <TableGrid
              loading
              rowsAsArray
              fields={PLACEHOLDER_FIELDS}
              result={null}
            />
          </Pane>
        )}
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
      staleFields={shown?.staleFields}
      selectionAtom={selection?.atom ?? NO_SELECTION}
      cursorAtom={selection?.cursor ?? NO_CURSOR_ATOM}
      panelOpenAtom={selection?.panelOpen ?? PANEL_CLOSED}
      gridRef={selection?.grid}
    >
      <Region>
        <RegionHeader>
          <RegionGroup>
            <RegionName>{t('rawSql.result.title')}</RegionName>
            {outcomes.length > 1 && (
              <StatementTabStrip>
                {outcomes.map((one, index) => (
                  <TabStripItem
                    key={one.statement}
                    active={index === active}
                    failed={one.error !== undefined}
                    title={one.sql}
                    onClick={() => setChosen(one.statement)}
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
              {shownView === View.Data && shown?.diff && keptAt && (
                <ComparisonCounts diff={shown.diff} keptAt={keptAt} />
              )}
              {shownView === View.Data && rows && (
                <ComparisonTools
                  comparison={comparison}
                  keptAt={keptAt}
                  onRerun={onRerun && (() => onRerun(outcome.statement))}
                  onChange={compare}
                />
              )}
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
        {!submitting &&
          shownView === View.Data &&
          comparison &&
          shown &&
          keptAt &&
          shown.diff !== undefined && (
            <ComparisonFoot
              diff={shown.diff}
              keptAt={keptAt}
              hasLimit={outcome?.hasLimit ?? false}
              shownCount={shown.rows.length}
            />
          )}
      </Region>
    </WithRowDetailPanel>
  );
}
