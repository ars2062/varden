import { AppShell, Burger, Group, Title } from '@mantine/core';
import { useState } from 'react';
import { Outlet, useLocation, useMatch } from 'react-router';

import { Logo } from '@/components/logo';
import { Sidebar } from '@/components/sidebar';
import { useIsPhone } from '@/hooks';

/** Height of the phone header and of the project view tabs, before safe-area insets. */
export const PHONE_BAR_HEIGHT = 56;

/**
 * App frame: a fixed sidebar on wide windows; on phones a header with a menu button that opens
 * the sidebar over the page and closes it after navigating, plus room for a project's view tabs
 * (rendered by the project page as `AppShell.Footer`). Bars grow by the device's safe-area insets.
 */
export const Layout = () => {
  const isPhone = useIsPhone();
  const { pathname } = useLocation();
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  const isOpen = openedOn === pathname;
  const isProject = !!useMatch('/c/:connectionId/:kind/:id/:view');

  return (
    <AppShell
      header={{
        height: `calc(${PHONE_BAR_HEIGHT}px + env(safe-area-inset-top))`,
        collapsed: !isPhone,
      }}
      footer={{
        height: `calc(${PHONE_BAR_HEIGHT}px + env(safe-area-inset-bottom))`,
        collapsed: !isPhone || !isProject,
      }}
      navbar={{
        width: 270,
        breakpoint: 'sm',
        collapsed: { mobile: !isOpen },
      }}
      padding={isPhone ? 'sm' : 'lg'}
    >
      {isPhone && (
        <AppShell.Header pt="env(safe-area-inset-top)">
          <Group h={PHONE_BAR_HEIGHT} px="sm" gap="xs">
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
