import type { Meta, StoryObj } from '@storybook/react-vite';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { expect, screen, waitFor } from 'storybook/test';
import { STORY_CONNECTION } from '../../../../.storybook/decorators/connectionDecorator';
import { ConnectionContext } from '../../../contexts/ConnectionContext';
import SettingsPage from './SettingsPage';

const TABLE_PAGE = {
  pathname: `/connections/${STORY_CONNECTION.slug}/public/tables/orders`,
  search: '?where=id',
};

/** The page the settings were left for. */
function Landed() {
  const { pathname, search } = useLocation();

  return (
    <output>
      {pathname}
      {search}
    </output>
  );
}

const meta: Meta<typeof SettingsPage> = {
  component: SettingsPage,
  parameters: {
    layout: 'fullscreen',
    from: TABLE_PAGE,
    connectionSlugList: [STORY_CONNECTION.slug],
  },
  decorators: [
    (Story, { parameters: { from, connectionSlugList } }) => (
      <ConnectionContext
        value={{
          currentConnectionSlug: null,
          connectionSlugList,
          addConnectionToList: () => {},
          closeConnection: () => {},
        }}
      >
        <MemoryRouter
          initialEntries={[{ pathname: '/settings', state: { from } }]}
        >
          <Routes>
            <Route path="/settings" element={<Story />} />
            <Route path="*" element={<Landed />} />
          </Routes>
        </MemoryRouter>
      </ConnectionContext>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof SettingsPage>;

/** Opened over a table: the way back names its connection. */
export const Default: Story = {};

export const French: Story = { globals: { locale: 'fr' } };

/** The link leads to the page the settings were opened over, its filter included. */
export const BackToTheTable: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('link', { name: `Back to ${STORY_CONNECTION.name} ESC` })
    );

    await expect(canvas.getByRole('status')).toHaveTextContent(
      `${TABLE_PAGE.pathname}${TABLE_PAGE.search}`
    );
  },
};

/** Its connection closed since, the table is not opened again: the way back is the connection list. */
export const ConnectionClosed: Story = {
  parameters: { connectionSlugList: [] },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(
      canvas.getByRole('link', { name: 'Back to connections ESC' })
    );

    await expect(canvas.getByRole('status')).toHaveTextContent('/connect');
  },
};

/** Escape with the `keyCode` rc-select matches on, which `userEvent` never sets. */
function pressEscape(): void {
  document.activeElement?.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: 'Escape',
      code: 'Escape',
      keyCode: 27,
      bubbles: true,
      cancelable: true,
    })
  );
}

/** Escape closes an open list, then leaves the page. */
export const EscapeLeaves: Story = {
  play: async ({ canvas, userEvent }) => {
    const theme = canvas.getByRole('combobox', { name: 'Theme' });

    await userEvent.click(theme);
    await waitFor(() => expect(theme).toHaveAttribute('aria-expanded', 'true'));
    pressEscape();
    await waitFor(() =>
      expect(theme).toHaveAttribute('aria-expanded', 'false')
    );
    await expect(canvas.queryByRole('status')).toBeNull();

    pressEscape();
    await expect(await canvas.findByRole('status')).toHaveTextContent(
      TABLE_PAGE.pathname
    );
  },
};

/** Escape closes the confirmation, not the page under it. */
export const EscapeOnDialog: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'Clear…' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Clear' })).toHaveFocus()
    );
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await expect(canvas.queryByRole('status')).toBeNull();
  },
};
