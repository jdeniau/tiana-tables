/** @vitest-environment happy-dom */
import { act } from 'react';
import {
  QueryClientProvider,
  notifyManager,
  onlineManager,
} from '@tanstack/react-query';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from 'styled-components';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { DEFAULT_THEME } from '../../../configuration/themes';
import type { EncryptedConnectionObject } from '../../../configuration/type';
import { testables } from '../../../contexts/ConfigurationContext';
import { ConnectionContext } from '../../../contexts/ConnectionContext';
import { DatabaseEngine } from '../../../sql/engine';
import { createQueryClient } from '../../queryClient';
import Create from '../../routes/connect/create';
import ConnectionForm from './ConnectionForm';

const { ConfigurationContext } = testables;

// tells React this environment wraps its updates in `act`
(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// the default `setTimeout` would deliver a test's answer after `act` returned
notifyManager.setScheduler(queueMicrotask);

let unmount: () => void = () => {};

afterEach(async () => {
  act(() => unmount());
  document.body.innerHTML = '';
  // antd updates a field's error list 10 ms after a submit: past the environment's teardown, it throws on `window`
  await new Promise((resolve) => setTimeout(resolve, 20));
});

/** a field typed into the way a user does, through React's own value setter */
function type(input: HTMLInputElement, text: string): void {
  const setValue = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    'value'
  )?.set;

  setValue?.call(input, text);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

/** the new-connection page, or the edit page with a `connection`, the save spied on */
async function renderForm({
  connection,
  connections = {},
  openSlugs = [],
  url = '/connect/create',
  state,
}: {
  connection?: EncryptedConnectionObject;
  url?: string;
  /** the location's state, as a link of the home page leaves it */
  state?: object;
  connections?: Record<string, object>;
  /** the connections open in the title bar */
  openSlugs?: Array<string>;
} = {}) {
  const addConnectionToConfig = vi.fn();
  const editConnection = vi.fn();
  const deleteConnection = vi.fn().mockResolvedValue(undefined);
  const closeConnection = vi.fn();
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  unmount = () => root.unmount();

  await act(async () => {
    root.render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: url.split('?')[0],
            search: url.split('?')[1] ?? '',
            state,
          },
        ]}
      >
        <QueryClientProvider client={createQueryClient()}>
          <ThemeProvider theme={DEFAULT_THEME}>
            <ConfigurationContext
              value={
                {
                  configuration: { connections },
                  addConnectionToConfig,
                  editConnection,
                  deleteConnection,
                } as never
              }
            >
              <ConnectionContext
                value={
                  {
                    connectionSlugList: openSlugs,
                    closeConnection,
                  } as never
                }
              >
                <Routes>
                  <Route path="/connect" element={<p id="connection-list" />} />
                  {/* a submit navigates away, and the form stays to be submitted again */}
                  <Route
                    path="*"
                    element={
                      connection ? (
                        <ConnectionForm connection={connection} />
                      ) : (
                        <Create />
                      )
                    }
                  />
                </Routes>
              </ConnectionContext>
            </ConfigurationContext>
          </ThemeProvider>
        </QueryClientProvider>
      </MemoryRouter>
    );
  });

  const field = (id: string) =>
    container.querySelector<HTMLInputElement>(`#${id}`);

  const choose = async (label: string) => {
    const option = [...container.querySelectorAll('label')].find(
      (element) => element.textContent === label
    );

    await act(async () => {
      option?.click();
    });
  };

  const submit = async () => {
    await act(async () => {
      container.querySelector('form')!.requestSubmit();
    });

    const save = connection ? editConnection : addConnectionToConfig;

    await vi.waitFor(() => expect(save).toHaveBeenCalled());

    return save.mock.lastCall?.at(-1);
  };

  /** the button of that text, in the form or in a dialog over it */
  const button = (text: string, within: ParentNode = document.body) =>
    [...within.querySelectorAll('button')].find(
      (element) => element.textContent === text
    );

  const click = async (element: HTMLElement | undefined) => {
    await act(async () => {
      element?.click();
    });
  };

  return {
    container,
    field,
    choose,
    submit,
    button,
    click,
    addConnectionToConfig,
    deleteConnection,
    closeConnection,
  };
}

