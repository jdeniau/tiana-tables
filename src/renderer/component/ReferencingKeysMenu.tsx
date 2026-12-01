import type { ReactElement } from 'react';
import { Dropdown, type MenuProps } from 'antd';
import { Link } from 'react-router-dom';
import { styled } from 'styled-components';
import { commentForeground, constantForeground } from '../theme';
import { Anchor } from './CellContextMenu/CellContextMenu';
import type { ReferencingKeysTarget } from './ReferencingKeysButton';
import { referencingColumnsText } from './referencingRows';
import { useReferencingCounts } from './useReferencingCounts';

/**
 * The keys pointing at a row with their counts, asked once it opens:
 * one dropdown for the whole grid, anchored as the context menu is.
 */
export default function ReferencingKeysMenu({
  target,
  onClose,
}: {
  target: ReferencingKeysTarget | null;
  onClose: () => void;
}): ReactElement | null {
  const counts = useReferencingCounts(
    target?.referencing.map(({ count }) => count) ?? [],
    target !== null
  );

  if (!target) {
    return null;
  }

  const items: MenuProps['items'] = [
    {
      key: 'referencing',
      type: 'group',
      label: target.heading,
      children: target.referencing.map(({ key, to }, index) => {
        const { count, error } = counts[index];
        const name = (
          <>
            {key.table}
            <Columns>{` · ${referencingColumnsText(key)}`}</Columns>
          </>
        );

        // known empty: nothing to open
        return count === 0
          ? { key: to, label: name, disabled: true, extra: 0 }
          : {
              key: to,
              label: <Link to={to}>{name}</Link>,
              extra: (
                <Count title={error?.message}>
                  {error ? '?' : (count ?? '…')}
                </Count>
              ),
            };
      }),
    },
  ];

  return (
    <Dropdown
      // aligned when it opens: a new point needs a new dropdown
      key={`${target.x}:${target.y}`}
      open
      menu={{ items }}
      // the trigger wires the dismissal on an outside click and on scroll
      trigger={['contextMenu']}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      destroyOnHidden
    >
      <Anchor style={{ left: target.x, top: target.y }} />
    </Dropdown>
  );
}

const Columns = styled.span`
  color: ${commentForeground};
`;

const Count = styled.span`
  font-variant-numeric: tabular-nums;
  color: ${constantForeground};

  /* above the link antd stretches over the item: a refused count's message shows on hover */
  &[title] {
    position: relative;
  }
`;
