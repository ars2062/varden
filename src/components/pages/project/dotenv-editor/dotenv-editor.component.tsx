import {
  ActionIcon,
  Alert,
  Button,
  Group,
  Stack,
  Table,
  Textarea,
  TextInput,
} from '@mantine/core';
import { IconPlus, IconTrash } from '@tabler/icons-react';
import { useState } from 'react';

import { monoInput } from '@/theme';
import { type DotenvEntry, type ParsedDotenv, serializeDotenv } from '@/utils';

export type DotenvEditorProps = {
  parsed: ParsedDotenv;
  onChange: (text: string) => void;
};

const KEY = /^[A-Za-z_][A-Za-z0-9_.-]*$/;

/** Key/value table over a `.env` file variable; writes the file back on every change. */
export const DotenvEditor = (props: DotenvEditorProps) => {
  const { parsed, onChange } = props;
  const [entries, setEntries] = useState<DotenvEntry[]>(parsed.entries);
  const keys = entries.map((e) => e.key);
  const duplicates = [
    ...new Set(keys.filter((key, i) => key && keys.indexOf(key) !== i)),
  ];

  const update = (next: DotenvEntry[]) => {
    setEntries(next);
    onChange(serializeDotenv(parsed.lines, next));
  };

  const setEntry = (id: string, patch: Partial<DotenvEntry>) =>
    update(entries.map((e) => (e.id === id ? { ...e, ...patch } : e)));

  const add = () =>
    update([...entries, { id: crypto.randomUUID(), key: '', value: '' }]);

  return (
    <Stack gap="xs">
      <Table withRowBorders={false} verticalSpacing={4} horizontalSpacing={4}>
        <Table.Tbody>
          {entries.map((entry) => (
            <Table.Tr key={entry.id}>
              <Table.Td w="38%" valign="top">
                <TextInput
                  aria-label="Entry key"
                  placeholder="KEY"
                  styles={monoInput}
                  value={entry.key}
                  error={entry.key !== '' && !KEY.test(entry.key)}
                  onChange={(e) =>
                    setEntry(entry.id, { key: e.currentTarget.value })
                  }
                />
              </Table.Td>
              <Table.Td valign="top">
                <Textarea
                  aria-label={`Value of ${entry.key}`}
                  placeholder="value"
                  autosize
                  minRows={1}
                  maxRows={6}
                  spellCheck={false}
                  styles={monoInput}
                  value={entry.value}
                  onChange={(e) =>
                    setEntry(entry.id, { value: e.currentTarget.value })
                  }
                />
              </Table.Td>
              <Table.Td w={36} valign="top" pt={8}>
                <ActionIcon
                  variant="subtle"
                  color="gray"
                  aria-label={`Remove ${entry.key}`}
                  onClick={() =>
                    update(entries.filter((e) => e.id !== entry.id))
                  }
                >
                  <IconTrash size={16} />
                </ActionIcon>
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      {duplicates.length > 0 && (
        <Alert color="yellow" variant="light" py="xs">
          Defined more than once (the last one wins): {duplicates.join(', ')}
        </Alert>
      )}
      <Group>
        <Button
          variant="light"
          size="xs"
          leftSection={<IconPlus size={14} />}
          onClick={add}
        >
          Add entry
        </Button>
      </Group>
    </Stack>
  );
};
