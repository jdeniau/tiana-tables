/** @vitest-environment happy-dom */
import { type ReactElement, act } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { ThemeProvider } from 'styled-components';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { DEFAULT_THEME } from '../../../configuration/themes';
import { testables } from '../../../contexts/ConfigurationContext';
import { ConnectionContext } from '../../../contexts/ConnectionContext';
import { DatabaseEngine } from '../../../sql/engine';
import { SslMode } from '../../../sql/sslMode';
import ConnectionPage from './ConnectionPage';
import Nav from './Nav';

const { ConfigurationContext } = testables;

// tells React this environment wraps its updates in `act`
(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let unmount: () => void = () => {};

afterEach(async () => {
  act(() => unmount());
  document.body.innerHTML = '';
  // antd sets a field's error list 10 ms after it mounts: past the environment's teardown, it throws on `window`
  await new Promise((resolve) => setTimeout(resolve, 20));
});

const connections = {
  'docker-dev': {
    name: 'docker (dev)',
    slug: 'docker-dev',
    engine: DatabaseEngine.MySQL,
    host: 'localhost',
    port: 3306,
    user: 'root',
    password: 'encrypted',
  },
  'pg-dev': {
    name: 'pg (dev)',
    slug: 'pg-dev',
    engine: DatabaseEngine.PostgreSQL,
    host: 'localhost',
    port: 5432,
    user: 'postgres',
    password: 'encrypted',
    database: 'shop',
  },
};

let router: ReturnType<typeof createMemoryRouter>;
const addConnectionToConfig = vi.fn();

async function render(
  element: ReactElement,
  saved: Record<string, object> = connections
): Promise<HTMLElement> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  unmount = () => root.unmount();
  router = createMemoryRouter([
    { path: '/', element },
    { path: '*', element: <p>elsewhere</p> },
  ]);

  await act(async () => {
    root.render(
      <ThemeProvider theme={DEFAULT_THEME}>
        <ConfigurationContext
          value={
            {
              configuration: { connections: saved },
              addConnectionToConfig,
            } as never
          }
        >
          <ConnectionContext
            value={
              {
                connectionSlugList: ['docker-dev', 'pg-dev'],
                currentConnectionSlug: 'pg-dev',
              } as never
            }
          >
            <RouterProvider router={router} />
          </ConnectionContext>
        </ConfigurationContext>
      </ThemeProvider>
    );
  });

  return container;
}

describe('the engine of a connection', () => {
  test('is a named logo in the list, next to the database PostgreSQL opens', async () => {
    const container = await render(<ConnectionPage />);
    const logos = [...container.querySelectorAll('[role="img"][title]')];

    expect(logos.map((logo) => logo.getAttribute('aria-label'))).toEqual([
      'MySQL / MariaDB',
      'PostgreSQL',
    ]);
    // on the box, not in the SVG: an SVG is hovered on its strokes only
    expect(logos.map((logo) => logo.getAttribute('title'))).toEqual([
      'MySQL / MariaDB',
      'PostgreSQL',
    ]);
    expect(container.textContent).toContain('root@localhost:3306');
    expect(container.textContent).toContain('postgres@localhost:5432/shop');
  });

  test('an SQLite connection is shown by its file', async () => {
    const container = await render(<ConnectionPage />, {
      'notes-dev': {
        name: 'notes (dev)',
        slug: 'notes-dev',
        engine: DatabaseEngine.SQLite,
        file: '/data/notes.db',
      },
    });

    expect(
      container.querySelector('[role="img"][title]')?.getAttribute('aria-label')
    ).toBe('SQLite');
    expect(container.textContent).toContain('/data/notes.db');
    expect(container.textContent).not.toContain('undefined');
  });

  // the icon of a compact card: a large one spells the word out
  test('is edited from an icon that names what it does', async () => {
    const container = await render(<ConnectionPage />, many(5));
    const edit = container.querySelector('a[href$="/connect/edit/c1"]');

    expect(edit?.getAttribute('aria-label')).toBe('Edit');
  });

  // the text of a tab is its name, and its colour is the prod/dev mark
  test('is told by the tooltip of its tab, not by its text', async () => {
    const container = await render(<Nav />);
    const link = [...container.querySelectorAll('a')].find(
      (anchor) => anchor.textContent === 'pg (dev)'
    );

    // the tab holds the link and its cross, so the whole tab carries the tooltip
    expect(link?.closest('[title]')?.getAttribute('title')).toBe(
      'pg (dev) · PostgreSQL'
    );
  });
});

