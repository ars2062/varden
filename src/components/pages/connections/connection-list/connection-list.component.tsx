import { Link } from 'react-router';

import { useConnections, useRemoveConnection } from '@/api';
import { ErrorMessage } from '@/components/error-message';

import styles from './connection-list.module.scss';

export const ConnectionList = () => {
  const connections = useConnections();
  const removeConnection = useRemoveConnection();

  if (connections.isError) return <ErrorMessage error={connections.error} />;
  if (!connections.data?.length)
    return (
      <p className={styles['connection-list__empty']}>No instances yet.</p>
    );

  return (
    <ul className={styles['connection-list']}>
      {connections.data.map((connection) => (
        <li key={connection.id} className={styles['connection-list__item']}>
          <Link to={`/c/${connection.id}`}>{connection.name}</Link>
          <span className={styles['connection-list__url']}>
            {connection.baseUrl}
          </span>
          <button
            type="button"
            onClick={() => removeConnection.mutate(connection.id)}
          >
            Remove
          </button>
        </li>
      ))}
    </ul>
  );
};
