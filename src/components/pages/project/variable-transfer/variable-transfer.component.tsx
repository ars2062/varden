import {
  Alert,
  Button,
  Checkbox,
  Group,
  Modal,
  MultiSelect,
  PasswordInput,
  ScrollArea,
  Stack,
  Text,
} from '@mantine/core';
import { useHotkeys } from '@mantine/hooks';
import { notifications } from '@mantine/notifications';
import {
  IconClipboard,
  IconCopy,
  IconDownload,
  IconUpload,
} from '@tabler/icons-react';
import { useRef, useState } from 'react';

import {
  copyVariables,
  copyVariableValue,
  exportVariables,
  importVariables,
  toCommandError,
  type TransferSummary,
  variableClipboard,
  type VariableMeta,
} from '@/api';
import { ErrorMessage } from '@/components/error-message';
import { changeTarget, useCollectionRoute, useDrafts } from '@/hooks';

import { transferChanges, variableId } from './variable-transfer.util';

export type VariableTransferProps = { variables: VariableMeta[] };

type Dialog = 'export' | 'import' | 'value' | null;

/** Saved-variable transfers with metadata-only selection and review before writes. */
export const VariableTransfer = (props: VariableTransferProps) => {
  const { variables } = props;
  const route = useCollectionRoute();
  const drafts = useDrafts();
  const [selected, setSelected] = useState<string[]>([]);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [transfer, setTransfer] = useState<TransferSummary | null>(null);
  const [canOverwrite, setCanOverwrite] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const busy = useRef(false);
  const targets = variables.filter((v) => selected.includes(variableId(v)));
  const hasHidden = targets.some((v) => v.flags.hidden);
  const drafted = new Set(
    drafts.changes.map((change) => {
      const target = changeTarget(change);
      return JSON.stringify([target.key, target.scope]);
    }),
  );
  const changes = transfer
    ? transferChanges(transfer, variables, drafted, canOverwrite)
    : [];

  const run = async (action: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setIsBusy(true);
    setError(null);
    try {
      await action();
    } catch (failure) {
      setError(failure);
      notifications.show({
        color: 'red',
        title: 'Transfer failed',
        message: toCommandError(failure).message,
      });
    } finally {
      busy.current = false;
      setIsBusy(false);
    }
  };

  const close = () => {
    if (busy.current) return;
    setDialog(null);
    setTransfer(null);
    setPassword('');
    setConfirmation('');
    setError(null);
    setCanOverwrite(false);
  };

  const copy = () => {
    if (!targets.length || hasHidden) return;
    void run(async () => {
      await copyVariables(route, targets);
      notifications.show({
        color: 'teal',
        message: `Copied ${targets.length} saved variable(s) inside Varden. Open another project and paste.`,
      });
    });
  };

  const paste = () =>
    void run(async () => {
      const copied = await variableClipboard();
      if (!copied) {
        notifications.show({
          message: 'Copy saved variables in Varden first.',
        });
        return;
      }
      setCanOverwrite(false);
      setTransfer(copied);
    });

  const open = (next: Dialog) => {
    setError(null);
    setDialog(next);
  };

  const shortcut = (action: () => void) => {
    if (
      dialog ||
      transfer ||
      busy.current ||
      document.querySelector('[role="dialog"]')
    )
      return;
    action();
  };

  useHotkeys([
    ['mod+shift+C', () => shortcut(copy)],
    ['mod+shift+V', () => shortcut(paste)],
    [
      'mod+alt+C',
      () =>
        shortcut(() => {
          if (targets.length === 1 && !hasHidden) open('value');
        }),
    ],
    [
      'mod+shift+E',
      () =>
        shortcut(() => {
          if (targets.length && !hasHidden) open('export');
        }),
    ],
    ['mod+shift+I', () => shortcut(() => open('import'))],
  ]);

  const submit = () =>
    void run(async () => {
      if (dialog === 'value') {
        await copyVariableValue(route, targets[0]);
        notifications.show({
          color: 'teal',
          message: 'Value copied to the system clipboard.',
        });
      } else if (dialog === 'export') {
        const saved = await exportVariables(route, targets, password);
        if (saved)
          notifications.show({
            color: 'teal',
            message: 'Encrypted archive saved.',
          });
      } else if (dialog === 'import') {
        const imported = await importVariables(password);
        if (imported) {
          setCanOverwrite(false);
          setTransfer(imported);
        }
      }
      setDialog(null);
      setPassword('');
      setConfirmation('');
    });

  const stage = () => {
    changes.forEach((change) => drafts.upsert(change));
    notifications.show({
      color: 'teal',
      message: `Staged ${changes.length} variable(s). Open Review to apply to GitLab.`,
    });
    close();
  };

  return (
    <Stack gap="xs">
      <Text size="sm" c="dimmed">
        Transfer saved variables, including their scopes, types and flags.
        Unsaved edits are not copied.
      </Text>
      <Group align="flex-end">
        <MultiSelect
          label="Variables to transfer"
          placeholder="Select one or more variables"
          searchable
          clearable
          hidePickedOptions
          data={variables
            .filter((v) => !v.flags.hidden)
            .map((v) => ({
              value: variableId(v),
              label: `${v.key} (${v.scope})`,
            }))}
          value={selected}
          onChange={setSelected}
          disabled={isBusy || !!dialog || !!transfer}
          flex={1}
          miw={220}
        />
        <Button
          variant="subtle"
          disabled={isBusy}
          onClick={() =>
            setSelected(
              variables.filter((v) => !v.flags.hidden).map(variableId),
            )
          }
        >
          Select all readable
        </Button>
      </Group>
      <Group gap="xs">
        <Button
          variant="default"
          leftSection={<IconCopy size={16} />}
          title="Ctrl/⌘+Shift+C"
          disabled={!targets.length || hasHidden || isBusy}
          onClick={copy}
        >
          Copy variables
        </Button>
        <Button
          variant="default"
          leftSection={<IconClipboard size={16} />}
          title="Ctrl/⌘+Shift+V"
          disabled={isBusy}
          onClick={paste}
        >
          Paste variables
        </Button>
        <Button
          variant="default"
          title="Ctrl/⌘+Alt+C"
          disabled={targets.length !== 1 || hasHidden || isBusy}
          onClick={() => open('value')}
        >
          Copy value
        </Button>
        <Button
          variant="default"
          leftSection={<IconDownload size={16} />}
          title="Ctrl/⌘+Shift+E"
          disabled={!targets.length || hasHidden || isBusy}
          onClick={() => open('export')}
        >
          Export
        </Button>
        <Button
          variant="default"
          leftSection={<IconUpload size={16} />}
          title="Ctrl/⌘+Shift+I"
          disabled={isBusy}
          onClick={() => open('import')}
        >
          Import
        </Button>
      </Group>
      <Text size="xs" c="dimmed">
        Ctrl/⌘ + Shift: C copy variables · V paste · E export · I import. Ctrl/⌘
        + Alt + C: copy one value. Shortcuts leave text fields alone. Hidden
        values cannot be transferred.
      </Text>
      <Modal
        opened={dialog !== null}
        onClose={close}
        title={
          dialog === 'value'
            ? 'Copy value to system clipboard?'
            : dialog === 'export'
              ? 'Export encrypted variables'
              : 'Import encrypted variables'
        }
        centered
        closeOnClickOutside={!isBusy}
        closeOnEscape={!isBusy}
        withCloseButton={!isBusy}
      >
        <Stack>
          {dialog === 'value' ? (
            <Alert color="yellow">
              The plaintext value will be available to other apps and clipboard
              history. Varden does not clear clipboard history.
            </Alert>
          ) : (
            <>
              <Text size="sm">
                Varden archives are password-encrypted. Keep the password
                separately; it cannot be recovered. Choose a file in the next
                step.
              </Text>
              <PasswordInput
                label="Archive password"
                description="At least 12 characters"
                value={password}
                onChange={(e) => setPassword(e.currentTarget.value)}
                disabled={isBusy}
                autoComplete="off"
              />
              {dialog === 'export' && (
                <PasswordInput
                  label="Confirm password"
                  value={confirmation}
                  onChange={(e) => setConfirmation(e.currentTarget.value)}
                  disabled={isBusy}
                  autoComplete="off"
                />
              )}
            </>
          )}
          {error != null && <ErrorMessage error={error} />}
          <Button
            loading={isBusy}
            onClick={submit}
            disabled={
              dialog !== 'value' &&
              (Array.from(password).length < 12 ||
                (dialog === 'export' && password !== confirmation))
            }
          >
            {dialog === 'value'
              ? 'Copy plaintext value'
              : dialog === 'export'
                ? 'Save encrypted archive'
                : 'Choose archive and preview'}
          </Button>
        </Stack>
      </Modal>
      <Modal
        opened={!!transfer && !dialog}
        onClose={close}
        title="Review variable transfer"
        centered
      >
        <Stack>
          <Text size="sm">
            Scopes, types and flags are preserved. Existing drafts are skipped.
            No changes reach GitLab until you apply them from Review.
          </Text>
          <Checkbox
            label="Overwrite existing destination variables"
            checked={canOverwrite}
            onChange={(event) => setCanOverwrite(event.currentTarget.checked)}
          />
          <ScrollArea.Autosize mah={260}>
            {transfer?.variables.map((meta) => {
              const isDrafted = drafted.has(variableId(meta));
              const exists = variables.some(
                (v) => variableId(v) === variableId(meta),
              );
              return (
                <Text size="sm" key={variableId(meta)}>
                  {meta.key} ({meta.scope}) —{' '}
                  {isDrafted
                    ? 'skip: pending draft'
                    : exists
                      ? canOverwrite
                        ? 'overwrite'
                        : 'skip: already exists'
                      : 'create'}
                </Text>
              );
            })}
          </ScrollArea.Autosize>
          <Button disabled={!changes.length} onClick={stage}>
            Stage {changes.length} variable(s)
          </Button>
        </Stack>
      </Modal>
    </Stack>
  );
};
