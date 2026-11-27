import {
  Badge,
  Box,
  Button,
  Checkbox,
  Flex,
  Group,
  Paper,
  Select,
  Stack,
  Table,
  Text,
  Title,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconArrowRight, IconCopy } from '@tabler/icons-react';
import { useState } from 'react';

import type { VariableMeta } from '@/api';
import { useDrafts } from '@/hooks';
import { compareScopes } from '@/utils';

import { DraftBadge } from '../draft-badge';
import { FlagBadges } from '../flag-badges';

export type ScopeCompareProps = {
  variables: VariableMeta[];
};

type Section = {
  title: string;
  color: string;
  rows: { left?: VariableMeta; right?: VariableMeta }[];
};

export const ScopeCompare = (props: ScopeCompareProps) => {
  const { variables } = props;
  const drafts = useDrafts();
  const scopes = [...new Set(variables.map((v) => v.scope))].sort((a, b) =>
    a === '*' ? -1 : b === '*' ? 1 : a.localeCompare(b),
  );
  const [a, setA] = useState<string | null>(scopes[0] ?? null);
  const [b, setB] = useState<string | null>(scopes[1] ?? null);
  const [shouldOverwrite, setShouldOverwrite] = useState(false);

  if (scopes.length < 2)
    return (
      <Text c="dimmed">
        This project has only one scope, so there's nothing to compare.
      </Text>
    );

  const diff = a && b && a !== b ? compareScopes(variables, a, b) : null;

  const queueCopy = (source: VariableMeta, target?: VariableMeta) =>
    drafts.upsert({
      type: 'copy',
      key: source.key,
      fromScope: source.scope,
      toScope: b ?? '',
      baseVersion: target?.version ?? null,
    });

  const cloneAll = () => {
    if (!diff) return;
    const candidates = [
      ...diff.onlyInA.map((left) => ({ left, right: undefined })),
      ...(shouldOverwrite
        ? diff.different.map(([left, right]) => ({ left, right }))
        : []),
    ];
    const copyable = candidates.filter(({ left }) => !left.flags.hidden);
    const skipped = candidates
      .filter(({ left }) => left.flags.hidden)
      .map(({ left }) => left.key);
    copyable.forEach(({ left, right }) => queueCopy(left, right));
    notifications.show({
      color: skipped.length ? 'yellow' : 'teal',
      title: `Queued ${copyable.length} cop${copyable.length === 1 ? 'y' : 'ies'} to ${b}`,
      message: skipped.length
        ? `Skipped hidden ${skipped.join(', ')}: re-enter them by hand. Apply from Review.`
        : 'Apply them from Review.',
    });
  };

  const sections: Section[] = diff
    ? [
        {
          title: `Only in ${a}`,
          color: 'blue',
          rows: diff.onlyInA.map((left) => ({ left })),
        },
        {
          title: 'Different',
          color: 'yellow',
          rows: diff.different.map(([left, right]) => ({ left, right })),
        },
        {
          title:
            'Hidden in both scopes: GitLab never returns these values, so they are not compared',
          color: 'dark',
          rows: diff.hidden.map((left) => ({ left })),
        },
        {
          title: `Only in ${b}`,
          color: 'grape',
          rows: diff.onlyInB.map((right) => ({ right })),
        },
      ]
    : [];

  return (
    <Stack gap="lg">
      <Flex
        direction={{ base: 'column', sm: 'row' }}
        align={{ base: 'stretch', sm: 'flex-end' }}
        gap="md"
      >
        <Select
          label="Compare"
          data={scopes}
          value={a}
          onChange={setA}
          allowDeselect={false}
          w={{ base: '100%', sm: 200 }}
        />
        <Box visibleFrom="sm" mb={10}>
          <IconArrowRight size={18} />
        </Box>
        <Select
          label="with"
          data={scopes}
          value={b}
          onChange={setB}
          allowDeselect={false}
          w={{ base: '100%', sm: 200 }}
        />
      </Flex>
      {diff && (
        <>
          <Group gap="xs">
            <Badge variant="light" color="blue">
              {diff.onlyInA.length} only in {a}
            </Badge>
            <Badge variant="light" color="yellow">
              {diff.different.length} different
            </Badge>
            <Badge variant="light" color="grape">
              {diff.onlyInB.length} only in {b}
            </Badge>
            <Badge variant="light" color="gray">
              {diff.same.length} identical
            </Badge>
            {diff.hidden.length > 0 && (
              <Badge variant="light" color="dark">
                {diff.hidden.length} hidden in both (not compared)
              </Badge>
            )}
          </Group>
          <Paper withBorder p="md">
            <Flex
              direction={{ base: 'column', sm: 'row' }}
              justify="space-between"
              align={{ base: 'stretch', sm: 'center' }}
              gap="md"
            >
              <Stack gap={4}>
                <Text fw={600}>
                  Clone {a} → {b}
                </Text>
                <Checkbox
                  label={`Also overwrite the ${diff.different.length} that differ`}
                  checked={shouldOverwrite}
                  disabled={diff.different.length === 0}
                  onChange={(e) => setShouldOverwrite(e.currentTarget.checked)}
                />
              </Stack>
              <Button
                leftSection={<IconCopy size={16} />}
                disabled={
                  diff.onlyInA.length +
                    (shouldOverwrite ? diff.different.length : 0) ===
                  0
                }
                onClick={cloneAll}
              >
                Queue copies
              </Button>
            </Flex>
          </Paper>
          {sections
            .filter((section) => section.rows.length > 0)
            .map((section) => (
              <Stack key={section.title} gap="xs">
                <Title order={5}>{section.title}</Title>
                <Table verticalSpacing={6}>
                  <Table.Tbody>
                    {section.rows.map(({ left, right }) => {
                      const meta = (left ?? right) as VariableMeta;
                      return (
                        <Table.Tr key={meta.key}>
                          <Table.Td>
                            <Text ff="monospace" size="sm">
                              {meta.key}
                            </Text>
                          </Table.Td>
                          <Table.Td>
                            {left && (
                              <FlagBadges kind={left.kind} flags={left.flags} />
                            )}
                          </Table.Td>
                          <Table.Td>
                            {right && (
                              <FlagBadges
                                kind={right.kind}
                                flags={right.flags}
                              />
                            )}
                          </Table.Td>
                          <Table.Td w={200} ta="right">
                            <Group gap={4} justify="flex-end" wrap="nowrap">
                              <DraftBadge varKey={meta.key} scope={b ?? ''} />
                              {left && (
                                <Button
                                  size="compact-sm"
                                  variant="subtle"
                                  disabled={left.flags.hidden}
                                  title={
                                    left.flags.hidden
                                      ? "Hidden values can't be copied"
                                      : undefined
                                  }
                                  onClick={() => queueCopy(left, right)}
                                >
                                  Copy to {b}
                                </Button>
                              )}
                            </Group>
                          </Table.Td>
                        </Table.Tr>
                      );
                    })}
                  </Table.Tbody>
                </Table>
              </Stack>
            ))}
        </>
      )}
    </Stack>
  );
};
