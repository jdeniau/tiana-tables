import { describe, expect, test } from 'vitest';
import {
  type DisplayAfterByColumn,
  type DisplayAfterChanges,
  applyColumnOrder,
  listDisplayAfterOverriddenByPrimaryKey,
  moveColumn,
  shownColumnOrder,
} from './columnOrder';

const COLUMNS = ['id', 'firstname', 'lastname', 'email'];

describe('applyColumnOrder', () => {
  test('keeps the database order when nothing is configured', () => {
    expect(applyColumnOrder(COLUMNS, undefined)).toEqual(COLUMNS);
    expect(applyColumnOrder(COLUMNS, {})).toEqual(COLUMNS);
  });

  test('moves a column after the one it is anchored to', () => {
    expect(applyColumnOrder(COLUMNS, { email: 'id' })).toEqual([
      'id',
      'email',
      'firstname',
      'lastname',
    ]);
  });

  test('moves a column backwards as well as forwards', () => {
    expect(applyColumnOrder(COLUMNS, { firstname: 'lastname' })).toEqual([
      'id',
      'lastname',
      'firstname',
      'email',
    ]);
  });

  test('follows a chain of anchors', () => {
    expect(
      applyColumnOrder(COLUMNS, { email: 'id', lastname: 'email' })
    ).toEqual(['id', 'email', 'lastname', 'firstname']);
  });

  test('keeps two columns sharing an anchor in database order', () => {
    expect(applyColumnOrder(COLUMNS, { lastname: 'id', email: 'id' })).toEqual([
      'id',
      'lastname',
      'email',
      'firstname',
    ]);
  });

  test('ignores a column the table no longer has', () => {
    expect(applyColumnOrder(COLUMNS, { nickname: 'id' })).toEqual(COLUMNS);
  });

  test('puts a column back in its place when its anchor was dropped', () => {
    // `lastname` displays after `firstname`, which is not a column any more
    expect(
      applyColumnOrder(['id', 'lastname'], { lastname: 'firstname' })
    ).toEqual(['id', 'lastname']);
  });

  test('drops a chain whose first anchor was dropped, one link at a time', () => {
    // firstname is gone: lastname goes back to its place, and email keeps
    // following lastname there
    expect(
      applyColumnOrder(['id', 'lastname', 'email'], {
        lastname: 'firstname',
        email: 'lastname',
      })
    ).toEqual(['id', 'lastname', 'email']);
  });

  test('ignores a column anchored to itself', () => {
    expect(applyColumnOrder(COLUMNS, { email: 'email' })).toEqual(COLUMNS);
  });

  test('displays every column of a cycle', () => {
    const ordered = applyColumnOrder(COLUMNS, {
      firstname: 'lastname',
      lastname: 'firstname',
    });

    expect([...ordered].sort()).toEqual([...COLUMNS].sort());
  });

  test('displays every column of a cycle reached from outside it', () => {
    const ordered = applyColumnOrder(COLUMNS, {
      email: 'firstname',
      firstname: 'lastname',
      lastname: 'firstname',
    });

    expect([...ordered].sort()).toEqual([...COLUMNS].sort());
  });

  test('displays every column of a three-column cycle', () => {
    const ordered = applyColumnOrder(COLUMNS, {
      id: 'email',
      email: 'lastname',
      lastname: 'id',
    });

    expect([...ordered].sort()).toEqual([...COLUMNS].sort());
  });
});

describe('listDisplayAfterOverriddenByPrimaryKey', () => {
  const KEYED = ['tag_id', 'cart_id', 'label'];
  const KEY = ['tag_id', 'cart_id'];

  test('lists nothing when nothing is configured', () => {
    expect(listDisplayAfterOverriddenByPrimaryKey(KEYED, {}, KEY)).toEqual(
      new Set()
    );
  });

  test('lets the key columns be ordered among themselves', () => {
    expect(
      listDisplayAfterOverriddenByPrimaryKey(KEYED, { tag_id: 'cart_id' }, KEY)
    ).toEqual(new Set());
  });

  test('lists a key column displayed after another column', () => {
    expect(
      listDisplayAfterOverriddenByPrimaryKey(COLUMNS, { id: 'email' }, ['id'])
    ).toEqual(new Set(['id']));
  });

  test('lists a column displayed after a key column other than the last', () => {
    expect(
      listDisplayAfterOverriddenByPrimaryKey(KEYED, { label: 'tag_id' }, KEY)
    ).toEqual(new Set(['label']));
  });

  // the second one sharing an anchor follows the first, whatever the key
  test('leaves out the columns the order itself sets apart', () => {
    expect(
      listDisplayAfterOverriddenByPrimaryKey(
        COLUMNS,
        { lastname: 'id', email: 'id' },
        ['id']
      )
    ).toEqual(new Set());
  });

  test('lets a column be displayed after the last key column', () => {
    expect(
      listDisplayAfterOverriddenByPrimaryKey(KEYED, { label: 'cart_id' }, KEY)
    ).toEqual(new Set());
  });
});

function applyChanges(
  displayAfterByColumn: DisplayAfterByColumn,
  changes: DisplayAfterChanges
): DisplayAfterByColumn {
  const next = { ...displayAfterByColumn };

  for (const [column, after] of Object.entries(changes)) {
    if (after) {
      next[column] = after;
    } else {
      delete next[column];
    }
  }

  return next;
}