const PROD: EncryptedConnectionObject = {
  name: 'prod (dev)',
  slug: 'prod-dev',
  engine: DatabaseEngine.MySQL,
  host: 'localhost',
  port: 3306,
  user: 'root',
  password: 'ciphertext',
};

/** the confirmation dialog, once open */
function dialog(): HTMLElement | null {
  return document.querySelector('[role="dialog"]');
}

describe('ConnectionForm', () => {
  // an `<Input>` answered the port as text, whatever its type claimed
  test('submits the port typed as a number', async () => {
    const { field, submit } = await renderForm();

    await act(async () => {
      type(field('name')!, 'docker (dev)');
      type(field('port')!, '3307');
    });

    expect(await submit()).toMatchObject({ port: 3307 });
  });

  test('opens on MySQL, with no database to name', async () => {
    const { field, submit } = await renderForm();

    expect(field('database')).toBeNull();

    await act(async () => {
      type(field('name')!, 'docker (dev)');
    });

    const submitted = await submit();

    expect(submitted).toMatchObject({
      engine: 'mysql',
      port: 3306,
      user: 'root',
    });
    expect(submitted).not.toHaveProperty('database');
  });

  test('PostgreSQL brings its own port, superuser and database', async () => {
    const { field, choose, submit } = await renderForm();

    await choose('PostgreSQL');

    expect(field('port')?.value).toBe('5432');
    expect(field('user')?.value).toBe('postgres');
    expect(field('database')?.value).toBe('postgres');

    await act(async () => {
      type(field('name')!, 'pg (dev)');
    });

    expect(await submit()).toMatchObject({
      engine: 'postgresql',
      port: 5432,
      user: 'postgres',
      database: 'postgres',
    });
  });

  // only a value that is still the other engine's default follows the engine
  test('keeps a port and a user the user typed', async () => {
    const { field, choose } = await renderForm();

    await act(async () => {
      type(field('port')!, '15432');
      type(field('user')!, 'admin');
    });

    await choose('PostgreSQL');

    expect(field('port')?.value).toBe('15432');
    expect(field('user')?.value).toBe('admin');
  });

  // the database is dropped with its field, not carried into a MySQL connection
  test('forgets the database when going back to MySQL', async () => {
    const { field, choose, submit } = await renderForm();

    await choose('PostgreSQL');
    await choose('MySQL / MariaDB');

    expect(field('database')).toBeNull();
    expect(field('port')?.value).toBe('3306');

    await act(async () => {
      type(field('name')!, 'docker (dev)');
    });

    expect(await submit()).not.toHaveProperty('database');
  });

  test('connects in the clear unless told otherwise', async () => {
    const { field, submit } = await renderForm();

    await act(async () => {
      type(field('name')!, 'docker (dev)');
    });

    expect(await submit()).toMatchObject({ ssl: 'disable' });
  });

  // what libpq calls `sslmode=require`, as a connection string hands it over
  test('submits the SSL mode chosen, and says what it does', async () => {
    const { container, field, choose, submit } = await renderForm();

    await choose('Required');

    expect(container.textContent).toContain(
      'Encrypted, the server certificate taken as it comes.'
    );

    await act(async () => {
      type(field('name')!, 'prisma');
    });

    expect(await submit()).toMatchObject({ ssl: 'require' });
  });

  test('submits the group typed, without the spaces around it', async () => {
    const { field, submit } = await renderForm();

    await act(async () => {
      type(field('name')!, 'docker (dev)');
      type(field('group')!, '  Client A ');
    });

    expect(await submit()).toMatchObject({ group: 'Client A' });
  });

  test('starts in the group it was added from', async () => {
    const { field, submit } = await renderForm({
      url: '/connect/create?group=A%20%26%20B',
    });

    await act(async () => {
      type(field('name')!, 'docker (dev)');
    });

    expect(await submit()).toMatchObject({ group: 'A & B' });
  });

  test('starts from the URL pasted on the home page', async () => {
    const { submit } = await renderForm({
      state: { url: 'postgres://app:s3cret@db.example:5433/shop' },
    });

    expect(await submit()).toMatchObject({
      name: 'db.example',
      engine: DatabaseEngine.PostgreSQL,
      host: 'db.example',
      port: 5433,
      user: 'app',
      password: 's3cret',
      database: 'shop',
    });
  });

  test('starts on the engine picked on the home page', async () => {
    const { field, submit } = await renderForm({
      url: '/connect/create?engine=postgresql',
    });

    await act(async () => {
      type(field('name')!, 'docker (dev)');
    });

    expect(await submit()).toMatchObject({
      engine: DatabaseEngine.PostgreSQL,
      port: 5432,
      user: 'postgres',
      database: 'postgres',
    });
  });

  test('ignores an engine it does not know', async () => {
    const { field, submit } = await renderForm({
      url: '/connect/create?engine=oracle',
    });

    await act(async () => {
      type(field('name')!, 'docker (dev)');
    });

    expect(await submit()).toMatchObject({
      engine: DatabaseEngine.MySQL,
      port: 3306,
    });
  });

  // the home page is behind it, even before any connection is saved
  test('can always be cancelled', async () => {
    const { button } = await renderForm();

    expect(button('Cancel')).toBeDefined();
  });

  test('a blank group is no group', async () => {
    const { field, submit } = await renderForm();

    await act(async () => {
      type(field('name')!, 'docker (dev)');
      type(field('group')!, '  ');
    });

    expect((await submit()).group).toBeUndefined();
  });

  test('suggests the groups already in use', async () => {
    const { field } = await renderForm({
      connections: {
        prod: { name: 'prod', slug: 'prod', group: 'Client A' },
        other: { name: 'other', slug: 'other', group: 'Client B' },
      },
    });

    await act(async () => {
      type(field('group')!, 'client a');
    });

    const options = [...document.querySelectorAll('[role="option"]')];

    expect(options.map((option) => option.textContent)).toEqual(['Client A']);
  });

  test('connects directly unless told otherwise', async () => {
    const { field, submit } = await renderForm();

    expect(field('ssh_host')).toBeNull();

    await act(async () => {
      type(field('name')!, 'docker (dev)');
    });

    expect(await submit()).not.toHaveProperty('ssh');
  });

  test('a tunnel submits its SSH server alone, leaving the port and user to ~/.ssh/config', async () => {
    const { container, field, choose, submit } = await renderForm();

    await choose('SSH tunnel');

    expect(container.textContent).toContain(
      'Through the ssh command of this machine'
    );

    await act(async () => {
      type(field('name')!, 'through the bastion (dev)');
      type(field('ssh_host')!, 'bastion');
    });

    expect((await submit()).ssh).toEqual({ host: 'bastion' });
  });

  test('a tunnel needs its SSH host', async () => {
    const { container, field, choose, addConnectionToConfig } =
      await renderForm();

    await choose('SSH tunnel');

    expect(field('ssh_host')?.value).toBe('');

    await act(async () => {
      type(field('name')!, 'through the bastion (dev)');
      container.querySelector('form')!.requestSubmit();
    });

    await vi.waitFor(() =>
      expect(field('ssh_host')?.getAttribute('aria-invalid')).toBe('true')
    );
    expect(addConnectionToConfig).not.toHaveBeenCalled();
  });

  test('a port and user typed then emptied are not submitted', async () => {
    const { field, choose, submit } = await renderForm();

    await choose('SSH tunnel');
    await act(async () => {
      type(field('name')!, 'through the bastion (dev)');
      type(field('ssh_host')!, 'bastion.example.org');
      type(field('ssh_port')!, '2222');
      type(field('ssh_user')!, 'me');
    });

    expect((await submit()).ssh).toEqual({
      host: 'bastion.example.org',
      port: 2222,
      user: 'me',
    });

    await act(async () => {
      type(field('ssh_port')!, '');
      type(field('ssh_user')!, '  ');
    });

    expect((await submit()).ssh).toEqual({ host: 'bastion.example.org' });
  });

  test('a connection saved with a tunnel opens on it', async () => {
    const { field, submit } = await renderForm({
      connection: {
        name: 'through the bastion (dev)',
        slug: 'through-the-bastion-dev',
        engine: DatabaseEngine.MySQL,
        host: 'mysql',
        port: 3306,
        user: 'root',
        password: 'ciphertext',
        ssh: { host: '127.0.0.1', port: 12222, user: 'dev' },
      },
    });

    expect(field('ssh_host')?.value).toBe('127.0.0.1');

    expect(await submit()).toMatchObject({
      ssh: { host: '127.0.0.1', port: 12222, user: 'dev' },
    });
  });

  describe('from a URL', () => {
    const urlInput = (container: HTMLElement) =>
      container.querySelector<HTMLInputElement>(
        'input[aria-label="Connection URL"]'
      )!;

    test('fills every field the URL holds, and names the connection after its host', async () => {
      const { container, button, click, submit } = await renderForm();

      await act(async () => {
        type(
          urlInput(container),
          'postgres://lefil:s%40cret@db.lefil.internal:5433/le_fil?sslmode=require'
        );
      });
      await click(button('Fill', container));

      // the password does not stay in view
      expect(urlInput(container).value).toBe('');
      expect(container.textContent).toContain(
        'Filled: PostgreSQL, Host, Port, User, Password, Database, SSL.'
      );
      expect(await submit()).toMatchObject({
        name: 'db.lefil.internal',
        engine: 'postgresql',
        host: 'db.lefil.internal',
        port: 5433,
        user: 'lefil',
        password: 's@cret',
        database: 'le_fil',
        ssl: 'require',
      });
    });

    test('keeps the name typed, and the URL engine brings its defaults', async () => {
      const { container, field, button, click, submit } = await renderForm();

      await act(async () => {
        type(field('name')!, 'le fil (dev)');
        type(field('port')!, '13306');
        type(urlInput(container), 'postgres://db.lefil.internal');
      });
      await click(button('Fill', container));

      expect(await submit()).toMatchObject({
        name: 'le fil (dev)',
        engine: 'postgresql',
        host: 'db.lefil.internal',
        // a URL without a port means the engine's
        port: 5432,
        // still MySQL's default, so it follows the engine
        user: 'postgres',
      });
    });

    test('fills on Enter', async () => {
      const { container, field } = await renderForm();

      await act(async () => {
        type(urlInput(container), 'mysql://root@db.lefil.internal');
        urlInput(container).dispatchEvent(
          new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
        );
      });

      expect(field('host')?.value).toBe('db.lefil.internal');
    });

    test('says which URLs it reads, and fills nothing from another text', async () => {
      const { container, field, button, click } = await renderForm();

      await act(async () => {
        type(urlInput(container), 'db.lefil.internal');
      });
      await click(button('Fill', container));

      expect(container.textContent).toContain(
        'Unrecognised URL: postgres://, postgresql://, mysql:// or mariadb://'
      );
      expect(field('host')?.value).toBe('localhost');
      expect(urlInput(container).value).toBe('db.lefil.internal');
    });
  });

  describe('on SQLite', () => {
    const picked = vi.fn();

    beforeEach(() => {
      picked.mockReset();
      // @ts-expect-error only the file picker is reached here
      window.config = { pickDatabaseFile: picked };
    });

    afterEach(() => {
      // @ts-expect-error reset, set again before the next test
      window.config = undefined;
    });

    test('asks for a file alone, and submits nothing of a server', async () => {
      const { field, choose, submit } = await renderForm();

      await choose('SQLite');

      expect(field('host')).toBeNull();
      expect(field('user')).toBeNull();
      expect(field('password')).toBeNull();

      await act(async () => {
        type(field('name')!, 'notes (dev)');
        type(field('connection-file')!, '/data/notes.db');
      });

      expect(await submit()).toEqual({
        name: 'notes (dev)',
        engine: 'sqlite',
        file: '/data/notes.db',
      });
    });

    test('needs its file', async () => {
      const { container, field, choose, addConnectionToConfig } =
        await renderForm();

      await choose('SQLite');
      await act(async () => {
        type(field('name')!, 'notes (dev)');
        container.querySelector('form')!.requestSubmit();
      });

      await vi.waitFor(() =>
        expect(field('connection-file')?.getAttribute('aria-invalid')).toBe(
          'true'
        )
      );
      expect(addConnectionToConfig).not.toHaveBeenCalled();
    });

    test('takes the file picked, the dialog opening on the one typed', async () => {
      const { container, field, choose, button, click } = await renderForm();

      await choose('SQLite');
      await act(async () => {
        type(field('connection-file')!, '/data/old.db');
      });

      picked.mockResolvedValue('/data/notes.db');
      await click(button('Browse…', container));

      expect(picked).toHaveBeenCalledWith('/data/old.db');
      expect(field('connection-file')?.value).toBe('/data/notes.db');

      // a cancelled dialog leaves the field as it was
      picked.mockResolvedValue(null);
      await click(button('Browse…', container));

      expect(field('connection-file')?.value).toBe('/data/notes.db');
    });

    test('a connection saved on a file opens on it', async () => {
      const { field, submit } = await renderForm({
        connection: {
          name: 'notes (dev)',
          slug: 'notes-dev',
          engine: DatabaseEngine.SQLite,
          file: '/data/notes.db',
        },
      });

      expect(field('connection-file')?.value).toBe('/data/notes.db');
      expect(await submit()).toEqual({
        name: 'notes (dev)',
        engine: 'sqlite',
        file: '/data/notes.db',
      });
    });

    test('a server chosen again finds its port and user', async () => {
      const { field, choose } = await renderForm();

      await choose('SQLite');
      await choose('PostgreSQL');

      expect(field('port')?.value).toBe('5432');
      expect(field('user')?.value).toBe('postgres');
    });
  });

  test('a new connection has nothing to delete', async () => {
    const { container, button } = await renderForm();

    expect(button('Delete', container)).toBeUndefined();
  });

  test('deletes only once confirmed, then goes back to the list', async () => {
    const { container, button, click, deleteConnection, closeConnection } =
      await renderForm({ connection: PROD });

    await click(button('Delete', container));

    expect(dialog()?.textContent).toContain('Delete prod (dev)?');
    expect(deleteConnection).not.toHaveBeenCalled();

    await click(button('Delete', dialog()!));

    expect(deleteConnection).toHaveBeenCalledWith('prod-dev');
    expect(closeConnection).not.toHaveBeenCalled();
    expect(container.querySelector('#connection-list')).not.toBeNull();
  });

  test('cancelling the confirmation deletes nothing', async () => {
    const { container, button, click, deleteConnection } = await renderForm({
      connection: PROD,
    });

    await click(button('Delete', container));
    await click(button('Cancel', dialog()!));

    expect(deleteConnection).not.toHaveBeenCalled();
    expect(container.querySelector('#connection-list')).toBeNull();
  });

  test('closes the connection first when it is open', async () => {
    const { container, button, click, deleteConnection, closeConnection } =
      await renderForm({ connection: PROD, openSlugs: ['prod-dev'] });

    await click(button('Delete', container));
    await click(button('Delete', dialog()!));

    expect(closeConnection).toHaveBeenCalledWith('prod-dev');
    expect(closeConnection.mock.invocationCallOrder[0]).toBeLessThan(
      deleteConnection.mock.invocationCallOrder[0]
    );
  });
});

