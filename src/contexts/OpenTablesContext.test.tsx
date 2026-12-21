/**
 * @vitest-environment happy-dom
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { Outlet, RouterProvider, createMemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, test } from 'vitest';
import {
  OpenTablesContextProvider,
  useOpenTablesContext,
} from './OpenTablesContext';

let container: HTMLElement;
let unmount: () => void;

afterEach(() => {
  act(() => unmount());
  container.remove();
});

function SqlOrigin() {
  return <output>{useOpenTablesContext().sqlOriginTable ?? '(none)'}</output>;
}

/** the pages of a database as the app routes them, each one loading as a data router does */
async function render(
  path: string
): Promise<ReturnType<typeof createMemoryRouter>> {
  const loader = () => Promise.resolve(null);
  const router = createMemoryRouter(
    [
      {
        path: '/connections/:connectionSlug/:databaseName',
        element: (
          <OpenTablesContextProvider
            connectionSlug="test"
            database="shop"
            openTables={[]}
          >
            <Outlet />
          </OpenTablesContextProvider>
        ),
        children: [
          { index: true, loader, element: null },
          { path: 'tables/:tableName', loader, element: null },
          { path: 'tables/:tableName/structure', loader, element: null },
          { path: 'sql', loader, element: <SqlOrigin /> },
        ],
      },
    ],
    { initialEntries: [`/connections/test/shop/${path}`] }
  );

  container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  unmount = () => root.unmount();

  await act(async () => {
    root.render(<RouterProvider router={router} />);
  });

  return router;
}

async function visit(
  router: ReturnType<typeof createMemoryRouter>,
  ...paths: Array<string>
): Promise<string | null | undefined> {
  for (const path of paths) {
    await act(() => router.navigate(`/connections/test/shop/${path}`));
  }

  return container.querySelector('output')?.textContent;
}

describe('the table the SQL page was reached from', () => {
  test('is the table of the page before it, its data or its structure', async () => {
    const router = await render('tables/article');

    expect(await visit(router, 'sql')).toBe('article');
    expect(await visit(router, 'tables/auteur/structure', 'sql')).toBe(
      'auteur'
    );
  });

  test('is none from a page of the database showing no table', async () => {
    const router = await render('tables/article');

    expect(await visit(router, '', 'sql')).toBe('(none)');
  });

  test('is none when the database opens on the SQL page', async () => {
    await render('sql');

    expect(container.querySelector('output')?.textContent).toBe('(none)');
  });
});
