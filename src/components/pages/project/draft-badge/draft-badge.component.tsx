import { Badge } from '@mantine/core';

import { useDrafts } from '@/hooks';

import { draftColors, draftLabels } from './draft-badge.constants';

export type DraftBadgeProps = {
  varKey: string;
  scope: string;
};

/** Shows whether a key/scope has a pending draft, and which kind. */
export const DraftBadge = (props: DraftBadgeProps) => {
  const { varKey, scope } = props;
  const draft = useDrafts().draftFor(varKey, scope);
  if (!draft) return null;
  return (
    <Badge size="sm" color={draftColors[draft.type]} variant="light">
      {draftLabels[draft.type]}
    </Badge>
  );
};
