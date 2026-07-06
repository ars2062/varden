import { useMemo } from 'react';
import { useParams } from 'react-router';

import type { ProjectRoute } from '@/api';

/** The connection and project from the URL; the object is stable while they don't change. */
export const useProjectRoute = (): ProjectRoute => {
  const { connectionId = '', projectId = '0' } = useParams();
  return useMemo(
    () => ({ connectionId, projectId: Number(projectId) }),
    [connectionId, projectId],
  );
};
