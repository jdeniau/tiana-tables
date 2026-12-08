import type { Meta, StoryObj } from '@storybook/react-vite';
import { action } from 'storybook/actions';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import reactRouterDecorator from '../../../../.storybook/decorators/reactRouterDecorator';
import { testables } from '../../../contexts/ConfigurationContext';
import { ConnectionFailure } from '../../../sql/connectionError';
import { DatabaseEngine } from '../../../sql/engine';
import { SslMode } from '../../../sql/sslMode';
import { Centered } from '../Style/Region';
import ConnectionForm from './ConnectionForm';

const { ConfigurationContext } = testables;

const addConnectionToConfig = fn();

const meta: Meta<typeof ConnectionForm> = {
  component: ConnectionForm,
  decorators: [
    (Story) => (
      <Centered style={{ height: '90vh' }}>
        <Story />
      </Centered>
    ),
    reactRouterDecorator,
    (Story, { globals: { theme, locale } }) => (
      <ConfigurationContext
        value={{
          configuration: {
            version: 1,
            theme,
            locale,
            connections: {},
          },
          addConnectionToConfig: (connection) => {
            action('addConnectionToConfig')(connection);
            addConnectionToConfig(connection);
          },
          setActiveDatabase: (connectionName, value) => {
            action('setActiveDatabase')(connectionName, value);
          },
          setActiveTable: (connectionName, database, tableName) => {
            action('setActiveTable')(connectionName, database, tableName);
          },
          setPanelSize: (panel, size) => {
            action('setPanelSize')(panel, size);
          },
          setDateDisplay: (dateDisplay) => {
            action('setDateDisplay')(dateDisplay);
          },
          editConnection: (name, connection) => {
            action('editConnection')(name, connection);
          },
          deleteConnection: async (slug) => {
            action('deleteConnection')(slug);
          },
          changeLanguage: (language) => {
            action('changeLanguage')(language);
          },
        }}
      >
        <Story />
      </ConfigurationContext>
    ),
  ],
};

export default meta;
type Story = StoryObj<typeof ConnectionForm>;

/*
 *👇 Render functions are a framework specific feature to allow you control on how the component renders.
 * See https://storybook.js.org/docs/api/csf
 * to learn how to use render functions.
 */
export const Create: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await userEvent.type(
      canvas.getByRole('textbox', {
        name: /name/i,
      }),
      'some personnal name'
    );

    const host = canvas.getByRole('textbox', {
      name: /host/i,
    });

    await userEvent.clear(host);

    await userEvent.type(host, 'my.database.com');

    await userEvent.click(canvas.getByText(/Save and connect/i));

    // antd validates the fields before it submits, asynchronously
    await waitFor(() =>
      expect(addConnectionToConfig).toHaveBeenCalledWith({
        host: 'my.database.com',
        name: 'some personnal name',
        engine: DatabaseEngine.MySQL,
        password: '',
        port: 3306,
        user: 'root',
        ssl: SslMode.Disable,
      })
    );
  },
};

/** a pasted URL fills the form at once; a typed one on Enter, which does not submit */
export const CreateFromUrl: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const url = canvas.getByRole('textbox', { name: 'Connection URL' });
    const submittedBefore = addConnectionToConfig.mock.calls.length;

    await userEvent.click(url);
    await userEvent.paste(
      'postgres://lefil:s%40cret@db.lefil.internal:5433/le_fil?sslmode=require'
    );

    await expect(url).toHaveValue('');
    await expect(canvas.getByRole('textbox', { name: 'Name' })).toHaveValue(
      'db.lefil.internal'
    );

    await userEvent.type(url, 'postgres://lefil@db.lefil.internal:5434{Enter}');

    await expect(canvas.getByRole('spinbutton', { name: 'Port' })).toHaveValue(
      '5434'
    );

    await userEvent.click(canvas.getByText(/Save and connect/i));

    await waitFor(() =>
      expect(addConnectionToConfig).toHaveBeenCalledWith({
        name: 'db.lefil.internal',
        engine: DatabaseEngine.PostgreSQL,
        host: 'db.lefil.internal',
        port: 5434,
        user: 'lefil',
        // the second URL held none, so the first one's stays
        password: 's@cret',
        database: 'le_fil',
        ssl: SslMode.Require,
      })
    );
    // the Enter that filled did not submit too
    await expect(addConnectionToConfig.mock.calls.length).toBe(
      submittedBefore + 1
    );
  },
};

