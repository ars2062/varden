import clsx from 'clsx';
import { type FormEvent, useState } from 'react';

import type { Change, VariableMeta } from '@/api';
import { useDrafts } from '@/hooks';
import { buildMatrix, type MatrixCell } from '@/utils';

import type { EditorTarget } from '../editor-dialog';
import styles from './scope-matrix.module.scss';

export type ScopeMatrixProps = {
  variables: VariableMeta[];
  onEdit: (target: EditorTarget) => void;
};

const cellLabel = (cell: MatrixCell, draft: Change | undefined) => {
  if (draft?.type === 'delete') return 'delete';
  if (draft) return 'edited';
  if (cell.state === 'set') return 'set';
  if (cell.state === 'inherited') return `↳ ${cell.meta?.scope}`;
  return '—';
};

export const ScopeMatrix = (props: ScopeMatrixProps) => {
  const { variables, onEdit } = props;
  const drafts = useDrafts();
  const [extraScopes, setExtraScopes] = useState<string[]>([]);
  const [newScope, setNewScope] = useState('');
  const [newKey, setNewKey] = useState('');
  const matrix = buildMatrix(variables, extraScopes);

  const addScope = (event: FormEvent) => {
    event.preventDefault();
    if (newScope.trim()) setExtraScopes([...extraScopes, newScope.trim()]);
    setNewScope('');
  };

  const addKey = (event: FormEvent) => {
    event.preventDefault();
    if (newKey.trim()) onEdit({ key: newKey.trim(), scope: '*' });
    setNewKey('');
  };

  const edit = (key: string, scope: string) => {
    const cell = matrix.cell(key, scope);
    onEdit({ key, scope, meta: cell.state === 'set' ? cell.meta : undefined });
  };

  return (
    <div className={styles['scope-matrix']}>
      <div className={styles['scope-matrix__toolbar']}>
        <form onSubmit={addKey}>
          <input
            placeholder="New key"
            value={newKey}
            onChange={(e) => setNewKey(e.target.value)}
          />
        </form>
        <form onSubmit={addScope}>
          <input
            placeholder="Add scope column"
            value={newScope}
            onChange={(e) => setNewScope(e.target.value)}
          />
        </form>
      </div>
      <div className={styles['scope-matrix__scroll']}>
        <table>
          <thead>
            <tr>
              <th>Key</th>
              {matrix.scopes.map((scope) => (
                <th key={scope}>{scope}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.keys.map((key) => (
              <tr key={key}>
                <td className={styles['scope-matrix__key']}>{key}</td>
                {matrix.scopes.map((scope) => {
                  const cell = matrix.cell(key, scope);
                  const draft = drafts.draftFor(key, scope);
                  return (
                    <td key={scope}>
                      <button
                        type="button"
                        className={clsx(
                          styles['scope-matrix__cell'],
                          styles[`scope-matrix__cell--${cell.state}`],
                          draft && styles['scope-matrix__cell--draft'],
                        )}
                        onClick={() => edit(key, scope)}
                      >
                        {cellLabel(cell, draft)}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