describe('the groups of the connections', () => {
  test('list the ungrouped connections first, then each group by name', async () => {
    const container = await render(<ConnectionPage />, {
      'b-prod': {
        ...connections['docker-dev'],
        name: 'b prod',
        slug: 'b-prod',
        group: 'Client B',
      },
      'docker-dev': connections['docker-dev'],
      'a-prod': {
        ...connections['pg-dev'],
        name: 'a prod',
        slug: 'a-prod',
        group: 'Client A',
      },
      'pg-dev': connections['pg-dev'],
    });
    // the name of each group, and of each card, from top to bottom
    const lines = [
      ...container.querySelectorAll('section[aria-label], a[aria-busy]'),
    ].map((element) =>
      element.tagName === 'SECTION'
        ? element.getAttribute('aria-label')
        : element.textContent
    );

    expect(lines).toEqual([
      'docker (dev)',
      'pg (dev)',
      'Client A',
      'a prod',
      'Client B',
      'b prod',
    ]);
  });
});

/** `count` connections named `c1 (dev)`, `c2 (dev)`… */
function many(count: number): Record<string, object> {
  return Object.fromEntries(
    Array.from({ length: count }, (_, index) => [
      `c${index + 1}`,
      {
        ...connections['docker-dev'],
        name: `c${index + 1} (dev)`,
        slug: `c${index + 1}`,
      },
    ])
  );
}

function type(input: HTMLInputElement, value: string): void {
  act(() => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    )?.set?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

function press(target: Element, key: string): void {
  act(() => {
    target.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
    );
  });
}

const cardNames = (container: HTMLElement): Array<string | null> =>
  [...container.querySelectorAll('a[aria-busy]')].map(
    (card) => card.textContent
  );

describe('the cards', () => {
  test('tell where the last session was left while there are four at most', async () => {
    const container = await render(<ConnectionPage />, {
      ...many(3),
      'pg-dev': {
        ...connections['pg-dev'],
        appState: {
          activeDatabase: 'shop',
          configByDatabase: { shop: { openTables: ['orders'] } },
        },
      },
    });

    expect(
      container.querySelector(
        'a[href="/connections/pg-dev/shop/tables/orders"]'
      )?.textContent
    ).toBe('orders');
    expect(
      container.querySelector('a[href="/connections/pg-dev/shop/sql"]')
    ).not.toBeNull();
    expect(container.textContent).toContain('Never opened yet');
  });

  test('show the name and the address only from the fifth on', async () => {
    const container = await render(<ConnectionPage />, many(5));

    expect(cardNames(container)).toHaveLength(5);
    expect(container.textContent).not.toContain('Never opened yet');
  });

  test('add a connection straight into a group', async () => {
    const container = await render(<ConnectionPage />, {
      'a-prod': { ...connections['pg-dev'], slug: 'a-prod', group: 'A & B' },
    });

    expect(
      container
        .querySelector('section[aria-label="A & B"] a[href^="/connect/create"]')
        ?.getAttribute('href')
    ).toBe('/connect/create?group=A%20%26%20B');
  });
});

describe('the filter', () => {
  test('keeps the cards holding every word, and says when none does', async () => {
    const container = await render(<ConnectionPage />);
    const input = container.querySelector('input') as HTMLInputElement;

    type(input, 'shop');
    expect(cardNames(container)).toEqual(['pg (dev)']);

    type(input, 'nothing');
    expect(cardNames(container)).toEqual([]);
    expect(container.textContent).toContain('No connection matches “nothing”.');
  });

  test('is emptied by Escape', async () => {
    const container = await render(<ConnectionPage />);
    const input = container.querySelector('input') as HTMLInputElement;

    type(input, 'shop');
    press(input, 'Escape');

    expect(cardNames(container)).toEqual(['docker (dev)', 'pg (dev)']);
  });
});

