import { describe, expect, test } from 'vitest';
import { NotEditableReason } from '../../../../sql/columnEditing';
import type { ResultRow } from '../../../../sql/types';
import type { AnsweredOutcome } from './RowDataPacketResult';
import { keptAnswers } from './keptAnswers';

const RAN_AT = Temporal.Instant.from('2026-12-18T16:00:00Z');

/** an answer of `rowCount` rows, told apart by the minute it ran at */
const answerAt = (minute: number, rowCount = 1): AnsweredOutcome => ({
  sql: 'SELECT id FROM article',
  result: [
    Array.from({ length: rowCount }, () => [
      1,
    ]) as Array<unknown> as Array<ResultRow>,
    [],
  ],
  hasLimit: false,
  durationMs: 1,
  ranAt: RAN_AT.add({ minutes: minute }),
  tableKeys: {
    byTable: {},
    withoutTable: NotEditableReason.UnknownColumn,
    viewFields: [],
  },
});

const minutesOf = (answers: Array<AnsweredOutcome>) =>
  answers.map(({ ranAt }) => RAN_AT.until(ranAt).total('minutes'));

describe('keptAnswers', () => {
  test('keeps the latest answer first, then those kept before it', () => {
    expect(
      minutesOf(keptAnswers(answerAt(3), [answerAt(2), answerAt(1)]))
    ).toEqual([3, 2, 1]);
  });

  test('keeps 10 answers at most, leaving out the oldest', () => {
    const earlier = Array.from({ length: 10 }, (_, index) =>
      answerAt(9 - index)
    );

    expect(minutesOf(keptAnswers(answerAt(10), earlier))).toEqual([
      10, 9, 8, 7, 6, 5, 4, 3, 2, 1,
    ]);
  });

  test('keeps no write', () => {
    const write: AnsweredOutcome = {
      ...answerAt(2),
      result: [{ affectedRows: 1, insertId: null }, []],
    };

    expect(minutesOf(keptAnswers(write, [answerAt(1)]))).toEqual([1]);
  });

  test('keeps the answers within 100 000 rows together, leaving out the oldest', () => {
    expect(
      minutesOf(
        keptAnswers(answerAt(3, 60_000), [answerAt(2, 40_000), answerAt(1)])
      )
    ).toEqual([3, 2]);
  });

  test('keeps the latest answer whatever its size', () => {
    expect(minutesOf(keptAnswers(answerAt(2, 100_001), [answerAt(1)]))).toEqual(
      [2]
    );
  });
});
