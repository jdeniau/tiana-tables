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

/** What the app asks of a grammar: the same methods on every engine. */
export type SqlParser = Pick<
  MySQL,
  | 'createLexer'
  | 'getAllTokens'
  | 'getAllEntities'
  | 'validate'
  | 'getSuggestionAtCaretPosition'
>;

/** A listener that drops what it hears. */
const ignoreErrors: ErrorListener = () => {};

/** Syntax errors heard by the parsers built with no listener, as `getAllEntities` builds them. */
let syntaxErrorsHeard = 0;

/** An ANTLR listener that counts the syntax errors, and computes no message. */
const countSyntaxErrors = {
  syntaxError: () => {
    syntaxErrorsHeard++;
  },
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
      parser.addErrorListener(countSyntaxErrors);
    }

    return parser;
  }
}

class QuietPostgreSQL extends PostgreSQL {
  createParser(input: string, errorListener?: ErrorListener) {
    const parser = super.createParser(input, errorListener ?? ignoreErrors);

    if (!errorListener) {
      parser.removeErrorListeners();
      parser.addErrorListener(countSyntaxErrors);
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

/** The tokens of `sql` that hold code, from the lexer alone: `getAllTokens` parses too, naming the expected tokens of every error. */
export function codeTokens(parser: SqlParser, sql: string): Array<SqlToken> {
  return parser
    .createLexer(sql, ignoreErrors)
    .getAllTokens()
    .filter((token) => token.channel === CODE_CHANNEL);
}

/** an incomplete clause is a few tokens long, no need to trim further */
const MAX_TRIM_ATTEMPTS = 8;

/**
 * Collect the entities of a query, tolerating an unfinished tail.
 *
 * On a syntax error, ANTLR's recovery keeps some subtrees and drops others:
 * MySQL's keeps a closed subquery and drops the statement around it,
 * so `getAllEntities` answers every table, some of them, or none.
 * That is what the editor holds while the user types (`… JOIN `, `… WHERE x = `),
 * so retry on shorter prefixes, each with its open parentheses closed,
 * until one parses, keeping the entities of every attempt.
 *
 * Lexing never fails, which is what gives the cut points.
 */
export function collectEntities(
  parser: SqlParser,
  sql: string
): Array<EntityContext> {
  const tokens = codeTokens(parser, sql);
  const found = new Map<string, EntityContext>();

  for (
    let kept = tokens.length;
    kept > 0 && kept >= tokens.length - MAX_TRIM_ATTEMPTS;
    kept--
  ) {
    const { entities, parses } = parseEntities(
      parser,
      closedPrefix(sql, tokens.slice(0, kept))
    );

    for (const entity of entities) {
      const key = `${entity.entityContextType}@${entity.position.startIndex}`;

      // the recovery conjures a missing name: `INSERT INTO` declares a table named ''
      if (entity.text && !found.has(key)) {
        found.set(key, entity);
      }
    }

    if (parses) {
      break;
    }
  }

  return [...found.values()];
}

/** The text up to the last of `tokens`, its open parentheses closed. */
function closedPrefix(sql: string, tokens: Array<SqlToken>): string {
  const openParentheses = tokens.reduce(
    (open, { text }) =>
      text === '(' ? open + 1 : text === ')' ? Math.max(0, open - 1) : open,
    0
  );

  return (
    sql.slice(0, (tokens.at(-1)?.stop ?? -1) + 1) + ')'.repeat(openParentheses)
  );
}

/** The entities of `sql`, and whether it parses with no syntax error. */
function parseEntities(
  parser: SqlParser,
  sql: string
): { entities: Array<EntityContext>; parses: boolean } {
  const errorsBefore = syntaxErrorsHeard;
  const entities = parser.getAllEntities(sql) ?? [];

  return { entities, parses: syntaxErrorsHeard === errorsBefore };
}
