import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  QueryClient,
  queryOptions,
  skipToken,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { Form, Splitter } from 'antd';
import {
  ActionFunctionArgs,
  LoaderFunctionArgs,
  useFetcher,
  useLoaderData,
  useParams,
} from 'react-router-dom';
import { styled } from 'styled-components';
import invariant from 'tiny-invariant';
import { getDisplayAfterByTable } from '../../configuration/appState';
import type { DisplayAfterByTable } from '../../configuration/columnOrder';
import { PANEL } from '../../configuration/panels';
import { useForeignKeysContext } from '../../contexts/ForeignKeysContext';
import { useTranslation } from '../../i18n';
import type { DatabaseEngine } from '../../sql/engine';
import { hasLimitClause } from '../../sql/hasLimitClause';
import { toRecordedStatement } from '../../sql/history/toRecordedStatement';
import { RunMode, toRunMode } from '../../sql/runMode';
import {
  type SqlStatement,
  splitStatements,
  statementAtOffset,
  statementIdentity,
} from '../../sql/splitStatements';
import { isSqlError } from '../../sql/sqlError';
import { tableKeysOf } from '../../sql/tableKeys';
import type { QueryResult } from '../../sql/types';
import type { CellDetail } from '../component/CellDetailModal';
import type { RawSqlEditorHandle } from '../component/MonacoEditor/RawSqlEditor';
import RawSqlResult, {
  type AnsweredOutcome,
  SqlActionReturnTypes,
  StatementOutcome,
  StatementRun,
} from '../component/Query/RawSqlResult/RowDataPacketResult';
import { patchRun } from '../component/Query/RawSqlResult/patchRun';
import { RunQueryButton } from '../component/Query/RunQueryButton';
import {
  Region,
  RegionBody,
  RegionGroup,
  RegionHeader,
  RegionMeta,
  RegionName,
} from '../component/Style/Region';
import { fill } from '../component/Style/fill';
import { invalidateWrittenTable } from '../component/writtenTable';
import { loadDialect, useDialect } from '../hooks/useDialect';
import { usePanelSize } from '../hooks/usePanelSize';
import { queryKeys } from '../queryKeys';

// antd's Form is a block between the region body and the editor
const FillForm = styled(Form)`
  ${fill}
`;

const RawSqlEditor = lazy(() =>
  import('../component/MonacoEditor/RawSqlEditor').then((module) => ({
    default: module.RawSqlEditor,
  }))
);

// const DEFAULT_VALUE = `SELECT *  FROM employees e WHERE e.gender = 'F' LIMIT 10;`;
function useSqlFileStorage(
  connectionSlug: string
): [string | null, (value: string) => void] {
  const [sqlQuery, setSqlQuery] = useState<string | null>(null);

  useEffect(() => {
    window.sqlFileStorage
      .loadLatest(connectionSlug)
      .then((v) => setSqlQuery(v ?? ''));
  }, [connectionSlug]);

  const saveValue = (value: string) => {
    window.sqlFileStorage.saveLatest(connectionSlug, value);
  };

  return [sqlQuery, saveValue];
}

async function runStatement(
  sql: string,
  engine: DatabaseEngine,
  database: string
): Promise<StatementOutcome> {
  const started = performance.now();
  let result: Awaited<QueryResult>;

  try {
    result = await window.sql.executeQuery(sql, true);
  } catch (error) {
    if (!isSqlError(error)) {
      throw error;
    }

    return { sql, error };
  }

  const durationMs = Math.round(performance.now() - started);
  const ranAt = Temporal.Now.instant();

  return {
    sql,
    result,
    hasLimit: hasLimitClause(sql, engine),
    durationMs,
    ranAt,
    tableKeys: await tableKeysOf(
      sql,
      engine,
      result[1],
      database,
      (table) => window.sql.getPrimaryKeyColumns(database, table),
      // asked at each run: a statement of the run may have created a view
      () => window.sql.listTables(database)
    ),
  };
}

/** a history this young is loaded again at each run: one run can reorder what the editor proposes */
const YOUNG_HISTORY_RUNS = 100;

