import { createHashRouter } from 'react-router';

import { Layout } from './components/layout';

export const router = createHashRouter([
  {
    element: <Layout />,
    children: [
      {
        path: '/',
        lazy: async () => ({
          Component: (await import('./pages/connections.page')).default,
        }),
      },
      {
        path: '/c/:connectionId',
        lazy: async () => ({
          Component: (await import('./pages/projects.page')).default,
        }),
      },
      {
        path: '/c/:connectionId/p/:projectId/:view',
        lazy: async () => ({
          Component: (await import('./pages/project.page')).default,
        }),
      },
    ],
  },
]);
