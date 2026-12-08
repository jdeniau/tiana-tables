import type { Meta, StoryObj } from '@storybook/react-vite';
import { Layout } from 'antd';
import { expect, fn, userEvent } from 'storybook/test';
import { STORY_CONNECTION } from '../../../../.storybook/decorators/connectionDecorator';
import reactRouterDecorator from '../../../../.storybook/decorators/reactRouterDecorator';
import { ConnectionColorKind } from '../../../configuration/connectionColor';
import {
  testables,
  useConfiguration,
} from '../../../contexts/ConfigurationContext';
import { ConnectionContext } from '../../../contexts/ConnectionContext';
import { Brand, TitleBar, TitleGroup } from '../Style/TitleBar';
import Nav from './Nav';

const { ConfigurationContext } = testables;

const closeConnection = fn();

const meta: Meta<typeof Nav> = {
  component: Nav,
  parameters: { layout: 'fullscreen' },
  // the first decorator is the innermost: the title bar holds the nav, the
  // router wraps everything, since the brand is a link too
  decorators: [
    (Story) => (
      <Layout>
        <TitleBar>
          <TitleGroup>
            <Brand to="/">Tiana Tables</Brand>
            <Story />
          </TitleGroup>
        </TitleBar>
      </Layout>
    ),
    (Story) => (
      <ConnectionContext
        value={{
          currentConnectionSlug: 'production',
          connectionSlugList: ['test', 'production', 'staging', 'development'],
          addConnectionToList: () => {},
          closeConnection,
        }}
      >
        <Story />
      </ConnectionContext>
    ),
    reactRouterDecorator,
  ],
};

export default meta;
type Story = StoryObj<typeof Nav>;

export const Primary: Story = {
  render: () => <Nav />,
};

export const CloseConnection: Story = {
  render: () => <Nav />,
  play: async ({ canvas }) => {
    closeConnection.mockClear();
    const crosses = canvas.getAllByRole('button', {
      name: 'Close connection',
    });

    await userEvent.click(crosses[2]);
    await expect(closeConnection).toHaveBeenLastCalledWith('staging');

    await userEvent.pointer({
      keys: '[MouseMiddle]',
      target: canvas.getByText('development'),
    });
    await expect(closeConnection).toHaveBeenLastCalledWith('development');
    await expect(closeConnection).toHaveBeenCalledTimes(2);
  },
};

/** production in base08 [errors and deletions], development in base0B [strings], test without a colour */
function WithColouredConnections(Story: () => React.ReactElement) {
  const value = useConfiguration();
  const connection = (name: string) => ({
    ...STORY_CONNECTION,
    name,
    slug: name,
  });

  return (
    <ConfigurationContext
      value={{
        ...value,
        configuration: {
          ...value.configuration,
          connections: {
            test: connection('test'),
            production: {
              ...connection('production'),
              color: { kind: ConnectionColorKind.Palette, slot: 'base08' },
            },
            development: {
              ...connection('development'),
              color: { kind: ConnectionColorKind.Palette, slot: 'base0B' },
            },
          },
        },
      }}
    >
      <Story />
    </ConfigurationContext>
  );
}

/** each tab keeps its own colour: the active one filled with it, another as a rule along its top */
export const ColouredConnections: Story = {
  render: () => <Nav />,
  decorators: [WithColouredConnections],
  play: async ({ canvas }) => {
    const tab = (name: string) =>
      canvas.getByRole('link', { name }).parentElement as HTMLElement;

    // Dracula, the stories' theme: base08 is #ff5555, base0B #f1fa8c
    await expect(getComputedStyle(tab('production')).backgroundColor).toBe(
      'rgb(255, 85, 85)'
    );
    await expect(getComputedStyle(tab('development')).boxShadow).toBe(
      'rgb(241, 250, 140) 0px 3px 0px 0px inset'
    );
    await expect(getComputedStyle(tab('test')).boxShadow).toBe('none');
  },
};