/** past it the order moves little and loading costs more: one run in twenty loads it again */
const RUNS_BETWEEN_RELOADS = 20;

/** whether the editor loads the history again, now that it holds this many runs */
function isReloadDue(runs: number): boolean {
  return runs < YOUNG_HISTORY_RUNS || runs % RUNS_BETWEEN_RELOADS === 0;
}

/** what the editor suggests is learnt from here: a statement that ran, never one that failed */
async function recordInHistory(
  queryClient: QueryClient,
  connectionSlug: string,
  databaseName: string,
  sql: string,
  engine: DatabaseEngine
): Promise<void> {
  // nothing the history does can fail a statement that ran
  try {
    const statement = toRecordedStatement(sql, engine);

    if (statement) {
      const runs = await window.queryHistory.record(
        connectionSlug,
        databaseName,
        statement
      );

      const queryKey = queryKeys.queryHistory(connectionSlug, databaseName);
      const recentKey = queryKeys.recentRuns(connectionSlug, databaseName);

      if (isReloadDue(runs)) {
        // the load holds the texts recorded so far, not those recorded while it runs
        const loaded = new Set(
          queryClient.getQueryData<Array<string>>(recentKey)
        );

        // not awaited: the results wait for the write, not for the editor to load it again
        void queryClient
          .invalidateQueries({ queryKey })
          .then(() =>
            queryClient.setQueryData<Array<string>>(recentKey, (recent = []) =>
              recent.filter((text) => !loaded.has(text))
            )
          );
      } else {
        // the order waits for the next load, not the text: the ghost text proposes it at once
        queryClient.setQueryData<Array<string>>(recentKey, (recent = []) => [
          statement.sql,
          ...recent.filter((text) => text !== statement.sql),
        ]);
      }
    }
  } catch (error) {
    console.error('The statement was not recorded in the history', error);
  }
}

/** what the statements of the page answered: written by the action, never fetched, kept until the connection closes */
function sqlResultQuery(connectionSlug: string, databaseName: string) {
  return queryOptions<SqlActionReturnTypes>({
    queryKey: queryKeys.sqlResult(connectionSlug, databaseName),
    queryFn: skipToken,
    gcTime: Infinity,
  });
}

interface SqlLoaderData {
  /** the column order of the database's tables, which picks the label of a foreign key */
  displayAfterByTable: DisplayAfterByTable;
}

export async function loader({
  params,
}: LoaderFunctionArgs): Promise<SqlLoaderData> {
  const { connectionSlug, databaseName } = params;

  invariant(connectionSlug, 'Connection slug is required');
  invariant(databaseName, 'Database name is required');

  // read here: the configuration's context does not see the order the structure page writes
  const configuration = await window.config.getConfiguration();

  return {
    displayAfterByTable: getDisplayAfterByTable(
      configuration,
      connectionSlug,
      databaseName
    ),
  };
}

/** runs the editor's statements, and keeps what they answered for the next visit of the page */
export const action =
  (queryClient: QueryClient) =>
  async ({
    request,
    params,
  }: ActionFunctionArgs): Promise<SqlActionReturnTypes> => {
    const { connectionSlug, databaseName } = params;

    invariant(connectionSlug, 'Connection slug is required');
    invariant(databaseName, 'Database name is required');

    const { queryKey } = sqlResultQuery(connectionSlug, databaseName);
    const { statements, mode, ran } = await runEditor(
      queryClient,
      request,
      connectionSlug,
      databaseName
    );
    const result = {
      outcomes: keptOutcomes(
        statements,
        mode === RunMode.All
          ? ran
          : [...(queryClient.getQueryData(queryKey)?.outcomes ?? []), ...ran]
      ),
      failedStatement: ran.find(({ error }) => error)?.statement,
      runId: crypto.randomUUID(),
    };

    queryClient.setQueryData(queryKey, result);
    // a run asks its labels anew: one holding the same keys reuses their queries, which fetch nothing by themselves
    void queryClient.invalidateQueries({
      queryKey: queryKeys.databaseForeignKeyLabels(
        connectionSlug,
        databaseName
      ),
    });

    return result;
  };

