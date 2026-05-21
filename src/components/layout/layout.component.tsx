import { AppShell } from '@mantine/core';
import { Outlet } from 'react-router';

import { Sidebar } from '@/components/sidebar';

export const Layout = () => (
  <AppShell navbar={{ width: 270, breakpoint: 'xs' }} padding="lg">
    <AppShell.Navbar>
      <Sidebar />
    </AppShell.Navbar>
    <AppShell.Main>
      <Outlet />
    </AppShell.Main>
  </AppShell>
);
