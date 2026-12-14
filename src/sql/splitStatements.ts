import type { DatabaseEngine } from './engine';
import { CODE_CHANNEL, getParser } from './parser';

/** A statement of the editor, and where it sits in the content. */
export type SqlStatement = {
  /** the statement as written, its trailing `;` included when it has one */
  sql: string;
  /** offset of its first character in the content */
  start: number;
  /** offset just after its last character */
  end: number;
};

/**
 * Cut the content of the editor into the statements it holds.
 *
 * We lex, we never parse: `splitSQLByStatement` returns `null` as soon as the
 * input has a syntax error — `SELECT FROM t` included — while lexing always
 * answers, and a statement still being typed has to stay runnable. A `;` in a
 * string literal or in a comment is never a separator: the lexer reads either
 * as a single token.
 *
 * A segment holding nothing but comments and whitespace is not a statement,
 * so the trailing newline after the last `;` does not make one. A comment
 * sitting between two statements belongs to the one that follows it, so the
 * comment documenting a query is run — and highlighted — with it.
 */
export function splitStatements(
  content: string,
  engine: DatabaseEngine
): Array<SqlStatement> {
  const statements: Array<SqlStatement> = [];
  let segmentStart = 0;
  let hasCode = false;

  const closeSegment = (segmentEnd: number): void => {
    if (hasCode) {
      const segment = content.slice(segmentStart, segmentEnd);
      const sql = segment.trim();
      const start =
        segmentStart + (segment.length - segment.trimStart().length);

      statements.push({ sql, start, end: start + sql.length });
    }

    segmentStart = segmentEnd;
    hasCode = false;
  };

  for (const token of getParser(engine).getAllTokens(content)) {
    if (token.channel !== CODE_CHANNEL) {
      continue;
    }

    if (token.text === ';') {
      closeSegment(token.stop + 1);
    } else {
      hasCode = true;
    }
  }

  closeSegment(content.length);

  return statements;
}

/**
 * The statement the caret sits in.
 *
 * The caret is most often right after the `;` it has just typed, so anything
 * between two statements belongs to the one before it; anything before the
 * first statement — a header comment, an empty line — belongs to that first
 * one.
 */
export function statementAtOffset(
  statements: Array<SqlStatement>,
  offset: number
): SqlStatement | undefined {
  return (
    statements.findLast((statement) => statement.start <= offset) ??
    statements[0]
  );
}

/** the statement without the `;` that ends it: typing the next statement adds one to the last */
function textOf({ sql }: SqlStatement): string {
  return sql.endsWith(';') ? sql.slice(0, -1).trimEnd() : sql;
}

/**
 * What tells the result of one of `statements` from another's:
 * how many statements of the same text come before it, and its text.
 */
export function statementIdentity(
  statements: Array<SqlStatement>,
  statement: SqlStatement
): string {
  const text = textOf(statement);
  const occurrence = statements
    .slice(0, statements.indexOf(statement))
    .filter((before) => textOf(before) === text).length;

  return `${occurrence}:${text}`;
}