describe('the keyboard', () => {
  test('opens the card of a digit, numbered in the order shown', async () => {
    const container = await render(<ConnectionPage />, {
      'a-prod': { ...connections['pg-dev'], slug: 'a-prod', group: 'A' },
      'docker-dev': connections['docker-dev'],
    });

    expect(
      [...container.querySelectorAll('kbd')].map((key) => key.textContent)
    ).toEqual(['1', '2']);

    press(document.body, '2');

    expect(router.state.location.pathname).toBe('/connections/a-prod');
  });

  test('numbers nine cards, no more', async () => {
    const container = await render(<ConnectionPage />, many(10));

    expect(container.querySelectorAll('kbd')).toHaveLength(9);
  });

  test('sends a letter typed anywhere to the filter', async () => {
    const container = await render(<ConnectionPage />);

    press(document.body, 'p');

    expect(document.activeElement).toBe(container.querySelector('input'));
  });

  test('takes a digit typed after a letter as part of the filter', async () => {
    const container = await render(<ConnectionPage />);
    const input = container.querySelector('input') as HTMLInputElement;

    type(input, 'c');
    press(input, '1');

    expect(router.state.location.pathname).toBe('/');
  });

  test('opens the first card left by the filter on Enter', async () => {
    const container = await render(<ConnectionPage />);
    const input = container.querySelector('input') as HTMLInputElement;

    type(input, 'shop');
    press(input, 'Enter');

    expect(router.state.location.pathname).toBe('/connections/pg-dev');
  });
});

describe('a connection URL pasted in the filter', () => {
  test('is saved under the name and group given, then opened', async () => {
    const container = await render(<ConnectionPage />);
    const filter = container.querySelector('input') as HTMLInputElement;

    type(filter, ' postgres://app@db.example/shop?sslmode=require ');

    // the URL matches no saved connection, and is no filter
    expect(cardNames(container)).toEqual([]);
    expect(container.textContent).not.toContain('No connection matches');

    const card = container.querySelector(
      '[role="article"][aria-label="New connection from this URL"]'
    ) as HTMLElement;
    const field = (id: string) =>
      card.querySelector<HTMLInputElement>(`#${id}`) as HTMLInputElement;

    expect(card.textContent).toContain('app@db.example:5432/shop');
    expect(field('name').value).toBe('db.example');

    type(field('name'), 'shop (dev)');
    type(field('group'), ' Client A ');
    type(field('password'), 's3cret');
    await act(async () => {
      card.querySelector('form')?.requestSubmit();
    });

    await vi.waitFor(() =>
      expect(addConnectionToConfig).toHaveBeenLastCalledWith({
        name: 'shop (dev)',
        group: 'Client A',
        engine: DatabaseEngine.PostgreSQL,
        host: 'db.example',
        port: 5432,
        user: 'app',
        password: 's3cret',
        database: 'shop',
        ssl: SslMode.Require,
      })
    );
    expect(router.state.location.pathname).toBe('/connections/shop-dev');
  });

  test('asks for no password when it holds one', async () => {
    const container = await render(<ConnectionPage />);

    type(
      container.querySelector('input') as HTMLInputElement,
      'mysql://root:pw@localhost'
    );

    expect(container.querySelector('#name')).not.toBeNull();
    expect(container.querySelector('#password')).toBeNull();
  });

  test('hands the URL to the form, in the state rather than the address', async () => {
    const container = await render(<ConnectionPage />);
    const url = 'mysql://root:pw@localhost';

    type(container.querySelector('input') as HTMLInputElement, url);
    act(() => {
      [...container.querySelectorAll('a')]
        .find((link) => link.textContent === 'Complete the form')
        ?.click();
    });

    expect(router.state.location).toMatchObject({
      pathname: '/connect/create',
      search: '',
      state: { url },
    });
  });
});