/**
 * One outcome per statement the editor still holds, in its order: the last
 * of `outcomes` answering it. A statement edited is another statement.
 */
function keptOutcomes(
  statements: Array<SqlStatement>,
  outcomes: Array<StatementRun>
): Array<StatementRun> {
  const byStatement = new Map(
    outcomes.map((outcome) => [outcome.statement, outcome])
  );

  return statements.flatMap(
    (statement) =>
      byStatement.get(statementIdentity(statements, statement)) ?? []
  );
}

/** the outcome as it ran, its own kept outcome left out: one is kept in memory, not a chain of them */
function answered(run: StatementRun & { error?: undefined }): AnsweredOutcome {
  const {
    statement: _statement,
    runId: _runId,
    previous: _previous,
    ...outcome
  } = run;

  return outcome;
}

/** What one run of the editor sent, and what it answered. */
interface EditorRun {
  /** every statement of the editor, run or not */
  statements: Array<SqlStatement>;
  mode: RunMode | undefined;
  /** the outcome of each statement sent, until the first that failed */
  ran: Array<StatementRun>;
}

async function runEditor(
  queryClient: QueryClient,
  request: Request,
  connectionSlug: string,
  databaseName: string
): Promise<EditorRun> {
  const formData = await request.formData();
  const content = formData.get('raw');
  const mode = toRunMode(formData.get('mode'));
  const caretOffset = Number(formData.get('caretOffset'));
  // a statement run again from its result, wherever the caret is
  const named = formData.get('statement');

  invariant(typeof content === 'string', 'Query as string is required');

  const dialect = await loadDialect(connectionSlug);
  const statements = splitStatements(content, dialect.engine);
  const chosen =
    typeof named === 'string'
      ? statements.find(
          (statement) => statementIdentity(statements, statement) === named
        )
      : statementAtOffset(statements, caretOffset);
  const toRun = mode === RunMode.All ? statements : chosen ? [chosen] : [];
  const replaced = new Map(
    (
      queryClient.getQueryData(
        sqlResultQuery(connectionSlug, databaseName).queryKey
      )?.outcomes ?? []
    ).map((outcome) => [outcome.statement, outcome])
  );
  const ran: Array<StatementRun> = [];
  const answer = (statement: SqlStatement, outcome: StatementOutcome) => {
    const identity = statementIdentity(statements, statement);
    const before = replaced.get(identity);

    ran.push({
      ...outcome,
      statement: identity,
      runId: crypto.randomUUID(),
      previous: before && (before.error ? before.previous : answered(before)),
    });
  };

  if (toRun.length === 0) {
    return { statements, mode, ran };
  }

  const useDatabase = dialect.useDatabase?.(databaseName);

  if (useDatabase !== undefined) {
    try {
      await window.sql.executeQuery(useDatabase);
    } catch (error) {
      if (!isSqlError(error)) {
        throw error;
      }

      // shown in the tab of the first statement it kept from running
      answer(toRun[0], { sql: useDatabase, error });

      return { statements, mode, ran };
    }
  }

  for (const statement of toRun) {
    const { sql } = statement;
    const outcome = await runStatement(sql, dialect.engine, databaseName);

    answer(statement, outcome);

    // stop at the first error: what comes after it was written expecting the
    // statement that just failed to have run
    if (outcome.error) {
      break;
    }

    await recordInHistory(
      queryClient,
      connectionSlug,
      databaseName,
      sql,
      dialect.engine
    );
  }

  return { statements, mode, ran };
}

/** a page per connection: the form of another one starts from its own query */
export default function SqlPage() {
  const { connectionSlug } = useParams();

  return <ConnectionSqlPage key={connectionSlug} />;
}

