import { useParams } from 'react-router';

import { ProjectSearch } from '@/components/pages/connections';

export default function ProjectsPage() {
  const { connectionId = '' } = useParams();
  return (
    <>
      <h1>Pick a project</h1>
      <ProjectSearch connectionId={connectionId} />
    </>
  );
}
