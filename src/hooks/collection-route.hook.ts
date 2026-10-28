import { useMemo } from 'react';
import { useParams } from 'react-router';

import type { CollectionRoute } from '@/api';

/**
 * The connection and collection from the URL (`/c/:connectionId/:kind/:id/…`, kind `p` or `g`);
 * the object is stable while they don't change.
 */
export const useCollectionRoute = (): CollectionRoute => {
  const { connectionId = '', kind = 'p', id = '0' } = useParams();
  return useMemo(
    () => ({
      connectionId,
      collection: { kind: kind === 'g' ? 'group' : 'project', id: Number(id) },
    }),
    [connectionId, kind, id],
  );
};
