import { useEffect } from 'react';
import { Layout } from 'antd';
import { Outlet, useMatch, useNavigate } from 'react-router';
import { styled } from 'styled-components';
import { ConfigurationContextProvider } from '../../contexts/ConfigurationContext';
import { useConnectionContext } from '../../contexts/ConnectionContext';
import { useDatabaseContext } from '../../contexts/DatabaseContext';
import { ThemeContextProvider } from '../../contexts/ThemeContext';
import { useTranslation } from '../../i18n';
import AppMenuButton from '../component/AppMenuButton';
import ConnectionStack from '../component/Connection/ConnectionStack';
import ConnectionNav from '../component/Connection/Nav';
import SshQuestions from '../component/Connection/SshQuestions';
import FindBar from '../component/FindBar/FindBar';
import {
  KeyboardShortcutTooltip,
  ShortcutModifier,
} from '../component/KeyboardShortcut';
import PathBar from '../component/PathBar';
import { TabStrip, TabStripLink } from '../component/Style/TabStrip';
import {
  Brand,
  BrandGroup,
  DevModeMark,
  TitleBar,
  TitleGroup,
} from '../component/Style/TitleBar';
import UpdateDot from '../component/UpdateDot';
import { useCurrentConnectionTint } from '../hooks/useCurrentConnectionTint';
import useUpdateStatus from '../hooks/useUpdateStatus';
import { useWindowControlsColors } from '../hooks/useWindowControlsColors';
import { handleSelectAllKey, selectAllFromMenu } from '../selectAll';
import { background } from '../theme';

const Content = styled(Layout.Content)`
  display: flex;
  flex-direction: column;
  background-color: ${background};
`;

/** the way to the SQL page, carrying the pip while the page is open */
function ToggleRawSqlButton() {
  const { currentConnectionSlug } = useConnectionContext();
  const { database } = useDatabaseContext();
  const { t } = useTranslation();
  const onSqlPage =
    useMatch('/connections/:connectionSlug/:databaseName/sql') !== null;

  // The database is part of the link, so there is no SQL page to offer without
  // one: on a connection that failed to open, the slug is in the URL but no
  // database was ever resolved, and the tab would point at `/null/sql`.
  if (!currentConnectionSlug || !database) {
    return null;
  }

  return (
    <TabStrip $caps>
      <KeyboardShortcutTooltip
        modifier={ShortcutModifier.CmdOrCtrl}
        pressedKey="t"
      >
        <TabStripLink
          active={onSqlPage}
          plain
          to={`/connections/${currentConnectionSlug}/${database}/sql`}
        >
          {t('sqlPanel.callerButton')}
        </TabStripLink>
      </KeyboardShortcutTooltip>
    </TabStrip>
  );
}

/** The frame: the brand, the menu and the connections left, the SQL toggle right. */
function AppTitleBar() {
  const updateStatus = useUpdateStatus();
  const ruleColor = useCurrentConnectionTint()?.background;
  const { t } = useTranslation();
  useWindowControlsColors();

  return (
    <TitleBar $ruleColor={ruleColor}>
      <TitleGroup>
        <BrandGroup>
          <Brand to="/">Tiana Tables</Brand>
          {window.isDev && <DevModeMark>{t('titleBar.devMode')}</DevModeMark>}
          <UpdateDot updateStatus={updateStatus} />
        </BrandGroup>
        <AppMenuButton />
        <ConnectionNav />
      </TitleGroup>

      <TitleGroup>
        <ToggleRawSqlButton />
      </TitleGroup>
    </TitleBar>
  );
}

export default function Root() {
  const navigate = useNavigate();

  useEffect(() => {
    console.info(
      `[startup][renderer] root-route-ready: +${Math.round(performance.now())}ms`
    );

    // returned, so the listener is removed with the component
    return window.navigationListener.onNavigate((path) => {
      console.log('onNavigate called with path: ', path);
      navigate(path);
    });
  }, [navigate]);

  useEffect(() => window.editMenu.onSelectAll(selectAllFromMenu), []);

  useEffect(() => {
    window.addEventListener('keydown', handleSelectAllKey);

    return () => window.removeEventListener('keydown', handleSelectAllKey);
  }, []);

  return (
    <ConfigurationContextProvider>
      <ThemeContextProvider>
        <ConnectionStack>
          <Layout>
            <AppTitleBar />
            <PathBar />

            <Content>
              <Outlet />
            </Content>
          </Layout>

          <SshQuestions />
          <FindBar />
        </ConnectionStack>
      </ThemeContextProvider>
    </ConfigurationContextProvider>
  );
}
