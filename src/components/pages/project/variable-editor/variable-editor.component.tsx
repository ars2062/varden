import {
  Alert,
  Button,
  Group,
  SegmentedControl,
  Stack,
  Switch,
  Textarea,
  TextInput,
} from '@mantine/core';
import { IconTrash } from '@tabler/icons-react';
import { type FormEvent, useEffect, useState } from 'react';

import {
  type Change,
  type Issue,
  validateVariable,
  type VariableMeta,
} from '@/api';
import { monoInput } from '@/theme';

import {
  type EditorForm,
  initialForm,
  toChange,
  toVariable,
} from './variable-editor.util';

export type VariableEditorProps = {
  meta?: VariableMeta;
  draft?: Change;
  target: { key: string; scope: string };
  /** The server value; `null` for new or hidden variables. */
  original: string | null;
  onSave: (change: Change) => void;
  onDelete: (change: Change) => void;
  onCancel: () => void;
};

const flagOptions = [
  {
    name: 'protected',
    label: 'Protected',
    description: 'Only exported to protected branches and tags',
  },
  {
    name: 'masked',
    label: 'Masked',
    description: 'Replaced with [MASKED] in job logs',
  },
  {
    name: 'hidden',
    label: 'Hidden',
    description: 'Masked, and never shown again in GitLab (set on create only)',
  },
  { name: 'raw', label: 'Raw', description: "Don't expand $ references" },
] as const;

export const VariableEditor = (props: VariableEditorProps) => {
  const { meta, draft, target, original, onSave, onDelete, onCancel } = props;
  const [form, setForm] = useState<EditorForm>(() =>
    initialForm(meta, draft, target, original),
  );
  const [issues, setIssues] = useState<Issue[]>([]);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const isNew = !meta;
  const isHidden = form.flags.hidden;
  const hasErrors = issues.some((i) => i.level === 'Error');

  useEffect(() => {
    let isCurrent = true;
    validateVariable(toVariable(form, meta, original))
      .then((result) => isCurrent && setIssues(result))
      .catch(() => isCurrent && setIssues([]));
    return () => {
      isCurrent = false;
    };
  }, [form, meta, original]);

  const set = <K extends keyof EditorForm>(field: K, value: EditorForm[K]) =>
    setForm((current) => ({ ...current, [field]: value }));

  const setFlag = (name: keyof EditorForm['flags'], value: boolean) =>
    set('flags', {
      ...form.flags,
      [name]: value,
      ...(name === 'hidden' && value ? { masked: true } : {}),
    });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSave(toChange(form, meta, original));
  };

  const remove = () => {
    if (!meta) return;
    if (!isConfirmingDelete) return setIsConfirmingDelete(true);
    onDelete({
      type: 'delete',
      key: meta.key,
      scope: meta.scope,
      baseVersion: meta.version,
    });
  };

  return (
    <Stack component="form" onSubmit={submit} gap="md">
      <Group grow align="flex-start">
        <TextInput
          label="Key"
          required
          readOnly={!isNew}
          variant={isNew ? 'default' : 'filled'}
          styles={monoInput}
          value={form.key}
          onChange={(e) => set('key', e.currentTarget.value)}
        />
        <TextInput
          label="Environment scope"
          readOnly={!isNew}
          variant={isNew ? 'default' : 'filled'}
          value={form.scope}
          onChange={(e) => set('scope', e.currentTarget.value)}
        />
      </Group>
      <SegmentedControl
        value={form.kind}
        onChange={(value) => set('kind', value as EditorForm['kind'])}
        data={[
          { value: 'Env', label: 'Variable' },
          { value: 'File', label: 'File' },
        ]}
      />
      <Textarea
        label="Value"
        description={
          isHidden && !isNew
            ? 'Hidden on GitLab. Type a new value to replace it, or leave empty to keep it.'
            : undefined
        }
        placeholder={isHidden && !isNew ? '••••••••' : undefined}
        autosize
        minRows={form.kind === 'File' ? 8 : 2}
        maxRows={20}
        spellCheck={false}
        styles={monoInput}
        data-autofocus
        value={form.value}
        onChange={(e) => set('value', e.currentTarget.value)}
      />
      <Stack gap="xs">
        {flagOptions.map((flag) => (
          <Switch
            key={flag.name}
            label={flag.label}
            description={flag.description}
            checked={form.flags[flag.name]}
            disabled={
              (flag.name === 'hidden' && !isNew) ||
              (flag.name === 'masked' && isHidden)
            }
            onChange={(e) => setFlag(flag.name, e.currentTarget.checked)}
          />
        ))}
      </Stack>
      {issues.map((issue) => (
        <Alert
          key={issue.field + issue.message}
          variant="light"
          color={issue.level === 'Error' ? 'red' : 'yellow'}
          py="xs"
        >
          {issue.message}
        </Alert>
      ))}
      <Group justify="space-between" mt="sm">
        {isNew ? (
          <span />
        ) : (
          <Button
            variant={isConfirmingDelete ? 'filled' : 'light'}
            color="red"
            leftSection={<IconTrash size={16} />}
            onClick={remove}
          >
            {isConfirmingDelete ? 'Confirm delete' : 'Delete'}
          </Button>
        )}
        <Group gap="xs">
          <Button variant="default" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={hasErrors}>
            Save draft
          </Button>
        </Group>
      </Group>
    </Stack>
  );
};
