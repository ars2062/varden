import type { Change, ChangeResult } from '@/api';
import { ErrorMessage } from '@/components/error-message';
import { changeTarget } from '@/hooks';

import styles from './apply-results.module.scss';

export type ApplyResultsProps = {
  changes: Change[];
  results: ChangeResult[];
  onRebase: (key: string, scope: string, currentVersion: string | null) => void;
};

type OutcomeProps = {
  result: ChangeResult;
  onRebase: (currentVersion: string | null) => void;
};

const Outcome = (props: OutcomeProps) => {
  const { result, onRebase } = props;
  switch (result.type) {
    case 'applied':
      return <span className={styles['apply-results__applied']}>Applied</span>;
    case 'conflict':
      return (
        <span className={styles['apply-results__conflict']}>
          Changed on the server since you loaded it. Check the current value,
          then discard the draft or
          <button type="button" onClick={() => onRebase(result.currentVersion)}>
            Apply anyway
          </button>
        </span>
      );
    case 'invalid':
      return (
        <span className={styles['apply-results__conflict']}>
          {result.issues.map((issue) => issue.message).join(' ')}
        </span>
      );
    case 'failed':
      return <ErrorMessage error={result.error} />;
  }
};

export const ApplyResults = (props: ApplyResultsProps) => {
  const { changes, results, onRebase } = props;
  return (
    <ul className={styles['apply-results']}>
      {changes.map((change, index) => {
        const { key, scope } = changeTarget(change);
        return (
          <li key={`${key}@${scope}`} className={styles['apply-results__item']}>
            <code>{`${key} @ ${scope}`}</code>
            <Outcome
              result={results[index]}
              onRebase={(version) => onRebase(key, scope, version)}
            />
          </li>
        );
      })}
    </ul>
  );
};
