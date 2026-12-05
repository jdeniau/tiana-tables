import type { JSX } from 'react';
import { EditOutlined } from '@ant-design/icons';
import { Card, Flex, Spin, Tag } from 'antd';
import { Link } from 'react-router-dom';
import { styled, useTheme } from 'styled-components';
import type { EncryptedConnectionObject } from '../../../configuration/type';
import { useConfiguration } from '../../../contexts/ConfigurationContext';
import { useTranslation } from '../../../i18n';
import {
  commentForeground,
  display,
  displayWeight,
  emphasisForeground,
  space,
} from '../../theme';
import { resolveConnectionTint } from '../../theme/connectionTint';
import { addressOfConnection } from '../../utils/connection';
import ButtonLink from '../ButtonLink';
import { KeyboardShortcut } from '../KeyboardShortcut';
import { RegionGroup, RegionMeta } from '../Style/Region';
import { databaseUrl } from '../databaseUrl';
import EngineIcon from './EngineIcon';

/** How much a card tells: everything while there are few, the name and the address once there are many. */
export enum CardSize {
  Large = 'large',
  Compact = 'compact',
}

/** The whole card is the link: its box is stretched over the card, under what the card holds. */
const CardLink = styled(Link)`
  font-family: ${display};
  font-weight: ${displayWeight};
  color: ${emphasisForeground};

  &::before {
    content: '';
    position: absolute;
    inset: 0;
  }
`;

/**
 * Cut at its start when the card is too narrow, since a file's name and a server's database come last.
 * Positioned for its `title`, over the stretched link.
 */
const Address = styled(RegionMeta)`
  position: relative;
  overflow: hidden;
  text-overflow: ellipsis;
  direction: rtl;
  text-align: left;
`;

/** A link inside the card, raised over the card's own. */
const InnerLink = styled(Link)`
  position: relative;
`;

interface Props {
  connection: EncryptedConnectionObject;
  size: CardSize;
  /** the digit that opens it, absent past the ninth card */
  shortcut?: number;
  /** the router is on its way to it */
  pending: boolean;
}

/** Where a connection was left: its database, and the tables kept open there. */
function Resume({
  connection,
}: {
  connection: EncryptedConnectionObject;
}): JSX.Element {
  const { t } = useTranslation();
  const { configuration } = useConfiguration();
  const databaseName = connection.appState?.activeDatabase;

  if (!databaseName) {
    return <RegionMeta>{t('connection.card.neverOpened')}</RegionMeta>;
  }

  const tables =
    connection.appState?.configByDatabase[databaseName]?.openTables ?? [];

  return (
    <>
      <RegionGroup>
        <RegionMeta>{t('connection.card.resume')}</RegionMeta>
        <InnerLink
          to={databaseUrl(configuration, connection.slug, databaseName)}
        >
          {databaseName}
        </InnerLink>
      </RegionGroup>

      {tables.length > 0 && (
        <Flex wrap gap="small">
          {tables.map((tableName) => (
            <InnerLink
              key={tableName}
              to={`/connections/${connection.slug}/${databaseName}/tables/${tableName}`}
            >
              <Tag>{tableName}</Tag>
            </InnerLink>
          ))}
        </Flex>
      )}
    </>
  );
}

/** A saved connection as the home page shows it: the card opens it, in one click. */
export default function ConnectionCard({
  connection,
  size,
  shortcut,
  pending,
}: Props): JSX.Element {
  const { t } = useTranslation();
  const theme = useTheme();
  const address = addressOfConnection(connection);
  const databaseName = connection.appState?.activeDatabase;
  const connectionUrl = `/connections/${connection.slug}`;
  const editUrl = `/connect/edit/${connection.slug}`;
  const band = resolveConnectionTint(connection.color, theme)?.background;

  return (
    <Card
      size={size === CardSize.Large ? 'default' : 'small'}
      // the band on top takes the connection's colour, as the title bar does once it is open,
      // and the actions keep to the bottom of a card stretched by its row
      styles={{
        root: {
          display: 'flex',
          flexDirection: 'column',
          borderTop: `${space.xs} solid ${band ?? commentForeground({ theme })}`,
        },
        body: { flex: 1 },
      }}
      title={
        <>
          {shortcut !== undefined && (
            <KeyboardShortcut pressedKey={String(shortcut)} />
          )}{' '}
          <CardLink to={connectionUrl} aria-busy={pending}>
            {connection.name}
          </CardLink>
        </>
      }
      extra={
        <RegionGroup>
          {pending ? (
            <>
              <Spin size="small" />
              <RegionMeta>{t('connection.connecting')}</RegionMeta>
            </>
          ) : (
            <RegionMeta>
              <EngineIcon engine={connection.engine} />
            </RegionMeta>
          )}
          {size === CardSize.Compact && (
            <ButtonLink
              type="text"
              size="small"
              icon={<EditOutlined />}
              aria-label={t('edit')}
              title={t('edit')}
              to={editUrl}
            />
          )}
        </RegionGroup>
      }
      actions={
        size === CardSize.Large
          ? [
              databaseName && (
                <Link
                  key="sql"
                  to={`/connections/${connection.slug}/${databaseName}/sql`}
                >
                  {t('connection.card.sql')}
                </Link>
              ),
              <Link key="edit" to={editUrl} aria-label={t('edit')}>
                {t('edit')}
              </Link>,
              // the card's own link already takes the keyboard there
              <Link key="open" to={connectionUrl} tabIndex={-1}>
                {t('connection.card.open')} →
              </Link>,
            ].filter(Boolean)
          : undefined
      }
    >
      <Flex vertical gap="small">
        <Address title={address}>
          {/* left to right inside the right-to-left box, or a path's leading `/` would end it */}
          <bdi>{address}</bdi>
        </Address>

        {size === CardSize.Large && <Resume connection={connection} />}
      </Flex>
    </Card>
  );
}