export const Edit: Story = {
  args: {
    connection: {
      name: 'test',
      engine: DatabaseEngine.MySQL,
      slug: 'test',
      host: 'localhost',
      port: 3307,
      user: 'test-user',
      password: '',
      group: 'Client A',
    },
  },
};

/** the confirmation the Delete button opens, over the form */
export const ConfirmDelete: Story = {
  args: Edit.args,
  play: async ({ canvasElement }) => {
    await userEvent.click(
      within(canvasElement).getByRole('button', { name: 'Delete' })
    );

    // the dialog is portalled out of the canvas
    const dialog = await within(document.body).findByRole('dialog');

    await expect(
      within(dialog).getByRole('button', { name: 'Delete' })
    ).toHaveFocus();
  },
};

export const EditThroughSsh: Story = {
  args: {
    connection: {
      name: 'mysql via SSH (dev)',
      engine: DatabaseEngine.MySQL,
      slug: 'mysql-via-ssh-dev',
      host: 'mysql',
      port: 3306,
      user: 'root',
      password: '',
      ssh: { host: '127.0.0.1', port: 12222, user: 'dev' },
    },
  },
};

/** a file engine asks for its file alone: no server, route, encryption or account */
export const CreateSqlite: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await userEvent.click(canvas.getByText('SQLite'));
    await userEvent.type(
      canvas.getByRole('textbox', { name: /name/i }),
      'notes (dev)'
    );
    await userEvent.type(
      canvas.getByRole('textbox', { name: /file/i }),
      '/home/me/notes.db'
    );

    await expect(canvas.queryByRole('textbox', { name: /host/i })).toBeNull();

    await userEvent.click(canvas.getByText(/Save and connect/i));

    await waitFor(() =>
      expect(addConnectionToConfig).toHaveBeenCalledWith({
        name: 'notes (dev)',
        engine: DatabaseEngine.SQLite,
        file: '/home/me/notes.db',
      })
    );
  },
};

export const EditSqlite: Story = {
  args: {
    connection: {
      name: 'notes (dev)',
      engine: DatabaseEngine.SQLite,
      slug: 'notes-dev',
      file: '/home/me/notes.db',
    },
  },
};

/** the server let the fields in: said beside the buttons, until a field changes */
export const TestSucceeded: Story = {
  args: Edit.args,
  beforeEach: () => {
    window.sql = { ...window.sql, testConnection: async () => {} };
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await userEvent.click(
      canvas.getByRole('button', { name: 'Test connection' })
    );

    await expect(await canvas.findByRole('status')).toHaveTextContent(
      'Connection succeeded.'
    );
  },
};

/** why the server refused, in the words of the connection failure page, then its own */
export const TestFailed: Story = {
  args: Edit.args,
  beforeEach: () => {
    window.sql = {
      ...window.sql,
      testConnection: () =>
        Promise.reject({
          name: 'Error',
          message:
            "Access denied for user 'test-user'@'172.18.0.1' (using password: YES)",
          kind: 'connection',
          reason: ConnectionFailure.accessDenied,
          host: 'localhost',
          port: 3307,
          timeoutMs: 10_000,
        }),
    };
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    await userEvent.click(
      canvas.getByRole('button', { name: 'Test connection' })
    );

    await waitFor(() =>
      expect(canvas.getByRole('status')).toHaveTextContent(
        'The server rejected these credentials.'
      )
    );
  },
};
