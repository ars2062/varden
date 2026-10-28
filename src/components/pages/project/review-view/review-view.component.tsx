import { Button, Group, Paper, Stack, Text, Title } from '@mantine/core';
import { IconCloudUpload } from '@tabler/icons-react';

import { type Change, useApply, useIsApplying, type VariableMeta } from '@/api';
import { ErrorMessage } from '@/components/error-message';
import { changeTarget, useCollectionRoute, useDrafts } from '@/hooks';

import { ApplyResults } from '../apply-results';
import { ChangeDiff } from '../change-diff';

export type ReviewViewProps = {
  variables: VariableMeta[];
};

export const ReviewView = (props: ReviewViewProps) => {
  const { variables } = props;
  const drafts = useDrafts();
  const route = useCollectionRoute();
  const apply = useApply(route, drafts.settleApply);
  const isApplying = useIsApplying(route);
  const count = drafts.changes.length;

  const currentOf = (change: Change) => {
    const { key, scope } = changeTarget(change);
    return variables.find((v) => v.key === key && v.scope === scope);
  };

  return (
    <Stack gap="lg">
      {count === 0 ? (
        <Paper withBorder p="xl" ta="center">
          <Text c="dimmed">
            No pending changes. Edits you make land here before they reach
            GitLab.
          </Text>
        </Paper>
      ) : (
        <>
          <Stack gap="xs">
            {drafts.changes.map((change) => {
              const { key, scope } = changeTarget(change);
              return (
                <ChangeDiff
                  key={`${key}@${scope}`}
                  change={change}
                  current={currentOf(change)}
                  onDiscard={() => drafts.discard(key, scope)}
                />
              );
            })}
          </Stack>
          <Group justify="flex-end">
            <Button
              variant="default"
              onClick={drafts.clear}
              disabled={isApplying}
            >
              Discard all
            </Button>
            <Button
              leftSection={<IconCloudUpload size={16} />}
              loading={isApplying}
              onClick={() => apply.mutate(drafts.changes)}
            >
              Apply {count} {count === 1 ? 'change' : 'changes'} to GitLab
            </Button>
          </Group>
        </>
      )}
      {apply.isError && <ErrorMessage error={apply.error} />}
      {drafts.lastApply && (
        <Paper withBorder p="md">
          <Title order={5} mb="sm">
            Last apply
          </Title>
          <ApplyResults
            changes={drafts.lastApply.changes}
            results={drafts.lastApply.results}
            onRebase={drafts.rebase}
          />
        </Paper>
      )}
    </Stack>
  );
};
