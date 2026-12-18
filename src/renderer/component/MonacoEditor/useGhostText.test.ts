/**
 * @vitest-environment happy-dom
 */
import { Position, editor, languages } from 'monaco-editor';
import { LanguageIdEnum } from 'monaco-sql-languages';
import { describe, expect, it } from 'vitest';
import { DatabaseEngine } from '../../../sql/engine';
import { HistoryContinuation } from '../../../sql/history/HistoryContinuation';
import { Clause } from '../../../sql/history/recordedStatement';
import { setQueryPrefix } from './queryPrefix';
import { buildGhostTextProvider } from './useGhostText';

const CONTINUATION = new HistoryContinuation({
  runs: ['SELECT * FROM lecture', 'DELETE FROM lecture\nWHERE id = ?'],
  blocks: [
    {
      clause: Clause.Where,
      sql: 'WHERE l.lu = 1',
      shape: 'WHERE lecture . lu = ?',
      aliases: { l: 'lecture' },
      runCount: 1,
    },
  ],
});

/** `|` marks the caret; `queryPrefix` is the query the editor holds the end of, as in the table filter */
function ghostTextAt(
  sqlWithCaret: string,
  queryPrefix?: string,
  continuations = [CONTINUATION],
  starters: ReadonlyArray<string> = [],
  completeTyped = true
): Array<string> {
  const caret = sqlWithCaret.indexOf('|');
  const before = sqlWithCaret.slice(0, caret);
  const model = editor.createModel(
    sqlWithCaret.replace('|', ''),
    LanguageIdEnum.MYSQL
  );

  setQueryPrefix(model, queryPrefix);

  try {
    const result = buildGhostTextProvider(DatabaseEngine.MySQL, continuations, {
      queries: starters,
      completeTyped,
    }).provideInlineCompletions(
      model,
      new Position(before.split('\n').length, caret - before.lastIndexOf('\n')),
      {} as languages.InlineCompletionContext,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      {} as any
    ) as languages.InlineCompletions;

    return result.items.map(({ insertText }) => String(insertText));
  } finally {
    model.dispose();
  }
}

describe('the ghost text', () => {
  it('continues the statement the caret ends, before its semicolon too', () => {
    expect(ghostTextAt('SELECT 1;\nSELECT * FROM |')).toEqual(['lecture']);
    expect(ghostTextAt('SELECT * FROM | ;')).toEqual(['lecture']);
  });

  it('shows nothing while the caret is inside the statement', () => {
    expect(ghostTextAt('SELECT * FROM | WHERE id = 1')).toEqual([]);
  });

  it('shows a text on several lines from the end of a line only', () => {
    expect(ghostTextAt('DELETE FROM lecture|')).toEqual(['\nWHERE id = ?']);
    expect(ghostTextAt('DELETE FROM lecture|  ')).toEqual([]);
  });

  it('reads the table filter as the end of the query it filters', () => {
    const filter = 'SELECT * FROM `lecture` WHERE ';

    expect(ghostTextAt('s|', filter)).toEqual([]);
    expect(ghostTextAt('|', filter)).toEqual(['`lecture`.lu = 1']);
  });

  it('proposes the texts that ran since the history loaded before the history', () => {
    const recent = new HistoryContinuation({
      runs: ['SELECT * FROM livre'],
      blocks: [],
    });

    expect(
      ghostTextAt('SELECT * FROM |', undefined, [recent, CONTINUATION])
    ).toEqual(['livre']);
    expect(
      ghostTextAt('DELETE FROM lecture|', undefined, [recent, CONTINUATION])
    ).toEqual(['\nWHERE id = ?']);
  });

  describe('from the starting queries', () => {
    const starters = [
      'SELECT l.id, l.lu\nFROM lecture l',
      'SELECT *\nFROM lecture l',
    ];

    function startedAt(sqlWithCaret: string, queryPrefix?: string) {
      return ghostTextAt(sqlWithCaret, queryPrefix, [CONTINUATION], starters);
    }

    it('proposes them on a blank line out of any statement', () => {
      expect(startedAt('|')).toEqual(starters);
      expect(startedAt('SELECT 1;\n\n|')).toEqual(starters);
      expect(startedAt('|\nSELECT 1;')).toEqual(starters);
    });

    it('proposes none on a line holding a statement, or its end', () => {
      expect(startedAt('SELECT 1; |')).toEqual([]);
      expect(startedAt('SELECT 1\n|')).toEqual([]);
      expect(startedAt('|SELECT 1')).toEqual([]);
      expect(startedAt('SEL|\nFROM lecture')).toEqual([]);
    });

    it('completes those the statement begins, before what the history ran', () => {
      expect(startedAt('SELECT 1;\nSEL|')).toEqual([
        'ECT l.id, l.lu\nFROM lecture l',
        'ECT *\nFROM lecture l',
        'ECT *',
      ]);
      expect(startedAt('SELECT * |')).toEqual([
        'FROM lecture l',
        'FROM lecture',
      ]);
      expect(startedAt('DELETE FROM lecture|')).toEqual(['\nWHERE id = ?']);
    });

    it('leaves what is typed to the history when they start on no table', () => {
      const noTable = ['SELECT *\nFROM '];

      expect(
        ghostTextAt('|', undefined, [CONTINUATION], noTable, false)
      ).toEqual(noTable);
      expect(
        ghostTextAt('S|', undefined, [CONTINUATION], noTable, false)
      ).toEqual(['ELECT *']);
    });

    it('proposes none in the table filter', () => {
      expect(startedAt('|', 'SELECT * FROM `lecture` WHERE ')).toEqual([
        '`lecture`.lu = 1',
      ]);
    });
  });
});
