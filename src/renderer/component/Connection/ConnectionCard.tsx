import type { JSX } from 'react';
import { EditOutlined } from '@ant-design/icons';
import { Card, Flex, Spin, Tag } from 'antd';
import { Link } from 'react-router-dom';
import { styled, useTheme } from 'styled-components';
import type { EncryptedConnectionObject } from '../../../configuration/type';
import { useConfiguration } from '../../../contexts/ConfigurationContext';
import { useTranslation } from '../../../i18n';
import {
  accent,
  commentForeground,
  display,
  displayWeight,
  emphasisForeground,
  foreground,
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

  &:hover {
    color: ${emphasisForeground};
  }

  &::before {
    content: '';
    position: absolute;
    inset: 0;
  }

  &:focus-visible {
    outline: none;
  }
`;

/** The focus of its link is drawn on the whole card, as an input draws its own. */
const ConnectionCardBox = styled(Card)`
  &&:hover {
    border-color: ${foreground};
  }

  &&:has(${CardLink}:focus-visible) {
    border-color: ${accent};
    box-shadow: 0 0 0 1px ${accent};
  }
`;

/** antd's padding of a card's body, which the large card gives its sections instead */
const Section = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${space.sm};
  padding: ${space.xl};
`;

/** at the bottom of the card, whatever the height its row gives it */
const Foot = styled.div`
  display: flex;
  align-items: center;
  gap: ${space.lg};
  margin-top: auto;
  padding: ${space.sm} ${space.xl};
  border-top: 1px solid ${commentForeground};
`;

/** Not a link: a click on it reaches the card's own. In the accent while the card is the one about to open. */
const Open = styled.span`
  margin-left: auto;
  color: ${commentForeground};

  ${ConnectionCardBox}:hover &,
  ${ConnectionCardBox}:has(${CardLink}:focus-visible) & {
    color: ${accent};
  }
`;

/**
 * Cut at its start when the card is too narrow, since a file's name and a server's database come last.
 * Positioned for its `title`, over the stretched link.
 */
const Address = styled(RegionMeta)`
  display: block;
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

const FootLink = styled(InnerLink)`
  color: ${commentForeground};

  &:hover {
    color: ${foreground};
  }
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

  const addressLine = (
    <Address title={address}>
      {/* left to right inside the right-to-left box, or a path's leading `/` would end it */}
      <bdi>{address}</bdi>
    </Address>
  );

  return (
    <ConnectionCardBox
      size={size === CardSize.Large ? 'default' : 'small'}
      // the band on top takes the connection's colour, as the title bar does once it is open,
      // and the foot keeps to the bottom of a card stretched by its row
      styles={{
        root: {
          display: 'flex',
          flexDirection: 'column',
          borderTop: `${space.xs} solid ${band ?? commentForeground({ theme })}`,
        },
        body:
          size === CardSize.Large
            ? { display: 'flex', flexDirection: 'column', flex: 1, padding: 0 }
            : undefined,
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
    >
      {size === CardSize.Large ? (
        <>
          <Section>
            {addressLine}
            <Resume connection={connection} />
          </Section>

          <Foot>
            {databaseName && (
              <FootLink
                to={`/connections/${connection.slug}/${databaseName}/sql`}
              >
                {t('connection.card.sql')}
              </FootLink>
            )}
            <FootLink to={editUrl}>{t('edit')}</FootLink>
            <Open>{t('connection.card.open')} →</Open>
          </Foot>
        </>
      ) : (
        addressLine
      )}
    </ConnectionCardBox>
  );
}
