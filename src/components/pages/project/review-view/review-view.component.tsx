import { type Change, useApply, useIsApplying, type VariableMeta } from '@/api';
import { ErrorMessage } from '@/components/error-message';
import { changeTarget, useDrafts, useProjectRoute } from '@/hooks';

import { ApplyResults } from '../apply-results';
import { ChangeDiff } from '../change-diff';
import styles from './review-view.module.scss';

export type ReviewViewProps = {
  variables: VariableMeta[];
};

export const ReviewView = (props: ReviewViewProps) => {
  const { variables } = props;
  const drafts = useDrafts();
  const route = useProjectRoute();
  const apply = useApply(route, drafts.settleApply);
  const isApplying = useIsApplying(route);

  const currentOf = (change: Change) => {
    const { key, scope } = changeTarget(change);
    return variables.find((v) => v.key === key && v.scope === scope);
  };

  const submit = () => apply.mutate(drafts.changes);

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
            <button type="button" onClick={drafts.clear} disabled={isApplying}>
              Discard all
            </button>
            <button type="button" onClick={submit} disabled={isApplying}>
              {isApplying
                ? 'Applying…'
                : `Apply ${drafts.changes.length} changes`}
            </button>
          </div>
        </>
      )}
      {apply.isError && <ErrorMessage error={apply.error} />}
      {drafts.lastApply && (
        <section>
          <h2 className={styles['review-view__title']}>Last apply</h2>
          <ApplyResults
            changes={drafts.lastApply.changes}
            results={drafts.lastApply.results}
            onRebase={drafts.rebase}
          />
        </section>
      )}
    </div>
  );
};
