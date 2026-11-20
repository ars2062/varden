import { Group, NavLink, ScrollArea, Stack, Text, Title } from '@mantine/core';
import {
  IconFolder,
  IconPlus,
  IconSearch,
  IconServer,
  IconUsersGroup,
} from '@tabler/icons-react';
import { Link, useLocation } from 'react-router';

import { useConnections } from '@/api';
import { Logo } from '@/components/logo';
import { useRecentCollections } from '@/hooks';
import { collectionPrefix, collectionUrl } from '@/utils';

export const Sidebar = () => {
  const connections = useConnections();
  const { recent } = useRecentCollections();
  const { pathname } = useLocation();

  return (
    <Stack h="100%" gap="xs" p="sm">
      <Group gap="xs" px="xs" py={4} visibleFrom="sm">
        <Logo size={26} />
        <Title order={4}>Varden</Title>
      </Group>
      <ScrollArea flex={1}>
        <Text
          size="xs"
          fw={600}
          c="dimmed"
          tt="uppercase"
          px="xs"
          mt="sm"
          mb={4}
        >
          Instances
        </Text>
        {connections.data?.map((connection) => (
          <NavLink
            key={connection.id}
            label={connection.name}
            description={connection.baseUrl.replace(/^https?:\/\//, '')}
            leftSection={<IconServer size={16} />}
            defaultOpened
            childrenOffset="md"
          >
            {recent
              .filter((r) => r.connectionId === connection.id)
              .map((entry) => {
                const prefix = collectionPrefix(
                  connection.id,
                  entry.collection,
                );
                return (
                  <NavLink
                    key={prefix}
                    component={Link}
                    to={collectionUrl(
                      connection.id,
                      entry.collection,
                      'matrix',
                      entry.path,
                    )}
                    label={entry.path.split('/').pop()}
                    description={entry.path}
                    leftSection={
                      entry.collection.kind === 'group' ? (
                        <IconUsersGroup size={16} />
                      ) : (
                        <IconFolder size={16} />
                      )
                    }
                    active={pathname.startsWith(prefix)}
                  />
                );
              })}
            <NavLink
              component={Link}
              to={`/c/${connection.id}`}
              label="Open project or group…"
              leftSection={<IconSearch size={16} />}
              active={pathname === `/c/${connection.id}`}
            />
          </NavLink>
        ))}
      </ScrollArea>
      <NavLink
        component={Link}
        to="/"
        label="Manage instances"
        leftSection={<IconPlus size={16} />}
        active={pathname === '/'}
      />
    </Stack>
  );
};
