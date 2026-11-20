import { fireEvent, screen } from '@testing-library/react';
import { createMemoryRouter, Link, RouterProvider } from 'react-router';

import { render } from '@/test.utils';

import { Layout } from './layout.component';

let isPhone = true;

vi.mock('@/hooks', () => ({ useIsPhone: () => isPhone }));
vi.mock('@/components/sidebar', () => ({
  Sidebar: () => <Link to="/other">other page</Link>,
}));

const renderAt = (path: string) =>
  render(
    <RouterProvider
      router={createMemoryRouter(
        [
          {
            element: <Layout />,
            children: [
              { path: '/', element: <p>home</p> },
              { path: '/other', element: <p>other</p> },
            ],
          },
        ],
        { initialEntries: [path] },
      )}
    />,
  );

describe('Layout', () => {
  it('hides the sidebar behind a menu button on phones', () => {
    isPhone = true;
    renderAt('/');
    const menu = screen.getByRole('button', { name: 'Open navigation' });
    expect(menu).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(menu);
    expect(menu).toHaveAttribute('aria-expanded', 'true');
  });

  it('closes the menu after navigating', async () => {
    isPhone = true;
    renderAt('/');
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }));
    fireEvent.click(screen.getByText('other page'));
    expect(await screen.findByText('other')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Open navigation' }),
    ).toHaveAttribute('aria-expanded', 'false');
  });

  it('keeps the sidebar always visible on desktop', () => {
    isPhone = false;
    renderAt('/');
    expect(
      screen.queryByRole('button', { name: 'Open navigation' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('other page')).toBeInTheDocument();
  });
});
