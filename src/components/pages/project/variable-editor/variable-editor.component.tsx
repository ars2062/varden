import { type FormEvent, useEffect, useState } from 'react';

import {
  type Change,
  type Issue,
  validateVariable,
  type VariableMeta,
} from '@/api';

import styles from './variable-editor.module.scss';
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
  onSave: (change: Change) => void;
  onDelete: (change: Change) => void;
  onCancel: () => void;
};

const flagNames = ['protected', 'masked', 'hidden', 'raw'] as const;

export const VariableEditor = (props: VariableEditorProps) => {
  const { meta, draft, target, onSave, onDelete, onCancel } = props;
  const [form, setForm] = useState<EditorForm>(() =>
    initialForm(meta, draft, target),
  );
  const [issues, setIssues] = useState<Issue[]>([]);
  const isNew = !meta;
  const hasErrors = issues.some((i) => i.level === 'Error');

  useEffect(() => {
    let isCurrent = true;
    validateVariable(toVariable(form)).then((result) => {
      if (isCurrent) setIssues(result);
    });
    return () => {
      isCurrent = false;
    };
  }, [form]);

  const set = <K extends keyof EditorForm>(field: K, value: EditorForm[K]) =>
    setForm((current) => ({ ...current, [field]: value }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSave(toChange(form, meta));
  };

  const remove = () =>
    meta &&
    onDelete({
      type: 'delete',
      key: meta.key,
      scope: meta.scope,
      baseVersion: meta.version,
    });

  return (
    <form className={styles['variable-editor']} onSubmit={submit}>
      <div className={styles['variable-editor__row']}>
        <label className={styles['variable-editor__field']}>
          Key
          <input
            required
            readOnly={!isNew}
            value={form.key}
            onChange={(e) => set('key', e.target.value)}
          />
        </label>
        <label className={styles['variable-editor__field']}>
          Scope
          <input
            readOnly={!isNew}
            value={form.scope}
            onChange={(e) => set('scope', e.target.value)}
          />
        </label>
        <label className={styles['variable-editor__field']}>
          Type
          <select
            value={form.kind}
            onChange={(e) => set('kind', e.target.value as EditorForm['kind'])}
          >
            <option value="Env">Variable</option>
            <option value="File">File</option>
          </select>
        </label>
      </div>
      <div className={styles['variable-editor__row']}>
        {flagNames.map((name) => (
          <label key={name} className={styles['variable-editor__check']}>
            <input
              type="checkbox"
              checked={form.flags[name]}
              disabled={name === 'hidden' && !isNew}
              onChange={(e) =>
                set('flags', { ...form.flags, [name]: e.target.checked })
              }
            />
            {name}
          </label>
        ))}
      </div>
      {form.value === null ? (
        <button type="button" onClick={() => set('value', '')}>
          {meta?.flags.hidden ? 'Replace hidden value' : 'Change value'}
        </button>
      ) : (
        <label className={styles['variable-editor__field']}>
          Value
          <textarea
            className={styles['variable-editor__value']}
            rows={form.kind === 'File' ? 10 : 3}
            spellCheck={false}
            value={form.value}
            onChange={(e) => set('value', e.target.value)}
          />
        </label>
      )}
      {issues.length > 0 && (
        <ul className={styles['variable-editor__issues']}>
          {issues.map((issue) => (
            <li
              key={issue.field + issue.message}
              className={
                styles[`variable-editor__issue--${issue.level.toLowerCase()}`]
              }
            >
              {issue.message}
            </li>
          ))}
        </ul>
      )}
      <div className={styles['variable-editor__actions']}>
        {!isNew && (
          <button type="button" onClick={remove}>
            Delete
          </button>
        )}
        <span className={styles['variable-editor__spacer']} />
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" disabled={hasErrors}>
          Save draft
        </button>
      </div>
    </form>
  );
};
