import { useReveal, type VariableMeta } from '@/api';
import { ErrorMessage } from '@/components/error-message';
import { useProjectRoute } from '@/hooks';

import styles from './reveal-value.module.scss';

export type RevealValueProps = {
  meta: VariableMeta;
};

export const RevealValue = (props: RevealValueProps) => {
  const { meta } = props;
  const reveal = useReveal(useProjectRoute());

  if (meta.flags.hidden)
    return <span className={styles['reveal-value__muted']}>hidden</span>;
  if (reveal.isError) return <ErrorMessage error={reveal.error} />;
  if (reveal.isSuccess)
    return (
      <span className={styles['reveal-value']}>
        <code className={styles['reveal-value__value']}>{reveal.data}</code>
        <button type="button" onClick={() => reveal.reset()}>
          Hide
        </button>
      </span>
    );
  return (
    <button
      type="button"
      disabled={reveal.isPending}
      onClick={() => reveal.mutate({ key: meta.key, scope: meta.scope })}
    >
      Reveal
    </button>
  );
};