describe('testing the connection', () => {
  const testConnection = vi.fn();

  beforeEach(() => {
    testConnection.mockReset().mockResolvedValue(undefined);
    Object.assign(window, { sql: { testConnection } });
  });

  /** what the test announced, empty while it has nothing to say */
  const status = () => document.querySelector('[role="status"]')?.textContent;

  test('tests the fields as they are, an empty password lending the stored one', async () => {
    const { field, button, click } = await renderForm({ connection: PROD });

    await act(async () => {
      type(field('port')!, '13306');
    });
    await click(button('Test connection'));

    expect(testConnection).toHaveBeenCalledWith({
      connection: expect.objectContaining({
        engine: 'mysql',
        host: 'localhost',
        port: 13306,
        password: '',
      }),
      storedSlug: 'prod-dev',
    });
    expect(status()).toBe('Connection succeeded.');
  });

  test('a new connection has no stored password to lend', async () => {
    const { field, button, click } = await renderForm();

    await act(async () => {
      type(field('name')!, 'docker (dev)');
    });
    await click(button('Test connection'));

    expect(testConnection.mock.lastCall?.[0].storedSlug).toBeUndefined();
  });

  test('a missing field is marked, and nothing is tested', async () => {
    const { field, button, click } = await renderForm();

    await click(button('Test connection'));

    await vi.waitFor(() =>
      expect(field('name')?.getAttribute('aria-invalid')).toBe('true')
    );
    expect(testConnection).not.toHaveBeenCalled();
  });

  test('a failure says why, as the connection failure page does', async () => {
    testConnection.mockRejectedValue({
      name: 'Error',
      message: "Access denied for user 'root'@'172.18.0.1'",
      kind: 'connection',
      reason: 'accessDenied',
      host: 'localhost',
      port: 3306,
      timeoutMs: 10_000,
    });
    const { button, click } = await renderForm({ connection: PROD });

    await click(button('Test connection'));

    expect(status()).toBe(
      "The server rejected these credentials.Access denied for user 'root'@'172.18.0.1'"
    );
  });

  test('a field changed forgets the outcome', async () => {
    const { field, button, click } = await renderForm({ connection: PROD });

    await click(button('Test connection'));
    await act(async () => {
      type(field('port')!, '3307');
    });

    expect(status()).toBe('');
  });

  test('a file picked forgets the outcome', async () => {
    const picked = vi.fn().mockResolvedValue('/data/other.db');
    Object.assign(window, { config: { pickDatabaseFile: picked } });
    const { container, field, button, click } = await renderForm({
      connection: {
        name: 'notes (dev)',
        slug: 'notes-dev',
        engine: DatabaseEngine.SQLite,
        file: '/data/notes.db',
      },
    });

    await click(button('Test connection'));
    await click(button('Browse…', container));

    expect(field('connection-file')?.value).toBe('/data/other.db');
    expect(status()).toBe('');
  });

  test('tests a local server with no network too', async () => {
    onlineManager.setOnline(false);

    try {
      const { button, click } = await renderForm({ connection: PROD });

      await click(button('Test connection'));

      expect(testConnection).toHaveBeenCalled();
      expect(status()).toBe('Connection succeeded.');
    } finally {
      onlineManager.setOnline(true);
    }
  });

  test('an answer to fields changed since is not shown', async () => {
    let answer: () => void = () => {};
    testConnection.mockReturnValue(
      new Promise<void>((resolve) => {
        answer = resolve;
      })
    );
    const { field, button, click } = await renderForm({ connection: PROD });

    await click(button('Test connection'));
    await act(async () => {
      type(field('port')!, '3307');
    });
    await act(async () => {
      answer();
    });

    expect(status()).toBe('');
  });
});
