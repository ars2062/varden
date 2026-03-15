import { useState } from 'react';

import {
  type Change,
  type ChangeResult,
  useApply,
  type VariableMeta,
} from '@/api';
import { ErrorMessage } from '@/components/error-message';
import { changeTarget, useDrafts, useProjectRoute } from '@/hooks';

import { ApplyResults } from '../apply-results';
import { ChangeDiff } from '../change-diff';
import styles from './review-view.module.scss';
import { unappliedChanges } from './review-view.util';

export type ReviewViewProps = {
  variables: VariableMeta[];
};

type LastApply = { changes: Change[]; results: ChangeResult[] };

export const ReviewView = (props: ReviewViewProps) => {
  const { variables } = props;
  const drafts = useDrafts();
  const apply = useApply(useProjectRoute());
  const [lastApply, setLastApply] = useState<LastApply | null>(null);

  const currentOf = (change: Change) => {
    const { key, scope } = changeTarget(change);
    return variables.find((v) => v.key === key && v.scope === scope);
  };

  const submit = () => {
    const changes = drafts.changes;
    apply.mutate(changes, {
      onSuccess: (results) => {
        setLastApply({ changes, results });
        drafts.replaceAll(unappliedChanges(changes, results));
      },
    });
  };

  return (
    <div className={styles['review-view']}>
      {drafts.changes.length === 0 ? (
        <p className={styles['review-view__empty']}>No pending changes.</p>
      ) : (
        <>
          <ul className={styles['review-view__list']}>
            {drafts.changes.map((change) => {
              const { key, scope } = changeTarget(change);
              return (
                <ChangeDiff
                  key={`${key}@${scope}`}
                  change={change}
                  current={currentOf(change)}
                  onDiscard={() => drafts.discard(key, scope)}
                />
              );
            })}
          </ul>
          <div className={styles['review-view__actions']}>
            <button
              type="button"
              onClick={drafts.clear}
              disabled={apply.isPending}
            >
              Discard all
            </button>
            <button type="button" onClick={submit} disabled={apply.isPending}>
              {apply.isPending
                ? 'Applying…'
                : `Apply ${drafts.changes.length} changes`}
            </button>
          </div>
        </>
      )}
      {apply.isError && <ErrorMessage error={apply.error} />}
      {lastApply && (
        <section>
          <h2 className={styles['review-view__title']}>Last apply</h2>
          <ApplyResults
            changes={lastApply.changes}
            results={lastApply.results}
          />
        </section>
      )}
    </div>
  );
};
