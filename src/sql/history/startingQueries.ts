import type { DatabaseEngine } from '../engine';
import { CODE_CHANNEL, getParser } from '../parser';
import { generateTableAlias } from '../tableName';
import { endOfPrefix } from './HistoryContinuation';
import { Clause, type HistoryBlock } from './recordedStatement';

const SELECT_ALL = 'SELECT *';

/** The queries the ghost text proposes on a blank statement, a `SELECT` on its own line and its `FROM` on the next. */
export interface StartingQueries {
  queries: ReadonlyArray<string>;
  /** whether they are kept, ahead of the history, while what is typed begins one */
  completeTyped: boolean;
}

/**
 * From a table: the select list the history runs most on that table alone, then `SELECT *`, both under its usual alias.
 * From no table: `SELECT *` and a bare `FROM`, on a blank statement alone, the history completing what is typed.
 */
export function startingQueries(
  table: string | null,
  blocks: ReadonlyArray<HistoryBlock>
): StartingQueries {
  if (table === null) {
    return { queries: [`${SELECT_ALL}\nFROM `], completeTyped: false };
  }

  const columns = blocks.find(
    (block) =>
      block.clause === Clause.Select &&
      block.shape !== SELECT_ALL &&
      Object.keys(block.aliases).length === 1 &&
      aliasIn(block, table) !== undefined
  );
  const from = blocks.find(
    (block) => block.clause === Clause.From && aliasIn(block, table)
  );
  const alias = (from && aliasIn(from, table)) ?? generateTableAlias(table, []);
  const selectAll = `${SELECT_ALL}\n${fromLine(table, alias)}`;

  if (columns === undefined) {
    return { queries: [selectAll], completeTyped: true };
  }

  return {
    queries: [
      `${columns.sql}\n${fromLine(table, aliasIn(columns, table) ?? alias)}`,
      selectAll,
    ],
    completeTyped: true,
  };
}

/** the rest of each starting query `typed` begins, a statement from its start to the caret */
export function startingQueriesAfter(
  { queries, completeTyped }: StartingQueries,
  typed: string,
  engine: DatabaseEngine
): Array<string> {
  // the comments above a statement are not part of the query it starts
  const start = getParser(engine)
    .getAllTokens(typed)
    .find((token) => token.channel === CODE_CHANNEL)?.start;

  if (start === undefined) {
    return [...queries];
  }

  const code = typed.slice(start);

  return (completeTyped ? queries : []).flatMap((starter) => {
    const end = endOfPrefix(starter, code);
    const rest = end === -1 ? '' : starter.slice(end);

    return rest.trim() === '' ? [] : [rest];
  });
}

/** the alias the block reads `table` under, `undefined` when it reads it under none or several */
function aliasIn(block: HistoryBlock, table: string): string | undefined {
  const aliases = Object.entries(block.aliases).filter(
    ([, read]) => read.toLowerCase() === table.toLowerCase()
  );

  return aliases.length === 1 ? aliases[0]?.[0] : undefined;
}

function fromLine(table: string, alias: string): string {
  return alias.toLowerCase() === table.toLowerCase()
    ? `FROM ${table}`
    : `FROM ${table} ${alias}`;
}
