import {
  Accordion,
  Badge,
  Button,
  Code,
  Group,
  Loader,
  Paper,
  Stack,
  Table,
  Text,
  Tooltip,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconHistory, IconRestore } from '@tabler/icons-react';

import {
  type SnapshotEntryMeta,
  type SnapshotSummary,
  useSnapshots,
  type VariableMeta,
} from '@/api';
import { ErrorMessage } from '@/components/error-message';
import { useCollectionRoute, useDrafts } from '@/hooks';
import { formatRelative } from '@/utils';

import { restoreChanges } from './history-view.util';

export type HistoryViewProps = {
  variables: VariableMeta[];
};

const stateBadges: Record<
  SnapshotEntryMeta['state'],
  { label: string; color: string; hint: string }
> = {
  present: {
    label: 'had value',
    color: 'teal',
    hint: 'Restoring puts the recorded value, kind and flags back.',
  },
  absent: {
    label: 'absent',
    color: 'gray',
    hint: "Didn't exist then. Restoring deletes it.",
  },
  hidden: {
    label: 'hidden',
    color: 'dark',
    hint: "GitLab never returns hidden values, so this can't be restored.",
  },
};

const useQueueRestores = (variables: VariableMeta[]) => {
  const drafts = useDrafts();
  return (snapshotId: string, entries: SnapshotEntryMeta[]) => {
    const changes = restoreChanges(snapshotId, entries, variables);
    changes.forEach((change) => drafts.upsert(change));
    notifications.show(
      changes.length === 0
        ? { color: 'gray', message: 'Nothing to restore.' }
        : {
            color: 'violet',
            title: 'Restore queued',
            message: `Queued ${changes.length} restore${changes.length === 1 ? '' : 's'}. Apply from Review.`,
          },
    );
  };
};

type SnapshotPanelProps = {
  snapshot: SnapshotSummary;
  onRestore: (entries: SnapshotEntryMeta[]) => void;
};

const SnapshotPanel = (props: SnapshotPanelProps) => {
  const { snapshot, onRestore } = props;
  return (
    <Stack gap="sm">
      <Table verticalSpacing={4}>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Key</Table.Th>
            <Table.Th>Scope</Table.Th>
            <Table.Th>Before the apply</Table.Th>
            <Table.Th />
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {snapshot.entries.map((entry) => {
            const badge = stateBadges[entry.state];
            return (
              <Table.Tr key={`${entry.key}@${entry.scope}`}>
                <Table.Td ff="monospace" fw={600}>
                  {entry.key}
                </Table.Td>
                <Table.Td>
                  <Code>{entry.scope}</Code>
                </Table.Td>
                <Table.Td>
                  <Tooltip label={badge.hint}>
                    <Badge variant="light" color={badge.color}>
                      {badge.label}
                    </Badge>
                  </Tooltip>
                </Table.Td>
                <Table.Td ta="right">
                  <Button
                    size="compact-sm"
                    variant="subtle"
                    leftSection={<IconRestore size={16} />}
                    disabled={entry.state === 'hidden'}
                    onClick={() => onRestore([entry])}
                  >
                    Restore
                  </Button>
                </Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
      <Group justify="flex-end">
        <Button
          variant="light"
          color="violet"
          leftSection={<IconRestore size={16} />}
          onClick={() => onRestore(snapshot.entries)}
        >
          Restore all
        </Button>
      </Group>
    </Stack>
  );
};

const SnapshotHeader = (props: { snapshot: SnapshotSummary }) => {
  const { snapshot } = props;
  const count = snapshot.entries.length;
  return (
    <Group gap="sm">
      <Tooltip label={new Date(snapshot.takenAtMs).toLocaleString()}>
        <Text fw={600}>{formatRelative(snapshot.takenAtMs)}</Text>
      </Tooltip>
      <Text size="sm" c="dimmed">
        {count} variable{count === 1 ? '' : 's'}
      </Text>
    </Group>
  );
};

/** Snapshots taken before each apply, newest first, with restore actions that queue drafts. */
export const HistoryView = (props: HistoryViewProps) => {
  const { variables } = props;
  const snapshots = useSnapshots(useCollectionRoute());
  const queueRestores = useQueueRestores(variables);

  if (snapshots.isError) return <ErrorMessage error={snapshots.error} />;
  if (!snapshots.data)
    return (
      <Group justify="center" py="xl">
        <Loader />
      </Group>
    );
  if (snapshots.data.length === 0)
    return (
      <Paper withBorder p="xl" ta="center">
        <Stack align="center" gap="xs">
          <IconHistory size={20} />
          <Text c="dimmed">
            No snapshots yet. Varden records what every apply overwrites, so you
            can put it back here.
          </Text>
        </Stack>
      </Paper>
    );

  return (
    <Accordion variant="separated" defaultValue={snapshots.data[0].id}>
      {snapshots.data.map((snapshot) => (
        <Accordion.Item key={snapshot.id} value={snapshot.id}>
          <Accordion.Control>
            <SnapshotHeader snapshot={snapshot} />
          </Accordion.Control>
          <Accordion.Panel>
            <SnapshotPanel
              snapshot={snapshot}
              onRestore={(entries) => queueRestores(snapshot.id, entries)}
            />
          </Accordion.Panel>
        </Accordion.Item>
      ))}
    </Accordion>
  );
};
