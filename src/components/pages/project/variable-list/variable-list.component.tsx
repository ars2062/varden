import { Code, Group, Select, Table, Text, TextInput } from '@mantine/core';
import { IconSearch } from '@tabler/icons-react';
import { useState } from 'react';

import type { VariableMeta } from '@/api';
import { useDrafts } from '@/hooks';

import { DraftBadge } from '../draft-badge';
import type { EditorTarget } from '../editor-drawer';
import { FlagBadges } from '../flag-badges';
import { RevealValue } from '../reveal-value';
import { RowMenu } from '../row-menu';
import { StackedTable } from '../stacked-table';
import { filterVariables, type ListFilter } from './variable-list.util';

export type VariableListProps = {
  variables: VariableMeta[];
  onEdit: (target: EditorTarget) => void;
};

export const VariableList = (props: VariableListProps) => {
  const { variables, onEdit } = props;
  const [filter, setFilter] = useState<ListFilter>({
    search: '',
    kind: 'all',
    flag: 'any',
  });
  const drafts = useDrafts();
  const rows = filterVariables(variables, filter);

  return (
    <>
      <Group mb="md">
        <TextInput
          placeholder="Filter keys"
          leftSection={<IconSearch size={16} />}
          value={filter.search}
          onChange={(e) =>
            setFilter({ ...filter, search: e.currentTarget.value })
          }
        />
        <Select
          w={140}
          value={filter.kind}
          allowDeselect={false}
          onChange={(value) =>
            setFilter({ ...filter, kind: value as ListFilter['kind'] })
          }
          data={[
            { value: 'all', label: 'All types' },
            { value: 'Env', label: 'Variables' },
            { value: 'File', label: 'Files' },
          ]}
        />
        <Select
          w={140}
          value={filter.flag}
          allowDeselect={false}
          onChange={(value) =>
            setFilter({ ...filter, flag: value as ListFilter['flag'] })
          }
          data={[
            { value: 'any', label: 'Any flags' },
            { value: 'protected', label: 'Protected' },
            { value: 'masked', label: 'Masked' },
            { value: 'hidden', label: 'Hidden' },
            { value: 'raw', label: 'Raw' },
          ]}
        />
      </Group>
      <StackedTable highlightOnHover verticalSpacing="xs">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Key</Table.Th>
            <Table.Th>Scope</Table.Th>
            <Table.Th>Flags</Table.Th>
            <Table.Th>Value</Table.Th>
            <Table.Th w={140} />
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {rows.map((meta) => {
            const isDeleted =
              drafts.draftFor(meta.key, meta.scope)?.type === 'delete';
            return (
              <Table.Tr
                key={`${meta.key}@${meta.scope}`}
                opacity={isDeleted ? 0.55 : 1}
              >
                <Table.Td>
                  <Text
                    ff="monospace"
                    size="sm"
                    td={isDeleted ? 'line-through' : undefined}
                    style={{ cursor: 'pointer' }}
                    onClick={() =>
                      onEdit({ key: meta.key, scope: meta.scope, meta })
                    }
                  >
                    {meta.key}
                  </Text>
                </Table.Td>
                <Table.Td>
                  <Code>{meta.scope}</Code>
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
                    <RowMenu entries={[meta]} onEdit={onEdit} />
                  </Group>
                </Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </StackedTable>
      {rows.length === 0 && (
        <Text c="dimmed" ta="center" py="xl">
          No variables match.
        </Text>
      )}
    </>
  );
};