describe('the home page before any connection', () => {
  test('offers each engine, the form opening on it', async () => {
    const container = await render(<ConnectionPage />, {});

    expect(
      [...container.querySelectorAll('nav a')].map((link) =>
        link.getAttribute('href')
      )
    ).toEqual([
      '/connect/create?engine=mysql',
      '/connect/create?engine=postgresql',
      '/connect/create?engine=sqlite',
    ]);
  });

  test('turns a pasted URL into a connection to name', async () => {
    const container = await render(<ConnectionPage />, {});

    type(
      container.querySelector('input') as HTMLInputElement,
      'mariadb://root@localhost:13306'
    );

    expect(
      container.querySelector(
        '[role="article"][aria-label="New connection from this URL"]'
      )?.textContent
    ).toContain('root@localhost:13306');
    // the engines stay offered under the card
    expect(container.querySelector('nav')).not.toBeNull();
  });

  test('says what it reads when the text is no URL', async () => {
    const container = await render(<ConnectionPage />, {});

    type(
      container.querySelector('input') as HTMLInputElement,
      'http://localhost'
    );

    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'Unrecognised URL: postgres://, postgresql://, mysql:// or mariadb://'
    );
    expect(container.querySelector('nav')).not.toBeNull();
  });
});

describe('the sample database', () => {
  const SAMPLE = '/home/me/.config/Tiana Tables/le-fil.sqlite';

  function shipSample(copy: () => Promise<string>): void {
    Object.assign(window, { sampleDatabase: { copy } });
  }

  async function click(container: HTMLElement, text: string): Promise<void> {
    await act(async () => {
      [...container.querySelectorAll('button')]
        .find((button) => button.textContent === text)
        ?.click();
    });
  }

  test('is saved as a connection of its own, then opened', async () => {
    shipSample(() => Promise.resolve(SAMPLE));
    const container = await render(<ConnectionPage />);

    await click(container, 'Open the sample database');

    expect(addConnectionToConfig).toHaveBeenLastCalledWith({
      name: 'Le Fil (sample)',
      engine: DatabaseEngine.SQLite,
      file: SAMPLE,
      sample: true,
    });
    expect(router.state.location.pathname).toBe('/connections/le-fil-sample');
  });

  const SAVED_SAMPLE = {
    'le-fil-sample': {
      name: 'Le Fil (sample)',
      slug: 'le-fil-sample',
      engine: DatabaseEngine.SQLite,
      file: SAMPLE,
      sample: true,
    },
  };

  test('is left out of the list and its count once saved', async () => {
    const container = await render(<ConnectionPage />, {
      ...SAVED_SAMPLE,
      ...connections,
    });

    expect(cardNames(container)).toEqual(['docker (dev)', 'pg (dev)']);
    expect(container.textContent).toContain('2 saved');
  });

  test('leaves the page to the first launch when it is the only one saved', async () => {
    const container = await render(<ConnectionPage />, SAVED_SAMPLE);

    expect(container.textContent).toContain('First connection');
  });

  test('opens the connection already saved on it', async () => {
    shipSample(() => Promise.resolve(SAMPLE));
    addConnectionToConfig.mockClear();
    const container = await render(<ConnectionPage />, {
      ...connections,
      mine: {
        name: 'mine',
        slug: 'mine',
        engine: DatabaseEngine.SQLite,
        file: SAMPLE,
      },
    });

    await click(container, 'Open the sample database');

    expect(addConnectionToConfig).not.toHaveBeenCalled();
    expect(router.state.location.pathname).toBe('/connections/mine');
  });

  test('says when it could not be copied', async () => {
    shipSample(() => Promise.reject(new Error('ENOENT')));
    const container = await render(<ConnectionPage />, {});

    await click(container, 'Explore');

    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'The sample database could not be copied.'
    );
    expect(router.state.location.pathname).toBe('/');
  });
});
