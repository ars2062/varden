import { Button, Code, Group, Stack, Text } from '@mantine/core';
import { IconAlertTriangle, IconCircleCheck } from '@tabler/icons-react';

import type { Change, ChangeResult } from '@/api';
import { ErrorMessage } from '@/components/error-message';
import { changeTarget } from '@/hooks';

export type ApplyResultsProps = {
  changes: Change[];
  results: ChangeResult[];
  onRebase: (key: string, scope: string, currentVersion: string | null) => void;
};

type OutcomeProps = {
  result: ChangeResult;
  onRebase: (currentVersion: string | null) => void;
};

const Outcome = (props: OutcomeProps) => {
  const { result, onRebase } = props;
  switch (result.type) {
    case 'applied':
      return (
        <Group gap={4} c="teal">
          <IconCircleCheck size={16} />
          <Text size="sm">Applied</Text>
        </Group>
      );
    case 'conflict':
      return (
        <Group gap="xs" c="yellow.7">
          <IconAlertTriangle size={16} />
          <Text size="sm">
            Changed on the server since you loaded it. Check the current value,
            then discard the draft or
          </Text>
          <Button
            size="compact-sm"
            variant="light"
            color="yellow"
            onClick={() => onRebase(result.currentVersion)}
          >
            Apply anyway
          </Button>
        </Group>
      );
    case 'invalid':
      return (
        <Text size="sm" c="red">
          {result.issues.map((issue) => issue.message).join(' ')}
        </Text>
      );
    case 'failed':
      return <ErrorMessage error={result.error} />;
  }
};

export const ApplyResults = (props: ApplyResultsProps) => {
  const { changes, results, onRebase } = props;
  return (
    <Stack gap="xs" component="ul" p={0} m={0} style={{ listStyle: 'none' }}>
      {changes.map((change, index) => {
        const { key, scope } = changeTarget(change);
        return (
          <Group
            key={`${key}@${scope}`}
            component="li"
            wrap="nowrap"
            align="flex-start"
          >
            <Code>{`${key} @ ${scope}`}</Code>
            <Outcome
              result={results[index]}
              onRebase={(version) => onRebase(key, scope, version)}
            />
          </Group>
        );
      })}
    </Stack>
  );
};
