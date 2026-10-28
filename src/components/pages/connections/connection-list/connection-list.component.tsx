import {
  ActionIcon,
  Group,
  Menu,
  Paper,
  Stack,
  Text,
  UnstyledButton,
} from '@mantine/core';
import { IconDots, IconServer, IconTrash } from '@tabler/icons-react';
import { Link } from 'react-router';

import { useConnections, useRemoveConnection } from '@/api';
import { ErrorMessage } from '@/components/error-message';
import { useRecentCollections } from '@/hooks';

export const ConnectionList = () => {
  const connections = useConnections();
  const removeConnection = useRemoveConnection();
  const { forgetConnection } = useRecentCollections();

  const remove = (id: string) =>
    removeConnection.mutate(id, { onSuccess: () => forgetConnection(id) });

  if (connections.isError) return <ErrorMessage error={connections.error} />;
  if (!connections.data?.length)
    return <Text c="dimmed">No instances yet. Add one to get started.</Text>;

  return (
    <Stack gap="xs" maw={480}>
      {connections.data.map((connection) => (
        <Paper key={connection.id} withBorder p="sm">
          <Group wrap="nowrap">
            <IconServer size={20} />
            <UnstyledButton
              component={Link}
              to={`/c/${connection.id}`}
              flex={1}
            >
              <Stack gap={0}>
                <Text fw={600}>{connection.name}</Text>
                <Text size="sm" c="dimmed">
                  {connection.baseUrl}
                </Text>
              </Stack>
            </UnstyledButton>
            <Menu position="bottom-end">
              <Menu.Target>
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  aria-label="Instance actions"
                >
                  <IconDots size={18} />
                </ActionIcon>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Item
                  color="red"
                  leftSection={<IconTrash size={16} />}
                  onClick={() => remove(connection.id)}
                >
                  Remove instance and token
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
        </Paper>
      ))}
    </Stack>
  );
};
