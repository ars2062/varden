import {
  Alert,
  Badge,
  Code,
  Group,
  Loader,
  Modal,
  Popover,
  Table,
  Text,
  UnstyledButton,
} from '@mantine/core';
import { useEffect, useState } from 'react';

import { revealValue, toCommandError, type VariableMeta } from '@/api';
import { ErrorMessage } from '@/components/error-message';
import { useCollectionRoute } from '@/hooks';
import { compareDotenvScopes, type DotenvCell } from '@/utils';

export type FileCompareProps = {
  /** The same file key in each scope to compare; `null` closes the modal. */
  entries: VariableMeta[] | null;
  onClose: () => void;
};

type Loaded = { values: Record<string, string | null> } | { error: unknown };

const groupColors = ['blue', 'orange', 'grape', 'cyan', 'pink'];

const Cell = (props: { cell?: DotenvCell; isUniform: boolean }) => {
  const { cell, isUniform } = props;
  if (!cell) return null;
  if (cell.state === 'missing')
    return (
      <Badge color="red" variant="light" fullWidth>
        missing
      </Badge>
    );
  return (
    <Popover withArrow shadow="md" position="bottom">
      <Popover.Target>
        <UnstyledButton w="100%">
          <Badge
            color={
              isUniform ? 'teal' : groupColors[cell.group % groupColors.length]
            }
            variant="light"
            fullWidth
            style={{ cursor: 'pointer' }}
          >
            {isUniform
              ? 'same'
              : `value ${String.fromCharCode(65 + cell.group)}`}
          </Badge>
        </UnstyledButton>
      </Popover.Target>
      <Popover.Dropdown maw={420}>
        <Code block style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
          {cell.value || '(empty)'}
        </Code>
      </Popover.Dropdown>
    </Popover>
  );
};

const Comparison = (props: { entries: VariableMeta[] }) => {
  const { entries } = props;
  const route = useCollectionRoute();
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    let isCurrent = true;
    Promise.all(
      entries.map(async (meta) => [
        meta.scope,
        meta.flags.hidden
          ? null
          : await revealValue(route, meta.key, meta.scope),
      ]),
    )
      .then(
        (pairs) =>
          isCurrent && setLoaded({ values: Object.fromEntries(pairs) }),
      )
      .catch(
        (error) => isCurrent && setLoaded({ error: toCommandError(error) }),
      );
    return () => {
      isCurrent = false;
    };
  }, [entries, route]);

  if (!loaded)
    return (
      <Group justify="center" py="xl">
        <Loader />
      </Group>
    );
  if ('error' in loaded) return <ErrorMessage error={loaded.error} />;

  const comparison = compareDotenvScopes(loaded.values);
  const scopes = entries
    .map((m) => m.scope)
    .filter(
      (s) => !comparison.hidden.includes(s) && !comparison.unparsed.includes(s),
    );
  const differing = comparison.entries.filter((r) => !r.isUniform).length;

  return (
    <>
      <Text size="sm" c="dimmed" mb="sm">
        {comparison.entries.length} entries, {differing} differ between scopes.
        Cells with the same letter hold the same value; click one to see it.
      </Text>
      {comparison.hidden.length + comparison.unparsed.length > 0 && (
        <Alert variant="light" color="gray" mb="sm" py="xs">
          Not compared:{' '}
          {[
            ...comparison.hidden.map((s) => `${s} (hidden)`),
            ...comparison.unparsed.map((s) => `${s} (not .env)`),
          ].join(', ')}
        </Alert>
      )}
      <Table.ScrollContainer minWidth={360}>
        <Table withColumnBorders verticalSpacing={6}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Entry</Table.Th>
              {scopes.map((scope) => (
                <Table.Th key={scope} ta="center">
                  {scope}
                </Table.Th>
              ))}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {comparison.entries.map((row) => (
              <Table.Tr key={row.key}>
                <Table.Td>
                  <Text ff="monospace" size="sm">
                    {row.key}
                  </Text>
                </Table.Td>
                {scopes.map((scope) => (
                  <Table.Td key={scope} p={4}>
                    <Cell cell={row.cells[scope]} isUniform={row.isUniform} />
                  </Table.Td>
                ))}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
    </>
  );
};

/** Modal comparing one `.env` file variable's entries across its scopes. */
export const FileCompare = (props: FileCompareProps) => {
  const { entries, onClose } = props;
  return (
    <Modal
      opened={!!entries}
      onClose={onClose}
      size="xl"
      title={
        <Text fw={600}>
          Compare <Code>{entries?.[0]?.key}</Code> across scopes
        </Text>
      }
    >
      {entries && <Comparison entries={entries} />}
    </Modal>
  );
};
