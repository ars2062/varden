import {
  ActionIcon,
  Badge,
  Button,
  Group,
  Kbd,
  Loader,
  SegmentedControl,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { Spotlight, spotlight } from '@mantine/spotlight';
import { IconListCheck, IconSearch } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';

import { useVariables, type VariableMeta } from '@/api';
import { ErrorMessage } from '@/components/error-message';
import {
  EditorDrawer,
  type EditorTarget,
  HistoryView,
  type ProjectView as View,
  ReviewView,
  ScopeCompare,
  ScopeMatrix,
  ScopeView,
  UnsavedGuard,
  VariableList,
  VariableTransfer,
  ViewTabs,
} from '@/components/pages/project';
import {
  DraftsProvider,
  useCollectionRoute,
  useDrafts,
  useIsPhone,
  useRecentCollections,
} from '@/hooks';

const views = [
  { value: 'matrix', label: 'Matrix' },
  { value: 'list', label: 'List' },
  { value: 'scope', label: 'By scope' },
  { value: 'compare', label: 'Compare' },
  { value: 'history', label: 'History' },
];

const VariableSearch = (props: {
  variables: VariableMeta[];
  onEdit: (t: EditorTarget) => void;
}) => {
  const { variables, onEdit } = props;
  return (
    <Spotlight
      shortcut="mod+K"
      nothingFound="No matching variable"
      highlightQuery
      scrollable
      maxHeight={420}
      searchProps={{
        leftSection: <IconSearch size={18} />,
        placeholder: 'Jump to a variable…',
      }}
      actions={variables.map((meta) => ({
        id: `${meta.key}@${meta.scope}`,
        label: meta.key,
        description: `scope ${meta.scope}`,
        onClick: () => onEdit({ key: meta.key, scope: meta.scope, meta }),
      }))}
    />
  );
};

const ProjectView = () => {
  const { view } = useParams() as { view: View };
  const variables = useVariables(useCollectionRoute());
  const [target, setTarget] = useState<EditorTarget | null>(null);
  const drafts = useDrafts();

  if (variables.isError) return <ErrorMessage error={variables.error} />;
  if (!variables.data)
    return (
      <Group justify="center" py="xl">
        <Loader />
      </Group>
    );

  const drafted = drafts.changes.flatMap((c) =>
    c.type === 'create' ? [c.var.meta] : [],
  );

  return (
    <>
      <VariableTransfer variables={variables.data} />
      {view === 'matrix' && (
        <ScopeMatrix
          variables={[...variables.data, ...drafted]}
          onEdit={setTarget}
        />
      )}
      {view === 'list' && (
        <VariableList variables={variables.data} onEdit={setTarget} />
      )}
      {view === 'compare' && <ScopeCompare variables={variables.data} />}
      {view === 'scope' && (
        <ScopeView variables={variables.data} onEdit={setTarget} />
      )}
      {view === 'history' && <HistoryView variables={variables.data} />}
      {view === 'review' && <ReviewView variables={variables.data} />}
      <VariableSearch variables={variables.data} onEdit={setTarget} />
      <EditorDrawer target={target} onClose={() => setTarget(null)} />
    </>
  );
};

const ProjectHeader = () => {
  const { view } = useParams() as { view: View };
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const drafts = useDrafts();
  const { collection } = useCollectionRoute();
  const isPhone = useIsPhone();
  const path = searchParams.get('path') ?? '';
  const go = (next: string) =>
    navigate(`../${next}?${searchParams}`, { relative: 'path' });

  if (isPhone)
    return (
      <Group justify="space-between" wrap="nowrap">
        <Stack gap={0} miw={0}>
          <Group gap="xs" wrap="nowrap">
            <Title order={4} lineClamp={1}>
              {path.split('/').pop()}
            </Title>
            {collection.kind === 'group' && (
              <Badge variant="light" color="grape" size="sm">
                group
              </Badge>
            )}
          </Group>
          <Text size="xs" c="dimmed" truncate>
            {path}
          </Text>
        </Stack>
        <ActionIcon
          variant="default"
          size="lg"
          aria-label="Search variables"
          onClick={() => spotlight.open()}
        >
          <IconSearch size={18} />
        </ActionIcon>
        <ViewTabs
          view={view}
          reviewCount={drafts.changes.length}
          onChange={go}
        />
      </Group>
    );

  return (
    <Group justify="space-between" wrap="nowrap">
      <Stack gap={0}>
        <Group gap="xs">
          <Title order={3}>{path.split('/').pop()}</Title>
          {collection.kind === 'group' && (
            <Badge variant="light" color="grape">
              group
            </Badge>
          )}
        </Group>
        <Text size="sm" c="dimmed">
          {path}
        </Text>
      </Stack>
      <Group gap="sm" wrap="nowrap">
        <Button
          variant="default"
          leftSection={<IconSearch size={16} />}
          rightSection={<Kbd size="xs">⌘K</Kbd>}
          onClick={() => spotlight.open()}
        >
          Search
        </Button>
        <SegmentedControl
          value={view === 'review' ? '' : view}
          onChange={go}
          data={views}
        />
        <Button
          variant={view === 'review' ? 'filled' : 'light'}
          leftSection={<IconListCheck size={16} />}
          rightSection={
            drafts.changes.length > 0 ? (
              <Badge size="sm" circle color="orange">
                {drafts.changes.length}
              </Badge>
            ) : null
          }
          onClick={() => go('review')}
        >
          Review
        </Button>
      </Group>
    </Group>
  );
};

export default function ProjectPage() {
  const route = useCollectionRoute();
  const [searchParams] = useSearchParams();
  const { remember } = useRecentCollections();
  const path = searchParams.get('path') ?? '';

  useEffect(() => {
    if (path) remember({ ...route, path });
  }, [route, path, remember]);

  return (
    <DraftsProvider
      key={`${route.connectionId}/${route.collection.kind}/${route.collection.id}`}
    >
      <Stack gap="lg">
        <ProjectHeader />
        <ProjectView />
        <UnsavedGuard />
      </Stack>
    </DraftsProvider>
  );
}
