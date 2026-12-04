import { type JSX, useRef, useState } from 'react';
import { SearchOutlined } from '@ant-design/icons';
import { Input, type InputRef } from 'antd';
import { matchPath, useNavigation } from 'react-router';
import { Link } from 'react-router-dom';
import { styled } from 'styled-components';
import { EncryptedConnectionObject } from '../../../configuration/type';
import { useConfiguration } from '../../../contexts/ConfigurationContext';
import { useTranslation } from '../../../i18n';
import {
  background,
  brand,
  commentForeground,
  emphasisForeground,
  fontSize,
  foreground,
  selection,
  space,
  variableForeground,
} from '../../theme';
import { RegionGroup, RegionMeta, RegionName } from '../Style/Region';
import { fill } from '../Style/fill';
import ConnectionCard, { CardSize } from './ConnectionCard';
import PastedUrlCard from './PastedUrlCard';
import Welcome from './Welcome';
import { filterConnections } from './connectionFilter';
import { groupConnections } from './connectionGroups';
import { parseConnectionUrl } from './connectionUrl';
import {
  SHORTCUT_COUNT,
  useConnectionShortcuts,
} from './useConnectionShortcuts';
import { useSampleDatabase } from './useSampleDatabase';

/** Past this many connections, the cards drop what they tell about the last session. */
const LARGE_CARDS_UP_TO = 4;

const Scroller = styled.div`
  ${fill}
  overflow: auto;
  scrollbar-width: thin;
  scrollbar-color: ${selection} ${background};
`;

const Column = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${space.lg};
  max-width: 920px;
  margin: 0 auto;
  padding: ${space.xl};
`;

const Title = styled.h1`
  margin: 0;
  font-family: ${brand};
  font-size: ${fontSize.xxl};
  font-weight: normal;
  line-height: 1;
  color: ${emphasisForeground};
`;

const Grid = styled.div<{ $size: CardSize }>`
  display: grid;
  grid-template-columns: repeat(
    auto-fill,
    minmax(
      ${({ $size }) => ($size === CardSize.Large ? '320px' : '200px')},
      1fr
    )
  );
  gap: ${({ $size }) => ($size === CardSize.Large ? space.lg : space.md)};
`;

const Group = styled.section`
  display: flex;
  flex-direction: column;
  gap: ${space.sm};
`;

const GroupHeader = styled.div`
  display: flex;
  align-items: center;
  gap: ${space.sm};
`;

/** runs from a group's name to its own "add" link */
const Rule = styled.span`
  flex: 1;
  border-bottom: 1px solid ${commentForeground};
`;

const QuietLink = styled(Link)`
  font-size: ${fontSize.sm};
  color: ${commentForeground};
  text-decoration: none;

  &:hover {
    color: ${foreground};
    text-decoration: none;
  }
`;

const QuietButton = styled.button`
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  font-size: ${fontSize.sm};
  color: ${commentForeground};
  cursor: pointer;

  &:hover {
    color: ${foreground};
  }

  &:disabled {
    cursor: progress;
  }
`;

const AddTile = styled(QuietLink)`
  display: flex;
  align-items: center;
  justify-content: center;
  padding: ${space.md};
  border: 1px dashed ${commentForeground};
  font-size: ${fontSize.base};

  &:hover {
    border-color: ${foreground};
  }
`;

const Foot = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: ${space.lg};
`;

const FootLinks = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${space.lg};
`;

const Failed = styled.span`
  font-size: ${fontSize.sm};
  color: ${variableForeground};
