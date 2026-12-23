import {
  type JSX,
  type ReactNode,
  type RefObject,
  useEffect,
  useEffectEvent,
  useRef,
} from 'react';
import { ArrowLeftOutlined } from '@ant-design/icons';
import { Divider, Flex } from 'antd';
import { useLocation, useNavigate } from 'react-router';
import { styled } from 'styled-components';
import packageJson from '../../../../package.json';
import { useConfiguration } from '../../../contexts/ConfigurationContext';
import { useConnectionContext } from '../../../contexts/ConnectionContext';
import { useTranslation } from '../../../i18n';
import { settingsOrigin } from '../../settingsOrigin';
import { space } from '../../theme';
import ButtonLink from '../ButtonLink';
import ClearQueryHistory from '../ClearQueryHistory';
import { KeyboardShortcut } from '../KeyboardShortcut';
import LangSelector from '../LangSelector';
import { Page, PageColumn, PageTitle } from '../Style/Page';
import { RegionName } from '../Style/Region';
import ThemeSelector from '../ThemeSelector';
import SettingRow from './SettingRow';

/** focused as a whole, so without a ring */
const FocusablePage = styled(Page)`
  outline: none;
`;

/** Escape leaves the page, unless a list, a dialog or the find bar is there to take it. */
function useEscape(
  page: RefObject<HTMLElement | null>,
  onEscape: () => void
): void {
  const handleKeyDown = useEffectEvent((event: KeyboardEvent): void => {
    const { target } = event;
    const onPage =
      target === document.body ||
      (target instanceof Node && Boolean(page.current?.contains(target)));

    if (event.key === 'Escape' && !event.defaultPrevented && onPage) {
      onEscape();
    }
  });

  useEffect(() => {
    // the menu button would otherwise keep the focus, and Escape with it
    page.current?.focus();

    const listener = (event: KeyboardEvent): void => handleKeyDown(event);
    window.addEventListener('keydown', listener);

    return () => window.removeEventListener('keydown', listener);
  }, [page]);
}

function Section({
  name,
  children,
}: {
  name: string;
  children: ReactNode;
}): JSX.Element {
  return (
    <Flex vertical gap={space.lg} component="section" aria-label={name}>
      <Divider titlePlacement="start">
        <RegionName>{name}</RegionName>
      </Divider>
      {children}
    </Flex>
  );
}

/** The settings, a row each under the part of the app they change, and the way back to the page they were opened over. */
export default function SettingsPage(): JSX.Element {
  const { t } = useTranslation();
  const { configuration } = useConfiguration();
  const { connectionSlugList } = useConnectionContext();
  const navigate = useNavigate();
  const page = useRef<HTMLDivElement>(null);
  const origin = settingsOrigin(useLocation().state, connectionSlugList);
  const back = origin?.to ?? '/connect';

  useEscape(page, () => navigate(back));

  return (
    <FocusablePage ref={page} tabIndex={-1}>
      <PageColumn>
        <Flex>
          <ButtonLink
            type="text"
            size="small"
            icon={<ArrowLeftOutlined aria-hidden />}
            to={back}
          >
            {origin
              ? t('settings.back', {
                  name:
                    configuration.connections[origin.connectionSlug]?.name ??
                    origin.connectionSlug,
                })
              : t('connection.failed.back')}
            <KeyboardShortcut pressedKey="Esc" />
          </ButtonLink>
        </Flex>

        <PageTitle>{t('settings.title')}</PageTitle>

        <Section name={t('settings.interface')}>
          <SettingRow label={t('language.switch.label')}>
            <LangSelector />
          </SettingRow>
          <SettingRow
            label={t('theme.switch.label')}
            description={t('settings.theme.description')}
          >
            <ThemeSelector />
          </SettingRow>
        </Section>

        <Section name={t('settings.sqlEditor')}>
          <SettingRow
            label={t('settings.queryHistory.label')}
            description={t('settings.queryHistory.description')}
          >
            <ClearQueryHistory />
          </SettingRow>
        </Section>

        <Section name={t('settings.about')}>
          <SettingRow label={t('settings.about.version')}>
            {packageJson.version}
          </SettingRow>
        </Section>
      </PageColumn>
    </FocusablePage>
  );
}
