import { describe, expect, it } from 'vitest';
import { DatabaseEngine } from '../engine';
import type { HistoryBlock } from './recordedStatement';
import { startingQueries, startingQueriesAfter } from './startingQueries';
import { toRecordedStatement } from './toRecordedStatement';

/** the clauses of a statement as the history loads them, after `runCount` runs */
function blocksOf(sql: string, runCount = 1): Array<HistoryBlock> {
  const recorded = toRecordedStatement(sql, DatabaseEngine.MySQL);

  return (recorded?.blocks ?? []).map((block) => ({
    ...block,
    aliases: recorded?.aliases ?? {},
    runCount,
  }));
}

describe('startingQueries', () => {
  it('starts a query on no table when there is none', () => {
    expect(
      startingQueries(null, blocksOf('SELECT a.id FROM article a'))
    ).toEqual({ queries: ['SELECT *\nFROM '], completeTyped: false });
  });

  it('proposes the select list most run on the table alone, then all its columns', () => {
    const blocks = [
      ...blocksOf('SELECT * FROM article art WHERE art.id = 3', 20),
      ...blocksOf(
        'SELECT a.id, au.nom FROM article a JOIN auteur au ON au.id = a.auteur_id',
        15
      ),
      ...blocksOf(
        "SELECT a.id, a.titre, a.chapeau FROM article a WHERE a.statut = 'publie'",
        12
      ),
      ...blocksOf('SELECT a.id FROM article a', 3),
    ].sort((one, other) => other.runCount - one.runCount);

    expect(startingQueries('article', blocks).queries).toEqual([
      'SELECT a.id, a.titre, a.chapeau\nFROM article a',
      'SELECT *\nFROM article art',
    ]);
  });

  it('reads all the columns of a table the history never selected from', () => {
    expect(
      startingQueries('commentaire', blocksOf('SELECT a.id FROM article a'))
    ).toEqual({
      queries: ['SELECT *\nFROM commentaire c'],
      completeTyped: true,
    });
  });

  it('keeps a select list without alias without one', () => {
    expect(
      startingQueries('auteur', blocksOf('SELECT nom, prenom FROM auteur'))
        .queries
    ).toEqual(['SELECT nom, prenom\nFROM auteur', 'SELECT *\nFROM auteur']);
  });
});

describe('startingQueriesAfter', () => {
  const starters = [
    'SELECT a.id, a.titre\nFROM article a',
    'SELECT *\nFROM article a',
  ];

  function after(typed: string): Array<string> {
    return startingQueriesAfter(
      { queries: starters, completeTyped: true },
      typed,
      DatabaseEngine.MySQL
    );
  }

  it('proposes every starting query on a blank statement', () => {
    expect(after('')).toEqual(starters);
    expect(after('-- the articles\n')).toEqual(starters);
  });

  it('completes the starting queries the statement begins, whatever its case and blanks', () => {
    expect(after('sel')).toEqual([
      'ECT a.id, a.titre\nFROM article a',
      'ECT *\nFROM article a',
    ]);
    expect(after('SELECT  a')).toEqual(['.id, a.titre\nFROM article a']);
    expect(after('SELECT *\n')).toEqual(['FROM article a']);
  });

  it('proposes nothing once the statement leaves them or ends them', () => {
    expect(after('SELECT 1')).toEqual([]);
    expect(after('SELECT *\nFROM article a')).toEqual([]);
  });

  it('proposes those of no table on a blank statement alone', () => {
    const noTable = { queries: ['SELECT *\nFROM '], completeTyped: false };

    expect(startingQueriesAfter(noTable, '', DatabaseEngine.MySQL)).toEqual([
      'SELECT *\nFROM ',
    ]);
    expect(startingQueriesAfter(noTable, 'S', DatabaseEngine.MySQL)).toEqual(
      []
    );
  });
});
