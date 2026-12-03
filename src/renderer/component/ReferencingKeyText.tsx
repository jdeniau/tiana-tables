import type { ReactElement } from 'react';
import { styled } from 'styled-components';
import type { ReferencingKey } from '../../sql/ForeignKeysHelper';
import { commentForeground, constantForeground } from '../theme';
import type { ReferencingCount } from './useReferencingCounts';

/** A key pointing at a row, as a line of a list names it: its table, then its columns. */
export function ReferencingKeyName({
  referencingKey,
}: {
  referencingKey: ReferencingKey;
}): ReactElement {
  const columns = referencingKey.columns.map(({ column }) => column).join(', ');

  return (
    <>
      {referencingKey.table}
      <Columns>{` · ${columns}`}</Columns>
    </>
  );
}

/** The rows a key points with: `…` until counted, `?` holding the server's message when it refused. */
export function ReferencingCountText({
  count,
  error,
}: Partial<ReferencingCount>): ReactElement {
  return <Count title={error?.message}>{error ? '?' : (count ?? '…')}</Count>;
}

const Columns = styled.span`
  color: ${commentForeground};
`;

const Count = styled.span`
  font-variant-numeric: tabular-nums;
  color: ${constantForeground};

  /* above the link antd stretches over a menu item: a refused count's message shows on hover */
  &[title] {
    position: relative;
  }
`;
