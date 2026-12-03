import type { ReactElement } from 'react';
import { Link } from 'react-router-dom';
import { styled } from 'styled-components';
import { useTranslation } from '../../../i18n';
import type { ReferencingKey } from '../../../sql/ForeignKeysHelper';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import {
  background,
  commentForeground,
  emphasisForeground,
  fontSize,
  foreground,
  mutedForeground,
  selection,
  size,
  space,
  supportForeground,
} from '../../theme';
import ForeignKeyIcon from '../ForeignKeyIcon';
import {
  ReferencingCountText,
  ReferencingKeyName,
} from '../ReferencingKeyText';
import type { ReferencedField } from '../referencingRows';
import {
  type ReferencingCount,
  useReferencingCounts,
} from '../useReferencingCounts';

/** ↑ ↓ held in the grid cross rows faster than this, and count none of them */
const SETTLE_MS = 200;

/** The keys pointing at the row shown, each with its count of rows and the page listing them. */
export function ReferencedBy({
  referenced,
  rowId,
}: {
  referenced: ReadonlyArray<ReferencedField>;
  rowId: string;
}): ReactElement {
  const { t } = useTranslation();
  const settledId = useDebouncedValue(rowId, SETTLE_MS);
  const lines = referenced.flatMap(({ referencing }) => referencing);
  const counts = useReferencingCounts(
    lines.map(({ count }) => count),
    settledId === rowId
  );
  const countOf = new Map(lines.map(({ to }, index) => [to, counts[index]]));

  return (
    <>
      {referenced.map(({ position, table, value, referencing }) => {
        // a self-join, or keys at two columns of the table: which row each list points at
        const heading =
          referenced.length > 1
            ? t('cell.foreignKey.referencingList', {
                table,
                key: String(value),
              })
            : t('table.rowDetail.referencedBy');

        return (
          // without its value: the next row keeps the section
          <Section key={position} aria-label={heading}>
            <Heading>
              <span>{heading}</span>
              <span>{t('table.rowDetail.referencedBy.rows')}</span>
            </Heading>

            {referencing.map(({ key, to }) => (
              <ReferencingLine
                key={to}
                referencingKey={key}
                to={to}
                {...countOf.get(to)}
              />
            ))}
          </Section>
        );
      })}
    </>
  );
}

function ReferencingLine({
  referencingKey,
  to,
  count,
  error,
}: {
  referencingKey: ReferencingKey;
  to: string;
} & Partial<ReferencingCount>): ReactElement {
  const name = (
    <Name>
      <ReferencingKeyName referencingKey={referencingKey} />
    </Name>
  );

  if (count === 0) {
    return (
      <Line data-empty>
        {name}
        <span>0</span>
      </Line>
    );
  }

  // a count not yet answered, or refused, may still lead to rows
  return (
    <Line as={Link} to={to}>
      {name}
      <ReferencingCountText count={count} error={error} />
      <Arrow>
        <ForeignKeyIcon />
      </Arrow>
    </Line>
  );
}

const Section = styled.section`
  padding-block: ${space.sm} ${space.xs};
`;

const Heading = styled.h3`
  display: flex;
  justify-content: space-between;
  margin: 0;
  padding: 0 ${space.md} ${space.xs};
  font-size: ${fontSize.sm};
  font-weight: normal;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: ${mutedForeground};
`;

const Line = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto ${space.lg};
  gap: ${space.sm};
  align-items: center;
  height: ${size.row};
  padding: 0 ${space.sm} 0 ${space.md};
  color: ${foreground};
  text-decoration: none;

  &:hover:not([data-empty]) {
    background: color-mix(in srgb, ${selection} 40%, ${background});
    color: ${emphasisForeground};
  }

  &[data-empty] {
    color: ${commentForeground};
  }
`;

const Name = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const Arrow = styled.span`
  color: ${supportForeground};
`;
