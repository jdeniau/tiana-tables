import {
  type EntityContext,
  type ErrorListener,
  MySQL,
  PostgreSQL,
} from 'dt-sql-parser';
import { MySqlLexer } from 'dt-sql-parser/dist/lib/mysql/MySqlLexer';
import { PostgreSqlLexer } from 'dt-sql-parser/dist/lib/postgresql/PostgreSqlLexer';
import { DatabaseEngine } from '../engine';
import { isReservedKeyword } from '../keywords';

/** What the app asks of a grammar: the same four methods on every engine. */
export type SqlParser = Pick<
  MySQL,
  | 'getAllTokens'
  | 'getAllEntities'
  | 'validate'
  | 'getSuggestionAtCaretPosition'
>;

/** A listener that drops what it hears. */
const ignoreErrors: ErrorListener = () => {};

/** An ANTLR listener that drops the syntax errors, and computes no message. */
const ignoreSyntaxErrors = {
  syntaxError: () => {},
  reportAmbiguity: () => {},
  reportAttemptingFullContext: () => {},
  reportContextSensitivity: () => {},
};

/**
 * The grammars, made never to write to the console.
 *
 * Given no listener, dt-sql-parser leaves ANTLR's console one on the parser,
 * so `getAllEntities` logged every syntax error of a query being typed (DTStack/dt-sql-parser#431).
 * Its own listener cannot replace it: to name the expected tokens, it reparses around the error
 * with a parser of `createParser`, whose errors reparse in turn until the stack overflows
 * (`validate` on three MySQL statements, the last one unfinished). The lexers log nothing (measured).
 */
class QuietMySQL extends MySQL {
  createParser(input: string, errorListener?: ErrorListener) {
    const parser = super.createParser(input, errorListener ?? ignoreErrors);

    if (!errorListener) {
      parser.removeErrorListeners();
      parser.addErrorListener(ignoreSyntaxErrors);
    }

    return parser;
  }
}

class QuietPostgreSQL extends PostgreSQL {
  createParser(input: string, errorListener?: ErrorListener) {
    const parser = super.createParser(input, errorListener ?? ignoreErrors);

    if (!errorListener) {
      parser.removeErrorListeners();
      parser.addErrorListener(ignoreSyntaxErrors);
    }

    return parser;
  }
}

/**
 * One parser per engine, shared by the whole app.
 *
 * A parser holds no state between calls, but it does cache the parse tree of
 * the last input it saw, so sharing one instance between completion, syntax
 * validation and highlighting means they parse the editor content once.
 */
const postgreSql = new QuietPostgreSQL();

const PARSERS: Record<DatabaseEngine, SqlParser> = {
  [DatabaseEngine.MySQL]: new QuietMySQL(),
  [DatabaseEngine.PostgreSQL]: postgreSql,
  // dt-sql-parser has no SQLite: PostgreSQL's quotes names as it does, and completes its tables and columns
  [DatabaseEngine.SQLite]: postgreSql,
};

/** Whether the grammar is the engine's own, so that a syntax error it finds is one the server would report. */
const OWN_GRAMMAR: Readonly<Record<DatabaseEngine, boolean>> = {
  [DatabaseEngine.MySQL]: true,
  [DatabaseEngine.PostgreSQL]: true,
  [DatabaseEngine.SQLite]: false,
};

export function getParser(engine: DatabaseEngine): SqlParser {
  return PARSERS[engine];
}

export function reportsSyntaxErrors(engine: DatabaseEngine): boolean {
  return OWN_GRAMMAR[engine];
}

/** A token of the content, as `getAllTokens` hands it. */
export type SqlToken = ReturnType<SqlParser['getAllTokens']>[number];

/**
 * The channel the lexer puts SQL on. Whitespace and comments go to another
 * one, which is what tells a separator from a `;` written in a comment.
 */
export const CODE_CHANNEL = 0;

/** What a token of the content stands for, whatever the engine. */
export enum TokenKind {
  Keyword = 'keyword',
  /** a value written in the query: a string, a number, a bit or hex string */
  Literal = 'literal',
  Other = 'other',
}

/** A dollar-quoted string is three tokens on PostgreSQL, each one a literal. */
const POSTGRES_LITERAL_TYPES: ReadonlySet<number> = new Set([
  PostgreSqlLexer.StringConstant,
  PostgreSqlLexer.EscapeStringConstant,
  PostgreSqlLexer.UnicodeEscapeStringConstant,
  PostgreSqlLexer.BeginDollarStringConstant,
  PostgreSqlLexer.DollarText,
  PostgreSqlLexer.EndDollarStringConstant,
  PostgreSqlLexer.BinaryStringConstant,
  PostgreSqlLexer.HexadecimalStringConstant,
  PostgreSqlLexer.Integral,
  PostgreSqlLexer.Numeric,
]);

const LITERAL_TYPES: Record<DatabaseEngine, ReadonlySet<number>> = {
  [DatabaseEngine.MySQL]: new Set([
    MySqlLexer.STRING_LITERAL,
    MySqlLexer.START_NATIONAL_STRING_LITERAL,
    MySqlLexer.DECIMAL_LITERAL,
    MySqlLexer.ZERO_DECIMAL,
    MySqlLexer.ONE_DECIMAL,
    MySqlLexer.TWO_DECIMAL,
    MySqlLexer.THREE_DECIMAL,
    MySqlLexer.REAL_LITERAL,
    MySqlLexer.HEXADECIMAL_LITERAL,
    MySqlLexer.BIT_STRING,
  ]),
  [DatabaseEngine.PostgreSQL]: POSTGRES_LITERAL_TYPES,
  [DatabaseEngine.SQLite]: POSTGRES_LITERAL_TYPES,
};

export function tokenKind(engine: DatabaseEngine, token: SqlToken): TokenKind {
  // the MySQL lexer reads a backquoted name as a string literal
  if (token.text?.startsWith('`')) {
    return TokenKind.Other;
  }

  if (LITERAL_TYPES[engine].has(token.type)) {
    return TokenKind.Literal;
  }

  // the lexers' own keywords take in a column named `password` or `name`
  return isReservedKeyword(token.text ?? '')
    ? TokenKind.Keyword
    : TokenKind.Other;
}

/** an incomplete clause is a few tokens long, no need to trim further */
const MAX_TRIM_ATTEMPTS = 8;

/**
 * Collect the entities of a query, tolerating an unfinished tail.
 *
 * On a syntax error, ANTLR's recovery keeps some subtrees and drops others,
 * so `getAllEntities` may answer nothing while the user is still typing (`… WHERE x = `):
 * retry on shorter prefixes, dropping the trailing token each time, until one answers.
 * MySQL's keeps a closed subquery and drops the statement around it,
 * so `… (SELECT … FROM c) AND ` answers `c` alone, and the retry stops there (#366).
 *
 * Lexing never fails, which is what gives the cut points.
 */
export function collectEntities(
  parser: SqlParser,
  sql: string
): Array<EntityContext> {
  let candidate = sql;

  for (let attempt = 0; attempt <= MAX_TRIM_ATTEMPTS; attempt++) {
    const entities = parser.getAllEntities(candidate);

    if (entities?.length) {
      return entities;
    }

    const lastToken = parser
      .getAllTokens(candidate)
      .filter((token) => token.text?.trim())
      .at(-1);

    const shorter = lastToken ? candidate.slice(0, lastToken.start) : '';

    if (shorter.length >= candidate.length) {
      break;
    }

    candidate = shorter;

    if (!candidate.trim()) {
      break;
    }
  }

  return [];
}
