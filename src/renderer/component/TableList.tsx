import { ReactElement } from 'react';
import { EyeOutlined } from '@ant-design/icons';
import { Menu, MenuProps } from 'antd';
import { Link, useParams } from 'react-router-dom';
import { styled } from 'styled-components';
import { useConnectionContext } from '../../contexts/ConnectionContext';
import { useDatabaseContext } from '../../contexts/DatabaseContext';
import { useOpenTablesContext } from '../../contexts/OpenTablesContext';
import { useTranslation } from '../../i18n';
import { type Relation, isView } from '../../sql/dialect/metadata';
import { useCurrentConnectionTint } from '../hooks/useCurrentConnectionTint';
import { accent, size, space } from '../theme';

type MenuItem = Required<MenuProps>['items'][number];

type Props = {
  tableList: Array<Relation>;
};

/**
 * The label fills the row (the item's own padding is zero, see the Menu
 * tokens) so that the selected table can carry its 3px border on the left edge
 * — antd only knows how to draw one on the right.
 * The border takes the colour of the current connection, the accent without one.
 */
const TableLink = styled(Link)<{
  $selected: boolean;
  $selectedBorderColor?: string;
}>`
  display: flex;
  align-items: center;
  gap: ${space.sm};
  padding: 0 ${space.md};
  line-height: ${size.control};
  border-inline-start: 3px solid
    ${(props) =>
      props.$selected
        ? (props.$selectedBorderColor ?? accent(props))
        : 'transparent'};
  color: inherit;

  &:hover {
    color: inherit;
  }
`;

/** a long name gives way to the view icon at the end of the row */
const TableName = styled.span`
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
`;

export default function TableList({ tableList }: Props): ReactElement | null {
  const { t } = useTranslation();
  const { currentConnectionSlug } = useConnectionContext();
  const { database } = useDatabaseContext();
  const { memoriseTable } = useOpenTablesContext();
  const { tableName } = useParams();
  const selectedBorderColor = useCurrentConnectionTint()?.background;

  const items: Array<MenuItem> = tableList?.map(({ name, kind }) => ({
    key: name,
    label: (
      // the second click of a double memorises the table; the first navigated to the same place, so there is nothing to undo
      <TableLink
        $selected={name === tableName}
        $selectedBorderColor={selectedBorderColor}
        to={`/connections/${currentConnectionSlug}/${database}/tables/${name}`}
        onDoubleClick={() => memoriseTable(name)}
      >
        <TableName>{name}</TableName>
        {isView(kind) && <EyeOutlined aria-label={t('tableList.view')} />}
      </TableLink>
    ),
    title: name,
  }));

  if (!tableList) {
    return null;
  }

  return (
    <Menu items={items} selectedKeys={tableName ? [tableName] : undefined} />
  );
}
