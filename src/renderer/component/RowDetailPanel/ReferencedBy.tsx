import type { ReactElement } from 'react';
import { Link } from 'react-router-dom';
import { styled } from 'styled-components';
import { useTranslation } from '../../../i18n';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import {
  background,
  commentForeground,
  constantForeground,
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
  type ReferencingRows,
  referencingColumnsText,
} from '../referencingRows';
import { useReferencingCounts } from '../useReferencingCounts';

/** ↑ ↓ held in the grid cross rows faster than this, and count none of them */
const SETTLE_MS = 200;

/** The keys pointing at the row shown, each with its count of rows and the page listing them. */
export function ReferencedBy({
  referencing,
  rowId,
}: {
  referencing: ReadonlyArray<ReferencingRows>;
  rowId: string;
}): ReactElement {
  const { t } = useTranslation();
  const settledId = useDebouncedValue(rowId, SETTLE_MS);
  const counts = useReferencingCounts(
    referencing.map(({ count }) => count),
    settledId === rowId
  );

  return (
    <Section aria-label={t('table.rowDetail.referencedBy')}>
      <Heading>
        <span>{t('table.rowDetail.referencedBy')}</span>
        <span>{t('table.rowDetail.referencedBy.rows')}</span>
      </Heading>

      {referencing.map(({ key, to }, index) => {
        const { count, error } = counts[index];
        const name = (
          <Name>
            {key.table}
            <Columns>{` · ${referencingColumnsText(key)}`}</Columns>
          </Name>
        );

        if (count === 0) {
          return (
            <Line key={to} data-empty>
              {name}
              <Count>0</Count>
            </Line>
          );
        }

        // a count not yet answered, or refused, may still lead to rows
        return (
          <Line as={Link} key={to} to={to}>
            {name}
            <Count title={error?.message}>{error ? '?' : (count ?? '…')}</Count>
            <Arrow>
              <ForeignKeyIcon />
            </Arrow>
          </Line>
        );
      })}
    </Section>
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

const Columns = styled.span`
  color: ${commentForeground};
`;

const Count = styled.span`
  font-variant-numeric: tabular-nums;
  color: ${constantForeground};

  ${Line}[data-empty] & {
    color: ${commentForeground};
  }
`;

const Arrow = styled.span`
  color: ${supportForeground};
`;
