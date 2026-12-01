import type { ReactElement } from 'react';
import { useConnectionContext } from '../../contexts/ConnectionContext';
import { t } from '../../i18n';
import type { ReferencingKey } from '../../sql/ForeignKeysHelper';
import type { Dialect } from '../../sql/dialect/types';
import { ReferencingRowsIcon } from './ForeignKeyIcon';
import { type ReferencingRows, referencingRowsOf } from './referencingRows';

/** The list of the keys pointing at a row, opened at a point of the window. */
export interface ReferencingKeysTarget {
  x: number;
  y: number;
  /** names the row the keys point at */
  heading: string;
  referencing: Array<ReferencingRows>;
}

/** The keys pointing at a table by one of its columns, the first they reference, and the list they open. */
export interface ColumnReferencingKeys {
  keys: ReadonlyArray<ReferencingKey>;
  openList: (target: ReferencingKeysTarget) => void;
}

type Props = {
  /** resolved once per column by the grid: a lookup here would run per cell */
  referencingKeys: ColumnReferencingKeys;
  dialect: Dialect;
  tableName: string;
  value: unknown;
  /** reads a column of the cell's table in the cell's row */
  valueOf: (column: string) => unknown;
};

/** The arrows of a cell some keys point at, opening their list: one key too, which a direct link would not name. */
export default function ReferencingKeysButton({
  referencingKeys: { keys, openList },
  dialect,
  tableName,
  value,
  valueOf,
}: Props): ReactElement | null {
  const { currentConnectionSlug } = useConnectionContext();
  const referencing = referencingRowsOf(
    dialect,
    currentConnectionSlug ?? '',
    keys,
    valueOf
  );

  if (referencing.length === 0) {
    return null;
  }

  const label = t('cell.foreignKey.referencing');

  return (
    <button
      type="button"
      className="tg-in"
      aria-label={label}
      title={label}
      onClick={(event) =>
        openList({
          x: event.clientX,
          y: event.clientY,
          heading: t('cell.foreignKey.referencingList', {
            table: tableName,
            key: String(value),
          }),
          referencing,
        })
      }
    >
      <ReferencingRowsIcon />
    </button>
  );
}
