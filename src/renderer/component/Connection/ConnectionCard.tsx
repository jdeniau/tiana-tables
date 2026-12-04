import type { JSX } from 'react';
import { EditOutlined } from '@ant-design/icons';
import { Spin } from 'antd';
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
  fontSize,
  foreground,
  selection,
  size,
  space,
} from '../../theme';
import { resolveConnectionTint } from '../../theme/connectionTint';
import ButtonLink from '../ButtonLink';
import { RegionGroup, RegionMeta } from '../Style/Region';
import { databaseUrl } from '../databaseUrl';
import EngineIcon from './EngineIcon';
import { addressOf } from './addressOf';
import { CARD_LINK_ATTRIBUTE } from './useConnectionShortcuts';

/** How much a card tells: everything while there are few, the name and the address once there are many. */
export enum CardSize {
  Large = 'large',
  Compact = 'compact',
}

/** The band on top takes the connection's colour, as the title bar does once it is open. */
const Card = styled.article<{ $band: string | undefined }>`
  position: relative;
  display: flex;
  flex-direction: column;
  min-width: 0;
  border: 1px solid ${commentForeground};
  border-top: ${space.xs} solid
    ${({ $band, theme }) => $band ?? theme.palette.base03};

  &:hover,
  &:has([${CARD_LINK_ATTRIBUTE}]:focus-visible) {
    border-color: ${foreground};
    border-top-color: ${({ $band, theme }) => $band ?? theme.palette.base05};
  }
`;

const Head = styled.div<{ $size: CardSize }>`
  display: flex;
  align-items: center;
  gap: ${space.sm};
  padding: ${({ $size }) =>
    $size === CardSize.Large
      ? `${space.lg} ${space.lg} 0`
      : `${space.sm} ${space.md} 0`};
`;

/** The digit that opens the card, in the frame of a key. */
const Shortcut = styled.kbd`
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: ${size.segment};
  height: ${size.segment};
  border: 1px solid ${commentForeground};
  font-family: inherit;
  font-size: ${fontSize.sm};
  color: ${commentForeground};
`;

/** The whole card is the link: its box is stretched over the card, under what the card holds. */
const CardLink = styled(Link)<{ $size: CardSize }>`
  display: flex;
  flex: 1;
  align-items: center;
  gap: ${space.sm};
  min-width: 0;
  font-family: ${display};
  font-weight: ${displayWeight};
  font-size: ${({ $size }) =>
    $size === CardSize.Large ? fontSize.xl : fontSize.lg};
  line-height: 1.2;
  color: ${emphasisForeground};
  text-decoration: none;
  outline: none;

  &:hover {
    color: ${emphasisForeground};
    text-decoration: none;
  }

  &::before {
    content: '';
    position: absolute;
    inset: 0;
  }
`;

const Name = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const PIP = '6px';

/** The pip of DESIGN.md marks the card the keyboard is on. */
const Pip = styled.span`
  display: none;
  flex: none;
  width: ${PIP};
  height: ${PIP};
  background: ${accent};

  ${CardLink}:focus-visible > & {
    display: inline-block;
  }
`;

/**
 * Cut at its start when the card is too narrow, since a file's name and a server's database come last.
 * Positioned for its `title`, over the stretched link.
 */
const Address = styled(RegionMeta)<{ $size: CardSize }>`
  position: relative;
  overflow: hidden;
  text-overflow: ellipsis;
  direction: rtl;
  text-align: left;
  padding: ${({ $size }) =>
    $size === CardSize.Large
      ? `${space.xs} ${space.lg} ${space.lg}`
      : `${space.xs} ${space.md} ${space.sm}`};
  font-size: ${({ $size }) =>
    $size === CardSize.Large ? fontSize.base : fontSize.sm};
`;

/** shown on the card it belongs to, and to the keyboard */
const Edit = styled(ButtonLink)`
  && {
    position: relative;
    visibility: hidden;
  }

  ${Card}:hover &&,
  &&:focus-visible {
    visibility: visible;
  }
`;

