import { Loader, NavLink, Paper, Stack, TextInput } from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { IconFolder, IconSearch } from '@tabler/icons-react';
import { useState } from 'react';
import { Link } from 'react-router';

import { useProjects } from '@/api';
import { ErrorMessage } from '@/components/error-message';

export type ProjectSearchProps = {
  connectionId: string;
};

export const ProjectSearch = (props: ProjectSearchProps) => {
  const { connectionId } = props;
  const [query, setQuery] = useState('');
  const [debouncedQuery] = useDebouncedValue(query, 250);
  const projects = useProjects(connectionId, debouncedQuery);

  return (
    <Stack maw={560}>
      <TextInput
        autoFocus
        size="md"
        placeholder="Search your projects"
        leftSection={<IconSearch size={18} />}
        rightSection={projects.isFetching ? <Loader size="xs" /> : null}
        value={query}
        onChange={(e) => setQuery(e.currentTarget.value)}
      />
      {projects.isError && <ErrorMessage error={projects.error} />}
      {!!projects.data?.length && (
        <Paper withBorder p={4}>
          {projects.data.map((project) => (
            <NavLink
              key={project.id}
              component={Link}
              to={`/c/${connectionId}/p/${project.id}/matrix?path=${encodeURIComponent(project.pathWithNamespace)}`}
              label={project.pathWithNamespace.split('/').pop()}
              description={project.pathWithNamespace}
              leftSection={<IconFolder size={18} />}
            />
          ))}
        </Paper>
      )}
    </Stack>
  );
};
