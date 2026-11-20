import { Autocomplete, Button, Code, Group, Table, Text } from '@mantine/core';
import { useState } from 'react';

import type { VariableMeta } from '@/api';
import { resolveScope } from '@/utils';

import { DraftBadge } from '../draft-badge';
import type { EditorTarget } from '../editor-drawer';
import { FlagBadges } from '../flag-badges';
import { RevealValue } from '../reveal-value';
import { RowMenu } from '../row-menu';
import { StackedTable } from '../stacked-table';

export type ScopeViewProps = {
  variables: VariableMeta[];
  onEdit: (target: EditorTarget) => void;
};

export const ScopeView = (props: ScopeViewProps) => {
  const { variables, onEdit } = props;
  const scopes = [...new Set(variables.map((v) => v.scope))]
    .filter((s) => s !== '*')
    .sort();
  const [env, setEnv] = useState(scopes[0] ?? '');
  const resolved = resolveScope(variables, env);

  return (
    <>
      <Group mb="md" align="flex-end">
        <Autocomplete
          label="What a pipeline in this environment receives"
          placeholder="Environment name"
          w={320}
          data={scopes}
          value={env}
          onChange={setEnv}
        />
      </Group>
      <StackedTable highlightOnHover verticalSpacing="xs">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Key</Table.Th>
            <Table.Th>From scope</Table.Th>
            <Table.Th>Flags</Table.Th>
            <Table.Th>Value</Table.Th>
            <Table.Th />
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {resolved.map((meta) => {
            const isExact = meta.scope === env;
            return (
              <Table.Tr key={meta.key}>
                <Table.Td>
                  <Text ff="monospace" size="sm">
                    {meta.key}
                  </Text>
                </Table.Td>
                <Table.Td>
                  <Code c={isExact ? undefined : 'dimmed'}>{meta.scope}</Code>
                </Table.Td>
                <Table.Td>
                  <FlagBadges kind={meta.kind} flags={meta.flags} />
                </Table.Td>
                <Table.Td>
                  <RevealValue meta={meta} />
                </Table.Td>
                <Table.Td>
                  <Group gap={4} justify="flex-end" wrap="nowrap">
                    <DraftBadge varKey={meta.key} scope={meta.scope} />
                    {!isExact && env && (
                      <Button
                        size="compact-sm"
                        variant="subtle"
                        onClick={() => onEdit({ key: meta.key, scope: env })}
                      >
                        Override here
                      </Button>
                    )}
                    <RowMenu entries={[meta]} onEdit={onEdit} />
                  </Group>
                </Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </StackedTable>
    </>
  );
};
