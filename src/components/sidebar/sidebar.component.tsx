import { Group, NavLink, ScrollArea, Stack, Text, Title } from '@mantine/core';
import {
  IconFolder,
  IconPlus,
  IconSearch,
  IconServer,
} from '@tabler/icons-react';
import { Link, useLocation } from 'react-router';

import { useConnections } from '@/api';
import { Logo } from '@/components/logo';
import { useRecentProjects } from '@/hooks';

const projectUrl = (connectionId: string, projectId: number, path: string) =>
  `/c/${connectionId}/p/${projectId}/matrix?path=${encodeURIComponent(path)}`;

export const Sidebar = () => {
  const connections = useConnections();
  const { recent } = useRecentProjects();
  const { pathname } = useLocation();

  return (
    <Stack h="100%" gap="xs" p="sm">
      <Group gap="xs" px="xs" py={4}>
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
              .filter((p) => p.connectionId === connection.id)
              .map((project) => {
                const prefix = `/c/${connection.id}/p/${project.projectId}/`;
                return (
                  <NavLink
                    key={project.projectId}
                    component={Link}
                    to={projectUrl(
                      connection.id,
                      project.projectId,
                      project.path,
                    )}
                    label={project.path.split('/').pop()}
                    description={project.path}
                    leftSection={<IconFolder size={16} />}
                    active={pathname.startsWith(prefix)}
                  />
                );
              })}
            <NavLink
              component={Link}
              to={`/c/${connection.id}`}
              label="Open project…"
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
