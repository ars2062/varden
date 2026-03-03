import { useParams } from 'react-router';

import type { ProjectRoute } from '@/api';

export const useProjectRoute = (): ProjectRoute => {
  const { connectionId = '', projectId = '0' } = useParams();
  return { connectionId, projectId: Number(projectId) };
};
