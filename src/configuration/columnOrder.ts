/** The column each column is displayed after, by column name. */
export type DisplayAfterByColumn = Record<string, string>;

/** The column order of each table of a database, by table name. */
export type DisplayAfterByTable = Record<string, DisplayAfterByColumn>;

/**
 * The columns in the order the user asked for, from the order the database gives.
 * Anchors are names rather than positions, so what the schema no longer honours — an unknown column, an unknown anchor, a cycle — is ignored.
 */
export function applyColumnOrder(
  columns: ReadonlyArray<string>,
  displayAfterByColumn: DisplayAfterByColumn | undefined
): Array<string> {
  if (!displayAfterByColumn) {
    return [...columns];
  }

  const known = new Set(columns);
  // filled in database order, which two columns sharing an anchor fall back to
  const anchors = new Map<string, string>();

  for (const column of columns) {
    const anchor = displayAfterByColumn[column];

    if (anchor && anchor !== column && known.has(anchor)) {
      anchors.set(column, anchor);
    }
  }

  breakCycles(columns, anchors);

  const followers = new Map<string, Array<string>>();

  for (const [column, anchor] of anchors) {
    const list = followers.get(anchor);

    if (list) {
      list.push(column);
    } else {
      followers.set(anchor, [column]);
    }
  }

  const ordered: Array<string> = [];

  function emit(column: string): void {
    ordered.push(column);

    for (const follower of followers.get(column) ?? []) {
      emit(follower);
    }
  }

  // a column that follows another is emitted by that one
  for (const column of columns) {
    if (!anchors.has(column)) {
      emit(column);
    }
  }

  return ordered;
}

/** The key columns first, each group in its given order: the grid pins the key to the start. */
export function keyColumnsFirst<T>(
  items: ReadonlyArray<T>,
  isKey: (item: T) => boolean
): Array<T> {
  return items.toSorted((a, b) => Number(isKey(b)) - Number(isKey(a)));
}

/** The columns whose "displays after" the grid overrides: the order puts them right after their anchor, the primary key columns shown first do not. */
export function listDisplayAfterOverriddenByPrimaryKey(
  columns: ReadonlyArray<string>,
  displayAfterByColumn: DisplayAfterByColumn,
  primaryKeys: ReadonlyArray<string>
): Set<string> {
  const ordered = applyColumnOrder(columns, displayAfterByColumn);
  const shown = shownColumnOrder(columns, displayAfterByColumn, primaryKeys);

  return new Set(
    ordered.filter((column, index) => {
      const anchor = displayAfterByColumn[column];

      return (
        anchor !== undefined &&
        ordered[index - 1] === anchor &&
        shown[shown.indexOf(column) - 1] !== anchor
      );
    })
  );
}

/** The anchors a moved column changes, `null` putting a column back in database order. */
export type DisplayAfterChanges = Record<string, string | null>;

/** The columns as the grid shows them: in the user's order, the key columns first. */
export function shownColumnOrder(
  columns: ReadonlyArray<string>,
  displayAfterByColumn: DisplayAfterByColumn | undefined,
  primaryKeys: ReadonlyArray<string>
): Array<string> {
  return keyColumnsFirst(
    applyColumnOrder(columns, displayAfterByColumn),
    (column) => primaryKeys.includes(column)
  );
}

/**
 * The anchors to write so that `column` is shown at `gap`, an index between the shown columns, every other column keeping its place.
 * Only the moved column and its old and new neighbours change; `null` when that is not enough, or when a key column would move.
 */
export function moveColumn(
  columns: ReadonlyArray<string>,
  displayAfterByColumn: DisplayAfterByColumn,
  primaryKeys: ReadonlyArray<string>,
  column: string,
  gap: number
): DisplayAfterChanges | null {
  const shown = shownColumnOrder(columns, displayAfterByColumn, primaryKeys);
  const from = shown.indexOf(column);
  const keyCount = shown.filter((name) => primaryKeys.includes(name)).length;

  if (from < keyCount || gap < keyCount || gap > shown.length) {
    return null;
  }

  // dropped back where it was
  if (gap === from || gap === from + 1) {
    return {};
  }

  const others = shown.toSpliced(from, 1);
  const to = gap > from ? gap - 1 : gap;
  const wanted = others.toSpliced(to, 0, column);

  const next = { ...displayAfterByColumn };
  const changes: DisplayAfterChanges = {};
  const anchor = (name: string, after: string | null): void => {
    if (after) {
      next[name] = after;
    } else {
      delete next[name];
    }
    changes[name] = after;
  };

  const oldPrevious = shown[from - 1] ?? null;
  const oldNext = shown[from + 1];
  const newPrevious = wanted[to - 1] ?? null;
  const newNext = wanted[to + 1];

  // the two columns it leaves stay together
  if (oldNext !== undefined && next[oldNext] === column) {
    anchor(oldNext, oldPrevious);
  }

  // the column following the one it lands after makes room for it
  if (newNext !== undefined && newPrevious && next[newNext] === newPrevious) {
    anchor(newNext, column);
  }

  anchor(column, newPrevious);

  const reached = shownColumnOrder(columns, next, primaryKeys);

  return reached.every((name, index) => name === wanted[index])
    ? Object.fromEntries(
        Object.entries(changes).filter(
          ([name, after]) => (displayAfterByColumn[name] ?? null) !== after
        )
      )
    : null;
}

/** Without this, no column of a cycle would ever be emitted. */
function breakCycles(
  columns: ReadonlyArray<string>,
  anchors: Map<string, string>
): void {
  for (const column of columns) {
    const seen = new Set([column]);
    // drop the link of the column pointing back into the chain, not the one we started from: a column can lead into a cycle without being part of it
    let previous = column;
    let current = anchors.get(column);

    while (current) {
      if (seen.has(current)) {
        anchors.delete(previous);
        break;
      }

      seen.add(current);
      previous = current;
      current = anchors.get(current);
    }
  }
}
