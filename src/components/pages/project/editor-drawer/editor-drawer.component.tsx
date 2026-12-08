import { Code, Drawer, Group, Loader, Text } from '@mantine/core';
import { useEffect } from 'react';

import { type Change, useReveal, type VariableMeta } from '@/api';
import { ErrorMessage } from '@/components/error-message';
import { useCollectionRoute, useDrafts, useIsPhone } from '@/hooks';

import { VariableEditor } from '../variable-editor';

export type EditorTarget = { key: string; scope: string; meta?: VariableMeta };

export type EditorDrawerProps = {
  target: EditorTarget | null;
  onClose: () => void;
};

const EditorBody = (props: { target: EditorTarget; onClose: () => void }) => {
  const { target, onClose } = props;
  const drafts = useDrafts();
  const reveal = useReveal(useCollectionRoute());
  const draft = drafts.draftFor(target.key, target.scope);
  const shouldLoad = !!target.meta && !target.meta.flags.hidden;

  useEffect(() => {
    if (shouldLoad && draft?.type !== 'transfer')
      reveal.mutate({ key: target.key, scope: target.scope });
    // Load once per opened target.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = (change: Change) => {
    drafts.upsert(change);
    onClose();
  };

  if (draft?.type === 'transfer')
    return (
      <Text size="sm">
        This variable has a pending paste or import. Apply it from Review, or
        discard the draft before editing.
      </Text>
    );
  if (reveal.isError) return <ErrorMessage error={reveal.error} />;
  if (shouldLoad && !reveal.isSuccess)
    return (
      <Group justify="center" py="xl">
        <Loader />
      </Group>
    );

  return (
    <VariableEditor
      meta={target.meta}
      draft={drafts.draftFor(target.key, target.scope)}
      target={target}
      original={reveal.data ?? null}
      onSave={save}
      onDelete={save}
      onCancel={onClose}
    />
  );
};

/** Right-hand drawer that edits one variable and stores the result as a draft. */
export const EditorDrawer = (props: EditorDrawerProps) => {
  const { target, onClose } = props;
  const isPhone = useIsPhone();
  return (
    <Drawer
      opened={!!target}
      onClose={onClose}
      position="right"
      size={isPhone ? '100%' : 'lg'}
      styles={{
        body: {
          paddingBottom:
            'calc(var(--mantine-spacing-md) + env(safe-area-inset-bottom))',
        },
      }}
      title={
        target?.meta ? (
          <Text fw={600}>
            Edit <Code>{target.key}</Code> in <Code>{target.scope}</Code>
          </Text>
        ) : (
          <Text fw={600}>New variable</Text>
        )
      }
    >
      {target && (
        <EditorBody
          key={`${target.key}@${target.scope}`}
          target={target}
          onClose={onClose}
        />
      )}
    </Drawer>
  );
};
