import { toCommandError } from '@/api';

import styles from './error-message.module.scss';

export type ErrorMessageProps = {
  error: unknown;
};

const explanations: Record<string, string> = {
  Unauthorized:
    "Token rejected. Check it hasn't expired and has the api scope.",
  Forbidden: 'Access denied. Managing variables needs the Maintainer role.',
  NotFound: 'Not found. It may have been deleted.',
  Keychain: "Couldn't read the token from the system keychain.",
};

export const ErrorMessage = (props: ErrorMessageProps) => {
  const { error } = props;
  const { code, message } = toCommandError(error);
  return (
    <div role="alert" className={styles['error-message']}>
      {explanations[code] && (
        <p className={styles['error-message__title']}>{explanations[code]}</p>
      )}
      <p className={styles['error-message__detail']}>{message}</p>
    </div>
  );
};
