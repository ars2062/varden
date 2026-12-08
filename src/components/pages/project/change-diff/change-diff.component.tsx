import {
  ActionIcon,
  Badge,
  Button,
  Code,
  Group,
  Paper,
  Stack,
  Text,
  Tooltip,
} from '@mantine/core';
import { IconArrowRight, IconX } from '@tabler/icons-react';
import { useState } from 'react';

import type { Change, VariableMeta } from '@/api';
import { changeTarget, useIsPhone } from '@/hooks';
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

const Details = (props: { change: Change; current?: VariableMeta }) => {
  const { change, current } = props;
  return (
    <Group gap="xs" flex={1}>
      {current && <RevealValue meta={current} />}
      {change.type === 'copy' && (
        <Text size="sm" c="dimmed">
          value copied from <Code>{change.fromScope}</Code> when applied
        </Text>
      )}
      {change.type === 'transfer' && (
        <>
          <FlagBadges kind={change.meta.kind} flags={change.meta.flags} />
          <Text size="sm" c="dimmed">
            Copied or imported value held securely in Varden
          </Text>
        </>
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
  );
};

const Discard = (props: { onDiscard: () => void }) => (
  <Tooltip label="Discard this change">
    <ActionIcon
      variant="subtle"
      color="gray"
      aria-label="Discard this change"
      onClick={props.onDiscard}
    >
      <IconX size={16} />
    </ActionIcon>
  </Tooltip>
);

/** One drafted change: what it targets and what it will do. Stacks onto two lines on phones. */
export const ChangeDiff = (props: ChangeDiffProps) => {
  const { change, current, onDiscard } = props;
  const { key, scope } = changeTarget(change);
  const isPhone = useIsPhone();
  const badge = (
    <Badge
      color={draftColors[change.type]}
      variant="light"
      w={isPhone ? undefined : 88}
      style={{ flexShrink: 0 }}
    >
      {change.type}
    </Badge>
  );
  const target = (
    <Group gap={6} w={isPhone ? undefined : 260} miw={0} wrap="nowrap">
      <Text ff="monospace" size="sm" fw={600} truncate>
        {key}
      </Text>
      <Code>{scope}</Code>
    </Group>
  );

  if (isPhone)
    return (
      <Paper withBorder p="sm">
        <Stack gap="xs">
          <Group justify="space-between" wrap="nowrap">
            <Group gap="xs" wrap="nowrap" miw={0}>
              {badge}
              {target}
            </Group>
            <Discard onDiscard={onDiscard} />
          </Group>
          <Details change={change} current={current} />
        </Stack>
      </Paper>
    );

  return (
    <Paper withBorder p="sm">
      <Group wrap="nowrap" align="flex-start">
        {badge}
        {target}
        <Details change={change} current={current} />
        <Discard onDiscard={onDiscard} />
      </Group>
    </Paper>
  );
};