function ConnectionSqlPage() {
  const { t } = useTranslation();
  const [form] = Form.useForm();
  const { connectionSlug, databaseName } = useParams();

  invariant(connectionSlug, 'Connection slug is required');
  invariant(databaseName, 'Database name is required');

  const { displayAfterByTable } = useLoaderData() as SqlLoaderData;
  const fetcher = useFetcher<SqlActionReturnTypes>();
  const queryClient = useQueryClient();
  const foreignKeys = useForeignKeysContext();
  const resultQuery = sqlResultQuery(connectionSlug, databaseName);
  const { data } = useQuery(resultQuery);
  const [sqlQuery, saveSqlQuery] = useSqlFileStorage(connectionSlug);
  const { panelProps, onResizeEnd } = usePanelSize(PANEL.SQL_EDITOR);
  const editorRef = useRef<RawSqlEditorHandle>(null);
  const { engine } = useDialect();
  const [statementCount, setStatementCount] = useState(0);
  const [caretStatement, setCaretStatement] = useState<string>();

  const { state } = fetcher;

  // Which statement to run is decided from the caret, which only the editor
  // knows about, so the whole content and the caret travel to the action.
  const run = (mode: RunMode, statement?: string): void => {
    const content: string = form.getFieldValue('raw') ?? '';

    saveSqlQuery(content);
    fetcher.submit(
      {
        raw: content,
        mode,
        caretOffset: String(editorRef.current?.getCaretOffset() ?? 0),
        ...(statement !== undefined && { statement }),
      },
      { method: 'post' }
    );
  };

  // patched in place, not run again: the value is the server's, and a statement may not be safe to repeat
  const onValueUpdated = (
    statement: number,
    { column, rowKey }: CellDetail,
    value: unknown
  ): void => {
    invariant(column.origin && rowKey, 'A written cell has a table and a key');

    const { origin } = column;

    queryClient.setQueryData(
      resultQuery.queryKey,
      (run) =>
        run &&
        patchRun(
          run,
          statement,
          databaseName,
          origin,
          rowKey,
          value,
          foreignKeys.getTablesReachedFrom(origin)
        )
    );
    invalidateWrittenTable(
      queryClient,
      connectionSlug,
      databaseName,
      origin.table
    );
    // the table page keeps its rows a while: it would show the value it read
    void queryClient.invalidateQueries({
      queryKey: queryKeys.everyTableRows(
        connectionSlug,
        databaseName,
        origin.table
      ),
    });
  };

  if (sqlQuery === null) {
    return null;
  }

  // the two regions share nothing but the bar of the splitter, which is the
  // rule between them
  return (
    <Splitter orientation="vertical" onResizeEnd={onResizeEnd}>
      <Splitter.Panel {...panelProps}>
        <Region>
          <RegionHeader>
            <RegionGroup>
              <RegionName>{t('rawSql.query.title')}</RegionName>
              {statementCount > 0 && (
                <RegionMeta>
                  {t('rawSql.query.statementCount', { count: statementCount })}
                </RegionMeta>
              )}
            </RegionGroup>

            <RunQueryButton
              disabled={state === 'submitting'}
              statementCount={statementCount}
              onRun={run}
            />
          </RegionHeader>

          <RegionBody>
            <FillForm form={form} initialValues={{ raw: sqlQuery }}>
              <Suspense fallback={<div />}>
                {/* `noStyle` renders the control alone: without it antd wraps the
                    editor in a few divs that would not pass the height down */}
                <Form.Item name="raw" valuePropName="defaultValue" noStyle>
                  <RawSqlEditor
                    autoFocus
                    engine={engine}
                    ref={editorRef}
                    style={{ height: '100%' }}
                    onStatementCountChange={setStatementCount}
                    onCaretStatementChange={setCaretStatement}
                    onSubmit={() => run(RunMode.Current)}
                  />
                </Form.Item>
              </Suspense>
            </FillForm>
          </RegionBody>
        </Region>
      </Splitter.Panel>

      <Splitter.Panel>
        <RawSqlResult
          data={data}
          submitting={state === 'submitting'}
          caretStatement={caretStatement}
          rowsAsArray
          displayAfterByTable={displayAfterByTable}
          onValueUpdated={onValueUpdated}
          onRerun={(statement) => run(RunMode.Current, statement)}
        />
      </Splitter.Panel>
    </Splitter>
  );
}
