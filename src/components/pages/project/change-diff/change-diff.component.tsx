import {
  ActionIcon,
  Badge,
  Button,
  Code,
  Group,
  Paper,
  Text,
  Tooltip,
} from '@mantine/core';
import { IconArrowRight, IconX } from '@tabler/icons-react';
import { useState } from 'react';

import type { Change, VariableMeta } from '@/api';
import { changeTarget } from '@/hooks';
import { snapshotTime } from '@/utils';

import { draftColors } from '../draft-badge';
import { FlagBadges } from '../flag-badges';
import { RevealValue } from '../reveal-value';

export type ChangeDiffProps = {
  change: Change;
  current?: VariableMeta;
  onDiscard: () => void;
};

const RestoreNote = (props: { snapshotId: string }) => {
  const { snapshotId } = props;
  const takenAt = snapshotTime(snapshotId);
  return (
    <Text size="sm" c="dimmed">
      value restored from snapshot{' '}
      <Code>
        {takenAt === null ? snapshotId : new Date(takenAt).toLocaleString()}
      </Code>{' '}
      when applied
    </Text>
  );
};

const NewValue = (props: { value: string | null }) => {
  const { value } = props;
  const [isShown, setIsShown] = useState(false);
  if (value === null)
    return (
      <Text size="sm" c="dimmed" fs="italic">
        value unchanged
      </Text>
    );
  return isShown ? (
    <Code block maw={420} style={{ whiteSpace: 'pre-wrap' }}>
      {value}
    </Code>
  ) : (
    <Button size="compact-sm" variant="subtle" onClick={() => setIsShown(true)}>
      Show new value
    </Button>
  );
};

export const ChangeDiff = (props: ChangeDiffProps) => {
  const { change, current, onDiscard } = props;
  const { key, scope } = changeTarget(change);
  return (
    <Paper withBorder p="sm">
      <Group wrap="nowrap" align="flex-start">
        <Badge color={draftColors[change.type]} variant="light" w={88}>
          {change.type}
        </Badge>
        <Group gap={6} w={260} wrap="nowrap">
          <Text ff="monospace" size="sm" fw={600} truncate>
            {key}
          </Text>
          <Code>{scope}</Code>
        </Group>
        <Group gap="xs" flex={1}>
          {current && <RevealValue meta={current} />}
          {change.type === 'copy' && (
            <Text size="sm" c="dimmed">
              value copied from <Code>{change.fromScope}</Code> when applied
            </Text>
          )}
          {change.type === 'restore' && (
            <RestoreNote snapshotId={change.snapshotId} />
          )}
          {(change.type === 'create' || change.type === 'update') && (
            <>
              {current && <IconArrowRight size={16} />}
              <FlagBadges
                kind={change.var.meta.kind}
                flags={change.var.meta.flags}
              />
              <NewValue value={change.var.value} />
            </>
          )}
        </Group>
        <Tooltip label="Discard this change">
          <ActionIcon variant="subtle" color="gray" onClick={onDiscard}>
            <IconX size={16} />
          </ActionIcon>
        </Tooltip>
      </Group>
    </Paper>
  );
};
