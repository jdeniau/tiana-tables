import { type JSX, useState } from 'react';
import { LinkOutlined } from '@ant-design/icons';
import { Input } from 'antd';
import { Link } from 'react-router-dom';
import { keyframes, styled } from 'styled-components';
import { useTranslation } from '../../../i18n';
import { DatabaseEngine } from '../../../sql/engine';
import {
  accent,
  background,
  brand,
  commentForeground,
  constantForeground,
  display,
  displayWeight,
  emphasisForeground,
  fontSize,
  keywordForeground,
  selection,
  space,
  variableForeground,
} from '../../theme';
import { ActionButton } from '../Style/ActionButton';
import { RegionMeta } from '../Style/Region';
import { fill } from '../Style/fill';
import EngineIcon from './EngineIcon';
import PastedUrlCard from './PastedUrlCard';
import { parseConnectionUrl } from './connectionUrl';
import { useSampleDatabase } from './useSampleDatabase';

/** the engines a first connection starts on, in the order offered */
const ENGINES = [
  DatabaseEngine.MySQL,
  DatabaseEngine.PostgreSQL,
  DatabaseEngine.SQLite,
] as const;

/** below it, the poster gives its room to the first connection */
const POSTER_FROM = '720px';

const Page = styled.div`
  ${fill}
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);

  @media (max-width: ${POSTER_FROM}) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

/** The same dots as the SQL editor's, wider apart: the grid the data is not on yet. */
const Poster = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${space.lg};
  padding: ${space.xl};
  border-right: 1px solid ${commentForeground};
  background-image: radial-gradient(
    color-mix(in srgb, ${selection} 80%, transparent) 1px,
    transparent 1.5px
  );
  background-size: ${space.xl} ${space.xl};

  @media (max-width: ${POSTER_FROM}) {
    display: none;
  }
`;

const Brand = styled.h1`
  margin: 0;
  font-family: ${brand};
  font-size: ${fontSize.poster};
  font-weight: normal;
  line-height: 0.92;
  color: ${emphasisForeground};
`;

const typing = keyframes`
  from { width: 0; }
`;

const blink = keyframes`
  50% { border-color: transparent; }
`;

/** A query typed out once, its caret left blinking after it. */
const Query = styled.code<{ $length: number }>`
  width: ${({ $length }) => $length + 1}ch;
  overflow: hidden;
  white-space: nowrap;
  border-right: 2px solid ${accent};
  font-family: inherit;
  font-size: ${fontSize.lg};
  animation:
    ${typing} 2.6s steps(${({ $length }) => $length}) 0.4s backwards,
    ${blink} 0.9s step-end infinite;

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`;

const Keyword = styled.span`
  color: ${keywordForeground};
`;

const Constant = styled.span`
  color: ${constantForeground};
`;

const PosterFoot = styled(RegionMeta)`
  margin-top: auto;
`;

const Start = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${space.lg};
  min-height: 0;
  padding: ${space.xl};
  overflow: auto;
  scrollbar-width: thin;
  scrollbar-color: ${selection} ${background};
`;

const Title = styled.h2`
  margin: 0;
  font-family: ${display};
  font-weight: ${displayWeight};
  font-size: ${fontSize.xxl};
  line-height: 1.1;
  color: ${emphasisForeground};
`;

const Engines = styled.nav`
  display: flex;
  flex-direction: column;
`;

const Engine = styled(Link)`
  display: grid;
  grid-template-columns: ${space.xl} 1fr auto;
  align-items: center;
  gap: ${space.md};
  padding: ${space.md} 0;
  border-bottom: 1px solid ${commentForeground};
  color: ${commentForeground};
  text-decoration: none;

  &:first-child {
    border-top: 1px solid ${commentForeground};
  }

  &:hover {
    color: ${commentForeground};
    text-decoration: none;
  }
`;

const EngineName = styled.span`
  display: block;
  font-family: ${display};
  font-weight: ${displayWeight};
  font-size: ${fontSize.lg};
  color: ${emphasisForeground};
`;

/** in the accent, and a step forward, on the engine the mouse is on */
const Arrow = styled.span`
  ${Engine}:hover &,
  ${Engine}:focus-visible & {
    color: ${accent};
    transform: translateX(${space.xs});
  }
`;

const Sample = styled.section`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: ${space.md};
  padding: ${space.md} ${space.lg};
  border: 1px solid ${commentForeground};
`;

const SampleTitle = styled.h3`
  margin: 0;
  font-size: inherit;
  font-weight: inherit;
  color: ${emphasisForeground};
`;

const Invalid = styled.span`
  font-size: ${fontSize.sm};
  color: ${variableForeground};
`;

/** The home page before any connection: the poster, and the three ways to a first one. */
export default function Welcome(): JSX.Element {
  const { t } = useTranslation();
  const [url, setUrl] = useState('');
  const pasted = parseConnectionUrl(url);
  const sample = useSampleDatabase();
  const table = t('connection.welcome.table');
  const query = ['SELECT', '*', 'FROM', table, 'LIMIT', '1;'].join(' ');

  const choices = (
    <>
      <RegionMeta>{t('connection.welcome.engines')}</RegionMeta>
      <Engines>
        {ENGINES.map((engine) => (
          <Engine key={engine} to={`/connect/create?engine=${engine}`}>
            <EngineIcon engine={engine} />
            <span>
              <EngineName>{t('connection.engine.name', { engine })}</EngineName>
              <RegionMeta>
                {t('connection.welcome.engine', { engine })}
              </RegionMeta>
            </span>
            <Arrow>→</Arrow>
          </Engine>
        ))}
      </Engines>

      <Sample aria-labelledby="sample-title">
        <div>
          <SampleTitle id="sample-title">
            {t('connection.sample.title')}
          </SampleTitle>
          <RegionMeta>{t('connection.sample.description')}</RegionMeta>
          {sample.failed && (
            <Invalid role="alert">{t('connection.sample.failed')}</Invalid>
          )}
        </div>
        <ActionButton loading={sample.pending} onClick={sample.open}>
          {t('connection.sample.explore')}
        </ActionButton>
      </Sample>
    </>
  );

  return (
    <Page>
      <Poster>
        <Brand>
          Tiana
          <br />
          Tables
        </Brand>
        <Query $length={query.length} aria-label={query}>
          <Keyword>SELECT</Keyword> * <Keyword>FROM</Keyword> {table}{' '}
          <Keyword>LIMIT</Keyword> <Constant>1</Constant>;
        </Query>
        <PosterFoot>
          {ENGINES.map((engine) =>
            t('connection.engine.name', { engine })
          ).join(' · ')}
        </PosterFoot>
      </Poster>

      <Start>
        <Title>{t('connection.welcome.title')}</Title>

        <Input
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          prefix={<LinkOutlined />}
          placeholder={t('connection.welcome.url')}
          aria-label={t('connection.form.url.label')}
          allowClear
          autoFocus
        />

        {pasted ? (
          // a URL pasted again starts the card afresh
          <PastedUrlCard key={url} url={url} fields={pasted} />
        ) : url.trim() === '' ? (
          choices
        ) : (
          <Invalid role="alert">{t('connection.form.url.invalid')}</Invalid>
        )}
      </Start>
    </Page>
  );
}