const Section = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${space.sm};
  padding: ${space.md} ${space.lg};
  border-top: 1px solid ${commentForeground};
`;

const Tabs = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${space.sm};
`;

/** A link inside the card, raised over the card's own. */
const InnerLink = styled(Link)`
  position: relative;
  color: ${commentForeground};
  text-decoration: none;

  &:hover {
    color: ${emphasisForeground};
    text-decoration: none;
  }
`;

const TabLink = styled(InnerLink)`
  padding: 0 ${space.sm};
  border: 1px solid ${selection};
  color: ${foreground};

  &:hover {
    border-color: ${commentForeground};
  }
`;

/** at the bottom of the card, whatever the height its row gives it */
const Foot = styled(Section)`
  flex-direction: row;
  margin-top: auto;
  align-items: center;
  gap: ${space.lg};
  padding: ${space.sm} ${space.lg};
`;

/** The word on the corner: in the accent while the card is the one about to open. */
const Open = styled.span`
  margin-left: auto;
  color: ${commentForeground};

  ${Card}:hover &,
  ${Card}:has([${CARD_LINK_ATTRIBUTE}]:focus-visible) & {
    color: ${accent};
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
    return (
      <Section>
        <RegionMeta>{t('connection.card.neverOpened')}</RegionMeta>
      </Section>
    );
  }

  const tables =
    connection.appState?.configByDatabase[databaseName]?.openTables ?? [];

  return (
    <Section>
      <RegionGroup>
        <RegionMeta>{t('connection.card.resume')}</RegionMeta>
        <InnerLink
          to={databaseUrl(configuration, connection.slug, databaseName)}
        >
          {databaseName}
        </InnerLink>
      </RegionGroup>

      {tables.length > 0 && (
        <Tabs>
          {tables.map((tableName) => (
            <TabLink
              key={tableName}
              to={`/connections/${connection.slug}/${databaseName}/tables/${tableName}`}
            >
              {tableName}
            </TabLink>
          ))}
        </Tabs>
      )}
    </Section>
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
  const address = addressOf(connection);
  const databaseName = connection.appState?.activeDatabase;
  const editUrl = `/connect/edit/${connection.slug}`;

  return (
    <Card $band={resolveConnectionTint(connection.color, theme)?.background}>
      <Head $size={size}>
        {shortcut !== undefined && <Shortcut>{shortcut}</Shortcut>}

        <CardLink
          to={`/connections/${connection.slug}`}
          aria-busy={pending}
          $size={size}
          {...{ [CARD_LINK_ATTRIBUTE]: '' }}
        >
          <Pip />
          <Name>{connection.name}</Name>
        </CardLink>

        {size === CardSize.Compact && (
          <Edit
            type="text"
            size="small"
            icon={<EditOutlined />}
            aria-label={t('edit')}
            title={t('edit')}
            to={editUrl}
          />
        )}

        {pending ? (
          <RegionGroup>
            <Spin size="small" />
            <RegionMeta>{t('connection.connecting')}</RegionMeta>
          </RegionGroup>
        ) : (
          <RegionMeta>
            <EngineIcon engine={connection.engine} />
          </RegionMeta>
        )}
      </Head>

      <Address title={address} $size={size}>
        {/* left to right inside the right-to-left box, or a path's leading `/` would end it */}
        <bdi>{address}</bdi>
      </Address>

      {size === CardSize.Large && (
        <>
          <Resume connection={connection} />

          <Foot>
            {databaseName && (
              <InnerLink
                to={`/connections/${connection.slug}/${databaseName}/sql`}
              >
                {t('connection.card.sql')}
              </InnerLink>
            )}
            <InnerLink to={editUrl} aria-label={t('edit')}>
              {t('edit')}
            </InnerLink>
            <Open>{t('connection.card.open')} →</Open>
          </Foot>
        </>
      )}
    </Card>
  );
}