`;

/**
 * The connection the router is on its way to, if any.
 *
 * Read-only: the cards stay plain `Link`s, and the state clears itself when the
 * navigation ends — whether it lands, fails on a timeout, or is replaced by a
 * click on another card.
 */
function usePendingConnectionSlug(): string | undefined {
  const navigation = useNavigation();

  if (navigation.state === 'idle') {
    return undefined;
  }

  return matchPath(
    '/connections/:connectionSlug/*',
    navigation.location.pathname
  )?.params.connectionSlug;
}

/** The saved connections as cards, grouped, each opened in one click or one key; the form has its own page. */
function ConnectionPage(): JSX.Element {
  const { t } = useTranslation();
  const pendingConnectionSlug = usePendingConnectionSlug();
  const [query, setQuery] = useState('');
  const page = useRef<HTMLDivElement>(null);
  const filter = useRef<InputRef>(null);
  const sample = useSampleDatabase();
  const connections: Array<EncryptedConnectionObject> = Object.values(
    useConfiguration().configuration.connections
  );
  const cardSize =
    connections.length <= LARGE_CARDS_UP_TO ? CardSize.Large : CardSize.Compact;
  const pasted = parseConnectionUrl(query);
  const { ungrouped, groups } = groupConnections(
    filterConnections(connections, query, (engine) =>
      t('connection.engine.name', { engine })
    )
  );
  const shown = [...ungrouped, ...groups.flatMap((group) => group.connections)];

  useConnectionShortcuts({
    page,
    filter,
    cardUrls: shown
      .slice(0, SHORTCUT_COUNT)
      .map(({ slug }) => `/connections/${slug}`),
    clearFilter: () => setQuery(''),
  });

  if (connections.length === 0) {
    return <Welcome />;
  }

  const cards = (members: Array<EncryptedConnectionObject>) => (
    <Grid $size={cardSize}>
      {members.map((connection) => {
        const position = shown.indexOf(connection) + 1;

        return (
          <ConnectionCard
            key={connection.slug}
            connection={connection}
            size={cardSize}
            shortcut={position <= SHORTCUT_COUNT ? position : undefined}
            pending={connection.slug === pendingConnectionSlug}
          />
        );
      })}
    </Grid>
  );

  return (
    <Scroller ref={page}>
      <Column>
        <RegionGroup>
          <Title>{t('connection.list.title')}</Title>
          <RegionMeta>
            {t('connection.list.count', { count: connections.length })}
          </RegionMeta>
        </RegionGroup>

        <Input
          ref={filter}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          prefix={<SearchOutlined />}
          placeholder={t('connection.list.filter', {
            count: connections.length,
          })}
          aria-label={t('connection.list.filter', {
            count: connections.length,
          })}
          allowClear
        />

        {ungrouped.length > 0 && cards(ungrouped)}

        {groups.map(({ name, connections: members }) => (
          <Group key={name} aria-label={name}>
            <GroupHeader>
              <RegionName>{name}</RegionName>
              <RegionMeta>{members.length}</RegionMeta>
              <Rule />
              <QuietLink
                to={`/connect/create?group=${encodeURIComponent(name)}`}
              >
                + {t('connection.list.addToGroup', { group: name })}
              </QuietLink>
            </GroupHeader>
            {cards(members)}
          </Group>
        ))}

        {pasted ? (
          // a URL pasted again starts the card afresh
          <PastedUrlCard key={query} url={query} fields={pasted} />
        ) : (
          shown.length === 0 && (
            <RegionMeta>{t('connection.list.noMatch', { query })}</RegionMeta>
          )
        )}

        {cardSize === CardSize.Large && (
          <AddTile to="/connect/create">+ {t('connect.new')}</AddTile>
        )}

        <Foot>
          <FootLinks>
            {cardSize === CardSize.Compact && (
              <QuietLink to="/connect/create">+ {t('connect.new')}</QuietLink>
            )}
            <QuietButton
              type="button"
              disabled={sample.pending}
              onClick={sample.open}
            >
              {t('connection.sample.open')}
            </QuietButton>
            {sample.failed && (
              <Failed role="alert">{t('connection.sample.failed')}</Failed>
            )}
          </FootLinks>
          <RegionMeta>{t('connection.list.keys')}</RegionMeta>
        </Foot>
      </Column>
    </Scroller>
  );
}

export default ConnectionPage;
