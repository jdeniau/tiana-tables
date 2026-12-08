import { useEffect } from 'react';
import { Layout } from 'antd';
import { Outlet, useNavigate } from 'react-router';
import { styled } from 'styled-components';
import { ConfigurationContextProvider } from '../../contexts/ConfigurationContext';
import { ThemeContextProvider } from '../../contexts/ThemeContext';
import { useTranslation } from '../../i18n';
import AppMenuButton from '../component/AppMenuButton';
import ConnectionStack from '../component/Connection/ConnectionStack';
import ConnectionNav from '../component/Connection/Nav';
import SshQuestions from '../component/Connection/SshQuestions';
import FindBar from '../component/FindBar/FindBar';
import PathBar from '../component/PathBar';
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

/** The frame: the brand, the menu and the connections. */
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
