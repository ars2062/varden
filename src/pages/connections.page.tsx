import { Stack, Title } from '@mantine/core';

import { ConnectionForm, ConnectionList } from '@/components/pages/connections';

export default function ConnectionsPage() {
  return (
    <Stack gap="lg">
      <Title order={2}>GitLab instances</Title>
      <ConnectionList />
      <ConnectionForm />
    </Stack>
  );
}
