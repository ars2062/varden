import { useEffect, useRef } from 'react';

import type { Change, VariableMeta } from '@/api';
import { useDrafts } from '@/hooks';

import { VariableEditor } from '../variable-editor';
import styles from './editor-dialog.module.scss';

export type EditorTarget = { key: string; scope: string; meta?: VariableMeta };

export type EditorDialogProps = {
  target: EditorTarget | null;
  onClose: () => void;
};

/** Opens the variable editor in a modal and stores the result as a draft. */
export const EditorDialog = (props: EditorDialogProps) => {
  const { target, onClose } = props;
  const dialog = useRef<HTMLDialogElement>(null);
  const drafts = useDrafts();

  useEffect(() => {
    if (target) dialog.current?.showModal();
    else dialog.current?.close();
  }, [target]);

  const save = (change: Change) => {
    drafts.upsert(change);
    onClose();
  };

  return (
    <dialog ref={dialog} className={styles['editor-dialog']} onClose={onClose}>
      {target && (
        <VariableEditor
          key={`${target.key}@${target.scope}`}
          meta={target.meta}
          draft={drafts.draftFor(target.key, target.scope)}
          target={target}
          onSave={save}
          onDelete={save}
          onCancel={onClose}
        />
      )}
    </dialog>
  );
};
