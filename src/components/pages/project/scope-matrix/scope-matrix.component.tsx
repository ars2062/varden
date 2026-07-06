import {
  Badge,
  Button,
  Group,
  Popover,
  Table,
  Text,
  TextInput,
  UnstyledButton,
} from '@mantine/core';
import {
  IconColumnInsertRight,
  IconPlus,
  IconSearch,
} from '@tabler/icons-react';
import { type FormEvent, useState } from 'react';

import type { VariableMeta } from '@/api';
import { useDrafts } from '@/hooks';
import { buildMatrix } from '@/utils';

import type { EditorTarget } from '../editor-drawer';
import { FileCompare } from '../file-compare';
import { RowMenu } from '../row-menu';
import { MatrixCell } from './matrix-cell.component';
import styles from './scope-matrix.module.scss';

export type ScopeMatrixProps = {
  variables: VariableMeta[];
  onEdit: (target: EditorTarget) => void;
};

const isComparableFile = (entries: VariableMeta[]) =>
  entries.length > 1 && entries.every((m) => m.kind === 'File');

export const ScopeMatrix = (props: ScopeMatrixProps) => {
  const { variables, onEdit } = props;
  const drafts = useDrafts();
  const [extraScopes, setExtraScopes] = useState<string[]>([]);
  const [newScope, setNewScope] = useState('');
  const [isAddingScope, setIsAddingScope] = useState(false);
  const [search, setSearch] = useState('');
  const [comparing, setComparing] = useState<VariableMeta[] | null>(null);
  const matrix = buildMatrix(variables, extraScopes);
  const keys = matrix.keys.filter((key) =>
    key.toLowerCase().includes(search.trim().toLowerCase()),
  );

  const addScope = (event: FormEvent) => {
    event.preventDefault();
    if (newScope.trim()) setExtraScopes([...extraScopes, newScope.trim()]);
    setNewScope('');
    setIsAddingScope(false);
  };

  const edit = (key: string, scope: string) => {
    const cell = matrix.cell(key, scope);
    const isOnServer = cell.state === 'set' && cell.meta?.version !== '';
    onEdit({ key, scope, meta: isOnServer ? cell.meta : undefined });
  };

  const setEntries = (key: string) =>
    matrix.scopes.flatMap((scope) => {
      const cell = matrix.cell(key, scope);
      return cell.state === 'set' && cell.meta && cell.meta.version !== ''
        ? [cell.meta]
        : [];
    });

  return (
    <>
      <Group mb="md" justify="space-between">
        <TextInput
          placeholder="Filter keys"
          leftSection={<IconSearch size={16} />}
          value={search}
          onChange={(e) => setSearch(e.currentTarget.value)}
        />
        <Group gap="xs">
          <Popover
            opened={isAddingScope}
            onChange={setIsAddingScope}
            position="bottom-end"
            trapFocus
          >
            <Popover.Target>
              <Button
                variant="default"
                leftSection={<IconColumnInsertRight size={16} />}
                onClick={() => setIsAddingScope((o) => !o)}
              >
                Scope
              </Button>
            </Popover.Target>
            <Popover.Dropdown>
              <form onSubmit={addScope}>
                <TextInput
                  placeholder="e.g. develop or review/*"
                  value={newScope}
                  onChange={(e) => setNewScope(e.currentTarget.value)}
                />
              </form>
            </Popover.Dropdown>
          </Popover>
          <Button
            leftSection={<IconPlus size={16} />}
            onClick={() => onEdit({ key: '', scope: '*' })}
          >
            Variable
          </Button>
        </Group>
      </Group>
      <Table.ScrollContainer minWidth={480}>
        <Table
          highlightOnHover
          withColumnBorders
          verticalSpacing={6}
          className={styles['scope-matrix']}
        >
          <Table.Thead>
            <Table.Tr>
              <Table.Th className={styles['scope-matrix__key']}>Key</Table.Th>
              {matrix.scopes.map((scope) => (
                <Table.Th key={scope} ta="center">
                  {scope}
                </Table.Th>
              ))}
              <Table.Th w={44} />
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {keys.map((key) => (
              <Table.Tr key={key}>
                <Table.Td className={styles['scope-matrix__key']}>
                  <Text ff="monospace" size="sm">
                    {key}
                  </Text>
                </Table.Td>
                {matrix.scopes.map((scope) => (
                  <Table.Td key={scope} p={4}>
                    <MatrixCell
                      cell={matrix.cell(key, scope)}
                      draft={drafts.draftFor(key, scope)}
                      onClick={() => edit(key, scope)}
                    />
                  </Table.Td>
                ))}
                <Table.Td p={4}>
                  {setEntries(key).length > 0 && (
                    <RowMenu
                      entries={setEntries(key)}
                      onEdit={onEdit}
                      onCompare={
                        isComparableFile(setEntries(key))
                          ? () => setComparing(setEntries(key))
                          : undefined
                      }
                    />
                  )}
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      {keys.length === 0 && (
        <Text c="dimmed" ta="center" py="xl">
          No variables.{' '}
          <UnstyledButton
            c="indigo"
            onClick={() => onEdit({ key: '', scope: '*' })}
          >
            Add one
          </UnstyledButton>
        </Text>
      )}
      <Group gap="md" mt="md">
        <Badge variant="light">set</Badge>
        <Text size="xs" c="dimmed">
          ↳ inherited from another scope · — not set
        </Text>
      </Group>
      <FileCompare entries={comparing} onClose={() => setComparing(null)} />
    </>
  );
};
