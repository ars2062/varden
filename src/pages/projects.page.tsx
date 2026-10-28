import { Stack, Title } from '@mantine/core';
import { useParams } from 'react-router';

import { ProjectSearch } from '@/components/pages/connections';

export default function ProjectsPage() {
  const { connectionId = '' } = useParams();
  return (
    <Stack gap="lg">
      <Title order={2}>Open a project or group</Title>
      <ProjectSearch connectionId={connectionId} />
    </Stack>
  );
}
