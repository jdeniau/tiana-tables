import { type JSX, useRef, useState } from 'react';
import { SearchOutlined } from '@ant-design/icons';
import { Button, Divider, Flex, Input, type InputRef, Typography } from 'antd';
import { matchPath, useNavigation } from 'react-router';
import { styled } from 'styled-components';
import { EncryptedConnectionObject } from '../../../configuration/type';
import { useConfiguration } from '../../../contexts/ConfigurationContext';
import { useTranslation } from '../../../i18n';
import { opensFile } from '../../../sql/engine';
import { space } from '../../theme';
import ButtonLink from '../ButtonLink';
import { Page, PageColumn, PageTitle } from '../Style/Page';
import { RegionGroup, RegionMeta, RegionName } from '../Style/Region';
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
  ).filter((connection) => !(opensFile(connection) && connection.sample));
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
    <Page ref={page}>
      <PageColumn>
        <RegionGroup>
          <PageTitle>{t('connection.list.title')}</PageTitle>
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
          <Flex
            key={name}
            vertical
            gap="small"
            component="section"
            aria-label={name}
          >
            <Divider titlePlacement="start">
              <RegionGroup>
                <RegionName>{name}</RegionName>
                <RegionMeta>{members.length}</RegionMeta>
              </RegionGroup>
            </Divider>
            {cards(members)}
            <Flex>
              <ButtonLink
                type="text"
                size="small"
                to={`/connect/create?group=${encodeURIComponent(name)}`}
              >
                + {t('connection.list.addToGroup', { group: name })}
              </ButtonLink>
            </Flex>
          </Flex>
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
          <ButtonLink type="dashed" block to="/connect/create">
            + {t('connect.new')}
          </ButtonLink>
        )}

        <Flex justify="space-between" align="center" wrap gap="large">
          <Flex align="center" wrap gap="large">
            {cardSize === CardSize.Compact && (
              <ButtonLink type="text" size="small" to="/connect/create">
                + {t('connect.new')}
              </ButtonLink>
            )}
            <Button
              type="text"
              size="small"
              loading={sample.pending}
              onClick={sample.open}
            >
              {t('connection.sample.open')}
            </Button>
            {sample.failed && (
              <Typography.Text type="danger" role="alert">
                {t('connection.sample.failed')}
              </Typography.Text>
            )}
          </Flex>
          <RegionMeta>{t('connection.list.keys')}</RegionMeta>
        </Flex>
      </PageColumn>
    </Page>
  );
}

export default ConnectionPage;
