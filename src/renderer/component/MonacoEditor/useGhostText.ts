import { useEffect } from 'react';
import { languages } from 'monaco-editor';
import type { DatabaseEngine } from '../../../sql/engine';
import { HistoryContinuation } from '../../../sql/history/HistoryContinuation';
import type {
  HistoryBlock,
  QueryHistoryContent,
} from '../../../sql/history/recordedStatement';
import {
  type StartingQueries,
  startingQueries,
  startingQueriesAfter,
} from '../../../sql/history/startingQueries';
import {
  splitStatements,
  statementAtOffset,
} from '../../../sql/splitStatements';
import { SQL_LANGUAGES } from './language';
import { getQueryPrefix, prefixedValue } from './queryPrefix';
import useQueryHistory, { useRecentRuns } from './useQueryHistory';

const NO_CONTINUATION = new HistoryContinuation({ runs: [], blocks: [] });

const NO_STARTING_QUERIES: StartingQueries = {
  queries: [],
  completeTyped: false,
};

function toContinuation(content: QueryHistoryContent): HistoryContinuation {
  return new HistoryContinuation(content);
}

function toBlocks({ blocks }: QueryHistoryContent): Array<HistoryBlock> {
  return blocks;
}

function toRecentContinuation(runs: Array<string>): HistoryContinuation {
  return new HistoryContinuation({ runs, blocks: [] });
}

/**
 * What the history ran after the statement the caret ends, shown past the caret: the first continuation that has one wins.
 * The starting queries the statement begins come before it, and on a blank line out of any statement alone.
 */
export function buildGhostTextProvider(
  engine: DatabaseEngine,
  continuations: ReadonlyArray<HistoryContinuation>,
  starters: StartingQueries = NO_STARTING_QUERIES
): languages.InlineCompletionsProvider {
  return {
    provideInlineCompletions(model, position) {
      // the table filter holds the body of a `WHERE`: its query starts with the prefix
      const prefix = getQueryPrefix(model);
      const content = prefixedValue(model);
      const caret = prefix.length + model.getOffsetAt(position);
      const statement = statementAtOffset(
        splitStatements(content, engine),
        caret
      );
      // only blanks and the `;` of the statement may follow the caret
      const endsStatement =
        statement !== undefined &&
        content.slice(caret, statement.end).replace(/;$/, '').trim() === '';
      const typed = endsStatement ? content.slice(statement.start, caret) : '';
      // a statement without its `;` goes on past its end
      const outOfStatement =
        statement === undefined ||
        caret < statement.start ||
        (caret > statement.end && statement.sql.endsWith(';'));
      const blankLine =
        model
          .getLineContent(position.lineNumber)
          .slice(0, position.column - 1)
          .trim() === '';
      let begun = endsStatement ? typed : null;

      if (outOfStatement) {
        begun = blankLine ? '' : null;
      }

      const texts =
        begun === null ? [] : startingQueriesAfter(starters, begun, engine);
      let text: string | null = null;

      for (const continuation of typed ? continuations : []) {
        text ??= continuation.after(typed, engine);
      }

      if (text !== null && !texts.includes(text)) {
        texts.push(text);
      }

      // Monaco shows a text on several lines only from the end of a line
      const endOfLine =
        position.column === model.getLineMaxColumn(position.lineNumber);

      return {
        items: texts
          .filter((shown) => !shown.includes('\n') || endOfLine)
          .map((shown) => ({
            insertText: shown,
            range: {
              startLineNumber: position.lineNumber,
              startColumn: position.column,
              endLineNumber: position.lineNumber,
              endColumn: position.column,
            },
          })),
      };
    },
    disposeInlineCompletions() {},
  };
}

/**
 * The ghost text: what the history of the database ran after what is typed.
 * `startingTable` proposes the queries that start on it, or on no table when `null`: none when `undefined`.
 */
export default function useGhostText(startingTable?: string | null): void {
  const continuation = useQueryHistory(toContinuation) ?? NO_CONTINUATION;
  const blocks = useQueryHistory(toBlocks);
  // rebuilt at each run, while the history is rebuilt only when it loads again
  const recent = useRecentRuns(toRecentContinuation);

  useEffect(() => {
    const continuations = recent ? [recent, continuation] : [continuation];
    const starters =
      startingTable === undefined
        ? NO_STARTING_QUERIES
        : startingQueries(startingTable, blocks ?? []);
    const providers = SQL_LANGUAGES.map(([engine, language]) =>
      languages.registerInlineCompletionsProvider(
        language,
        buildGhostTextProvider(engine, continuations, starters)
      )
    );

    return () => providers.forEach((provider) => provider.dispose());
  }, [recent, continuation, blocks, startingTable]);
}