describe('moveColumn', () => {
  const TABLE = ['id', 'b', 'c', 'd', 'e'];
  const KEY = ['id'];

  /** `column` dropped right after `target`, as shown */
  function dropAfter(
    displayAfterByColumn: DisplayAfterByColumn,
    column: string,
    target: string
  ): DisplayAfterChanges | null {
    const shown = shownColumnOrder(TABLE, displayAfterByColumn, KEY);

    return moveColumn(
      TABLE,
      displayAfterByColumn,
      KEY,
      column,
      shown.indexOf(target) + 1
    );
  }

  // each drop starts from the anchors the previous one left
  test.each([
    ['e', 'c', { e: 'c' }, 'id b c e d'],
    ['e', 'd', { e: 'd' }, 'id b c d e'],
    ['c', 'id', { c: 'id' }, 'id c b d e'],
    ['e', 'c', { e: 'c' }, 'id c e b d'],
    ['d', 'c', { d: 'c', e: 'd' }, 'id c d e b'],
    ['c', 'd', { d: 'id', c: 'd', e: 'c' }, 'id d c e b'],
    ['d', 'b', { c: 'id', d: 'b' }, 'id c e b d'],
    ['e', 'b', { e: 'b', d: 'e' }, 'id c b e d'],
    ['c', 'e', { c: 'e', d: 'c' }, 'id b e c d'],
  ])(
    'moves %s after %s by changing %o only',
    (() => {
      let displayAfterByColumn: DisplayAfterByColumn = {};

      return (
        column: string,
        target: string,
        expected: DisplayAfterChanges,
        shown: string
      ) => {
        const changes = dropAfter(displayAfterByColumn, column, target);

        expect(changes).toEqual(expected);

        displayAfterByColumn = applyChanges(displayAfterByColumn, changes!);

        expect(shownColumnOrder(TABLE, displayAfterByColumn, KEY)).toEqual(
          shown.split(' ')
        );
      };
    })()
  );

  test('puts a column back in database order when it has no column before it', () => {
    expect(moveColumn(['a', 'b', 'c'], { a: 'b' }, [], 'a', 0)).toEqual({
      a: null,
    });
  });

  test('changes nothing when the column is dropped where it is', () => {
    expect(moveColumn(TABLE, {}, KEY, 'c', 2)).toEqual({});
    expect(moveColumn(TABLE, {}, KEY, 'c', 3)).toEqual({});
  });

  test('refuses to move a key column', () => {
    expect(moveColumn(TABLE, {}, KEY, 'id', 3)).toBeNull();
  });

  test('refuses a drop among the key columns', () => {
    expect(moveColumn(['k1', 'k2', 'a'], {}, ['k1', 'k2'], 'a', 1)).toBeNull();
  });

  test('lets a column be dropped right after the last key column', () => {
    expect(
      moveColumn(['k1', 'k2', 'a', 'b'], {}, ['k1', 'k2'], 'b', 2)
    ).toEqual({ b: 'k2' });
  });

  // "before every column" cannot be written as an anchor
  test('refuses a drop at the start of a table without a key, past the first column in database order', () => {
    expect(moveColumn(['a', 'b', 'c'], {}, [], 'c', 0)).toBeNull();
  });

  // the anchor to `id` would put `email` after `name`, which the database shows before the key
  test('refuses what an anchor to a key column shown first cannot express', () => {
    expect(
      moveColumn(['name', 'id', 'email'], {}, ['id'], 'email', 1)
    ).toBeNull();
  });

  describe('on random drops', () => {
    const COLUMNS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    let seed = 1;
    const random = (max: number): number => {
      seed = (seed * 16807) % 2147483647;

      return seed % max;
    };

    test.each([
      ['a key leading the table', ['a'], false],
      ['no key', [], true],
      ['a key in the middle', ['d'], true],
      ['anchors set by hand', ['a'], true],
    ])(
      'with %s, a drop accepted shows the order dropped',
      (scenario, primaryKeys, mayRefuse) => {
        let displayAfterByColumn: DisplayAfterByColumn = {};

        for (let drop = 0; drop < 2000; drop++) {
          if (scenario === 'anchors set by hand' && drop % 5 === 0) {
            displayAfterByColumn = {
              [COLUMNS[random(7)]]: COLUMNS[random(7)],
              [COLUMNS[random(7)]]: COLUMNS[random(7)],
            };
          }

          const shown = shownColumnOrder(
            COLUMNS,
            displayAfterByColumn,
            primaryKeys
          );
          const movable = shown.slice(primaryKeys.length);
          const column = movable[random(movable.length)];
          const gap = primaryKeys.length + random(movable.length + 1);
          const changes = moveColumn(
            COLUMNS,
            displayAfterByColumn,
            primaryKeys,
            column,
            gap
          );

          if (changes === null) {
            expect(mayRefuse).toBe(true);
            continue;
          }

          const from = shown.indexOf(column);
          const dropped = shown
            .toSpliced(from, 1)
            .toSpliced(gap > from ? gap - 1 : gap, 0, column);

          displayAfterByColumn = applyChanges(displayAfterByColumn, changes);

          expect(Object.keys(changes).length).toBeLessThanOrEqual(3);
          expect(
            shownColumnOrder(COLUMNS, displayAfterByColumn, primaryKeys)
          ).toEqual(dropped);
        }
      }
    );
  });
});
