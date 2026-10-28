import { Alert } from '@mantine/core';
import { IconAlertTriangle } from '@tabler/icons-react';

import { toCommandError } from '@/api';

export type ErrorMessageProps = {
  error: unknown;
};

const explanations: Record<string, string> = {
  Unauthorized:
    "Token rejected. Check it hasn't expired and has the api scope.",
  Forbidden:
    'Access denied. Managing variables needs the Maintainer role (Owner for groups).',
  NotFound: 'Not found. It may have been deleted.',
  Network: "Couldn't reach GitLab. Check the URL and your VPN.",
  Keychain: "Couldn't read the token from the system keychain.",
};

export const ErrorMessage = (props: ErrorMessageProps) => {
  const { error } = props;
  const { code, message } = toCommandError(error);
  return (
    <Alert
      role="alert"
      color="red"
      variant="light"
      icon={<IconAlertTriangle size={18} />}
      title={explanations[code] ?? 'Something went wrong'}
    >
      {message}
    </Alert>
  );
};
