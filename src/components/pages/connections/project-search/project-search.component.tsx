import {
  Alert,
  Badge,
  Loader,
  NavLink,
  Paper,
  Stack,
  TextInput,
} from '@mantine/core';
import { useDebouncedValue } from '@mantine/hooks';
import { IconFolder, IconSearch, IconUsersGroup } from '@tabler/icons-react';
import { useState } from 'react';
import { Link } from 'react-router';

import { type CollectionRef, type FailedSearch, useSearch } from '@/api';
import { ErrorMessage } from '@/components/error-message';
import { collectionPrefix, collectionUrl } from '@/utils';

export type ProjectSearchProps = {
  connectionId: string;
};

const failedLabels: Record<FailedSearch['kind'], string> = {
  group: 'groups',
  project: 'projects',
};

const ResultLink = (props: { connectionId: string; result: CollectionRef }) => {
  const { connectionId, result } = props;
  const isGroup = result.collection.kind === 'group';
  return (
    <NavLink
      component={Link}
      to={collectionUrl(connectionId, result.collection, 'matrix', result.path)}
      label={result.path.split('/').pop()}
      description={result.path}
      leftSection={
        isGroup ? <IconUsersGroup size={18} /> : <IconFolder size={18} />
      }
      rightSection={
        <Badge variant="light" color={isGroup ? 'grape' : 'gray'}>
          {result.collection.kind}
        </Badge>
      }
    />
  );
};

/** Searches a connection's projects and groups and links to each result's matrix. */
export const ProjectSearch = (props: ProjectSearchProps) => {
  const { connectionId } = props;
  const [query, setQuery] = useState('');
  const [debouncedQuery] = useDebouncedValue(query, 250);
  const search = useSearch(connectionId, debouncedQuery);

  return (
    <Stack maw={560}>
      <TextInput
        autoFocus
        size="md"
        placeholder="Search your projects and groups"
        leftSection={<IconSearch size={18} />}
        rightSection={search.isFetching ? <Loader size="xs" /> : null}
        value={query}
        onChange={(e) => setQuery(e.currentTarget.value)}
      />
      {search.isError && <ErrorMessage error={search.error} />}
      {search.data?.failed.map((failure) => (
        <Alert key={failure.kind} color="yellow" variant="light">
          Couldn't search {failedLabels[failure.kind]}: {failure.error.message}
        </Alert>
      ))}
      {!!search.data?.items.length && (
        <Paper withBorder p={4}>
          {search.data.items.map((result) => (
            <ResultLink
              key={collectionPrefix(connectionId, result.collection)}
              connectionId={connectionId}
              result={result}
            />
          ))}
        </Paper>
      )}
    </Stack>
  );
};
