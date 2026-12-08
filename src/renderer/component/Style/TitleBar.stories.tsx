import { SettingOutlined } from '@ant-design/icons';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button, Layout } from 'antd';
import { useTheme } from 'styled-components';
import reactRouterDecorator from '../../../../.storybook/decorators/reactRouterDecorator';
import {
  ConnectionColor,
  ConnectionColorKind,
} from '../../../configuration/connectionColor';
import { resolveConnectionTint } from '../../theme/connectionTint';
import { TabStrip, TabStripClosableLink, TabStripItem } from './TabStrip';
import { Brand, TitleBar, TitleGroup } from './TitleBar';

const CONNECTIONS = ['local (dev)', 'staging', 'production'];

/**
 * The frame with production active: each connection carries its own colour,
 * the active one filled with it over the rule it thickens, the others as a
 * rule along their top.
 */
function Demo({
  colors = {},
}: {
  colors?: Partial<Record<string, ConnectionColor>>;
}) {
  const theme = useTheme();
  const activeTint = resolveConnectionTint(colors.production, theme);

  return (
    <Layout>
      <TitleBar $ruleColor={activeTint?.background}>
        <TitleGroup>
          <Brand to="/">Tiana Tables</Brand>
          <Button type="text" size="small" icon={<SettingOutlined />} />
          <TabStrip $caps $framed $stretch>
            {CONNECTIONS.map((name) => (
              <TabStripClosableLink
                key={name}
                active={name === 'production'}
                tint={resolveConnectionTint(colors[name], theme)}
                to={`/connections/${name}`}
                onClose={() => {}}
                closeLabel="Close connection"
              >
                {name}
              </TabStripClosableLink>
            ))}
          </TabStrip>
        </TitleGroup>

        <TitleGroup>
          <TabStrip $caps>
            <TabStripItem active={false} plain>
              SQL
            </TabStripItem>
          </TabStrip>
        </TitleGroup>
      </TitleBar>
    </Layout>
  );
}

const meta: Meta<typeof Demo> = {
  component: Demo,
  parameters: { layout: 'fullscreen' },
  // the brand is a link, so the bar needs a router
  decorators: [reactRouterDecorator],
};

export default meta;
type Story = StoryObj<typeof Demo>;

/** no colour on any connection: the bar is the palette's own */
export const Plain: Story = {};

/** base08 [errors and deletions] on production, base0B [strings] on local, base09 [constants] on staging */
export const PaletteColours: Story = {
  args: {
    colors: {
      production: { kind: ConnectionColorKind.Palette, slot: 'base08' },
      staging: { kind: ConnectionColorKind.Palette, slot: 'base09' },
      'local (dev)': { kind: ConnectionColorKind.Palette, slot: 'base0B' },
    },
  },
};

/** the active connection has no colour: the bar keeps its hairline, the others their rule */
export const ActiveWithoutColour: Story = {
  args: {
    colors: {
      'local (dev)': { kind: ConnectionColorKind.Palette, slot: 'base0B' },
    },
  },
};

/** a colour of one's own, dark: the text of the tab goes to base07 [emphasis] */
export const DarkCustomColour: Story = {
  args: {
    colors: {
      production: { kind: ConnectionColorKind.Custom, hex: '#4b0d1f' },
    },
  },
};

/** a colour of one's own, pale: the text of the tab goes to base00 [background] */
export const PaleCustomColour: Story = {
  args: {
    colors: {
      production: { kind: ConnectionColorKind.Custom, hex: '#f6c9a8' },
    },
  },
};
