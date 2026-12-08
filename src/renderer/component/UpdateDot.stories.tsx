import type { Meta, StoryObj } from '@storybook/react-vite';
import { Layout } from 'antd';
import reactRouterDecorator from '../../../.storybook/decorators/reactRouterDecorator';
import { UpdateStatus, UpdateStep } from '../../main-process/updateStatus';
import { Brand, BrandGroup, TitleBar, TitleGroup } from './Style/TitleBar';
import UpdateDot from './UpdateDot';

/** the mark where it lives: on the brand, in the bar that sizes it */
function Demo({ updateStatus }: { updateStatus: UpdateStatus }) {
  return (
    <Layout>
      <TitleBar>
        <TitleGroup>
          <BrandGroup>
            <Brand to="/">Tiana Tables</Brand>
            <UpdateDot updateStatus={updateStatus} />
          </BrandGroup>
        </TitleGroup>
      </TitleBar>
    </Layout>
  );
}

const RELEASE_URL = 'https://github.com/jdeniau/tiana-tables/releases/latest';

const meta: Meta<typeof Demo> = {
  component: Demo,
  args: {
    updateStatus: {
      available: true,
      step: UpdateStep.Download,
      version: '1.3.0',
      releaseUrl: RELEASE_URL,
      installSource: 'linuxPackage',
    },
  },
  parameters: { layout: 'fullscreen' },
  // the brand is a link, so the bar needs a router
  decorators: [reactRouterDecorator],
};

export default meta;
type Story = StoryObj<typeof Demo>;

/** Nothing to install: the brand carries no mark. */
export const UpToDate: Story = {
  args: {
    updateStatus: { available: false },
  },
};

export const DownloadedPackage: Story = {};

export const AppImage: Story = {
  args: {
    updateStatus: {
      available: true,
      step: UpdateStep.Download,
      version: '1.3.0',
      releaseUrl: RELEASE_URL,
      installSource: 'appimage',
    },
  },
};

/** Windows/macOS: shown once the auto-updater failed, as it installs the version otherwise. */
export const AutomaticUpdateFailed: Story = {
  args: {
    updateStatus: {
      available: true,
      step: UpdateStep.Download,
      version: '1.3.0',
      releaseUrl: RELEASE_URL,
      installSource: 'selfUpdating',
    },
  },
};

/** Windows/macOS: the auto-updater downloaded it, a click restarts on it. */
export const ReadyToRestart: Story = {
  args: {
    updateStatus: { available: true, step: UpdateStep.Restart },
  },
};

/** Unknown packaging: the message must stay true whatever the real situation. */
export const UnknownSource: Story = {
  args: {
    updateStatus: {
      available: true,
      step: UpdateStep.Download,
      version: '1.3.0',
      releaseUrl: RELEASE_URL,
      installSource: 'unknown',
    },
  },
};

/** A store already handles it: no mark at all. */
export const StoreManaged: Story = {
  args: {
    updateStatus: {
      available: true,
      step: UpdateStep.Download,
      version: '1.3.0',
      releaseUrl: RELEASE_URL,
      installSource: 'flatpak',
    },
  },
};
