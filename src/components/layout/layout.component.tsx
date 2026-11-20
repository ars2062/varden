import { AppShell, Burger, Group, Title } from '@mantine/core';
import { useState } from 'react';
import { Outlet, useLocation } from 'react-router';

import { Logo } from '@/components/logo';
import { Sidebar } from '@/components/sidebar';
import { useIsPhone } from '@/hooks';

/**
 * App frame: a fixed sidebar on wide windows; on phones a header with a menu button that opens
 * the sidebar over the page and closes it after navigating.
 */
export const Layout = () => {
  const isPhone = useIsPhone();
  const { pathname } = useLocation();
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const isOpen = openedOn === pathname;

  return (
    <AppShell
      header={{ height: 56, collapsed: !isPhone }}
      navbar={{
        width: 270,
        breakpoint: 'sm',
        collapsed: { mobile: !isOpen },
      }}
      padding={isPhone ? 'sm' : 'lg'}
    >
      {isPhone && (
        <AppShell.Header>
          <Group h="100%" px="sm" gap="xs">
            <Burger
              size="sm"
              opened={isOpen}
              aria-label="Open navigation"
              aria-expanded={isOpen}
              onClick={() => setOpenedOn(isOpen ? null : pathname)}
            />
            <Logo size={24} />
            <Title order={4}>Varden</Title>
          </Group>
        </AppShell.Header>
      )}
      <AppShell.Navbar>
        <Sidebar />
      </AppShell.Navbar>
      <AppShell.Main>
        <Outlet />
      </AppShell.Main>
    </AppShell>
  );
};
