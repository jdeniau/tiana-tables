import React, { Suspense, useEffect } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { createRoot } from 'react-dom/client';
import {
  Navigate,
  RouteObject,
  RouterProvider,
  createHashRouter,
} from 'react-router-dom';
import invariant from 'tiny-invariant';
import QueryDevtools from './component/QueryDevtools';
import { DatabasePage } from './component/databaseUrl';
import { createQueryClient } from './queryClient';
import Connect from './routes/connect';
import Create from './routes/connect/create';
import Edit from './routes/connect/edit.$connectionSlug';
import ConnectionFailedPage from './routes/errors/ConnectionFailedPage';
import ConnectionErrorPage from './routes/errors/ConnectionsErrorPage';
import RootErrorPage from './routes/errors/RootErrorPage';
import Root from './routes/root';
import Settings from './routes/settings';

const appElement = document.getElementById('App');

invariant(appElement, 'App element not found');

const root = createRoot(appElement);

function logRendererStartupMilestone(name: string): void {
  console.info(
    `[startup][renderer] ${name}: +${Math.round(performance.now())}ms`
  );
}
// A possibility is also to create history manually to call `history.push('/path')`
// import { createMemoryHistory } from 'history';
// export const history = createMemoryHistory();
// <Router history={history}>

const queryClient = createQueryClient();

const router = createHashRouter([
  {
    path: '/',
    element: <Root />,
    errorElement: <RootErrorPage />,
    children: [
      {
        index: true,
        element: <Navigate to="/connect" replace />,
      },
      {
        path: 'connect',
        children: [
          {
            index: true,
            element: <Connect />,
          },
          {
            path: 'create',
            element: <Create />,
          },
          {
            path: 'edit/:connectionSlug',
            element: <Edit />,
          },
        ],
      },
      {
        path: 'settings',
        element: <Settings />,
      },
      // The `connections/*` and `sql/*` subtrees stay lazy on purpose: they pull
      // in TableGrid (TanStack Table + Virtual) and Monaco (~3 MB of editor +
      // workers), which we do not want in the initial bundle. The startup path is `/` → `/connect`,
      // so these chunks only load once the user opens a connection — and the
      // MySQL handshake masks the chunk fetch.
      //
      // React Router 7 in framework mode would handle this automatically with
      // smarter pre-fetching; revisit if/when we migrate from RR 6.
      {
        path: 'connections/:connectionSlug',
        // A connection that cannot be opened is answered here rather than by
        // the root boundary: the title bar and the connection tabs stay, so
        // there is somewhere to go from the error.
        errorElement: <ConnectionFailedPage />,
        shouldRevalidate: ({ currentParams, nextParams }) =>
          currentParams.connectionSlug !== nextParams.connectionSlug,
        lazy: async () => {
          const routeModule =
            await import('./routes/connections.$connectionSlug');

          return {
            loader: routeModule.loader,
            Component: routeModule.default,
          };
        },
        children: [
          {
            index: true,
            lazy: async () => {
              const routeModule =
                await import('./routes/connections.$connectionSlug._index');

              return { loader: routeModule.loader };
            },
          },
          {
            path: ':databaseName',
            // The sidebar is this route's: a failure of its own loader replaces
            // it, a failure under it is answered by the routes below.
            errorElement: <ConnectionFailedPage />,
            shouldRevalidate: ({ currentParams, nextParams }) =>
              currentParams.connectionSlug !== nextParams.connectionSlug ||
              currentParams.databaseName !== nextParams.databaseName,
            lazy: async () => {
              const routeModule =
                await import('./routes/connections.$connectionSlug.$databaseName');

              return {
                loader: routeModule.loader,
                Component: routeModule.default,
              };
            },
            children: [
              {
                index: true,
                id: DatabasePage.Database,
                lazy: async () => {
                  const routeModule =
                    await import('./routes/connections.$connectionSlug.$databaseName._index');

                  return { loader: routeModule.loader };
                },
              },
              {
                path: 'tables/:tableName',
                errorElement: <ConnectionErrorPage />,
                children: [
                  {
                    index: true,
                    id: DatabasePage.Table,
                    lazy: async () => {
                      const routeModule =
                        await import('./routes/connections.$connectionSlug.$databaseName.$tableName');

                      return {
                        loader: routeModule.loader(queryClient),
                        action: routeModule.action,
                        shouldRevalidate: routeModule.shouldRevalidate,
                        Component: routeModule.default,
                      };
                    },
                  },
                  {
                    path: 'structure',
                    id: DatabasePage.TableStructure,
                    lazy: async () => {
                      const routeModule =
                        await import('./routes/connections.$connectionSlug.$databaseName.$tableName.structure');

                      return {
                        loader: routeModule.loader,
                        Component: routeModule.default,
                      };
                    },
                  },
                ],
              },
              {
                path: 'sql',
                id: DatabasePage.Sql,
                errorElement: <ConnectionErrorPage />,
                lazy: async () => {
                  const routeModule =
                    await import('./routes/sql.$connectionSlug');

                  return {
                    loader: routeModule.loader,
                    action: routeModule.action(queryClient),
                    Component: routeModule.default,
                  };
                },
              },
            ],
          },
        ],
      },
    ],
  },
] as Array<RouteObject>);

function App() {
  useEffect(() => {
    logRendererStartupMilestone('router-mounted');

    requestAnimationFrame(() => {
      logRendererStartupMilestone('first-animation-frame');
    });
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <Suspense fallback={null}>
        <RouterProvider router={router} />
      </Suspense>
      <QueryDevtools />
    </QueryClientProvider>
  );
}

logRendererStartupMilestone('app-entry');

root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
