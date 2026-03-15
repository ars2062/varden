import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router';

import { useVariables } from '@/api';
import { ErrorMessage } from '@/components/error-message';
import {
  EditorDialog,
  type EditorTarget,
  ReviewView,
  ScopeMatrix,
  ScopeView,
  VariableList,
  type View,
  ViewTabs,
} from '@/components/pages/project';
import { DraftsProvider, useDrafts, useProjectRoute } from '@/hooks';

const ProjectView = () => {
  const { view } = useParams() as { view: View };
  const variables = useVariables(useProjectRoute());
  const [target, setTarget] = useState<EditorTarget | null>(null);
  const drafts = useDrafts();

  if (variables.isError) return <ErrorMessage error={variables.error} />;
  if (!variables.data) return <p>Loading…</p>;

  const drafted = drafts.changes.flatMap((c) =>
    c.type === 'create' ? [c.var.meta] : [],
  );

  return (
    <>
      {view === 'matrix' && (
        <ScopeMatrix
          variables={[...variables.data, ...drafted]}
          onEdit={setTarget}
        />
      )}
      {view === 'list' && (
        <VariableList variables={variables.data} onEdit={setTarget} />
      )}
      {view === 'review' && <ReviewView variables={variables.data} />}
      {view === 'scope' && (
        <ScopeView variables={variables.data} onEdit={setTarget} />
      )}
      <EditorDialog target={target} onClose={() => setTarget(null)} />
    </>
  );
};

export default function ProjectPage() {
  const route = useProjectRoute();
  const [searchParams] = useSearchParams();
  return (
    <DraftsProvider key={`${route.connectionId}/${route.projectId}`}>
      <h1>{searchParams.get('path')}</h1>
      <ViewTabs />
      <ProjectView />
    </DraftsProvider>
  );
}
