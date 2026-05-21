import { Badge } from '@mantine/core';

import { useDrafts } from '@/hooks';

export type DraftBadgeProps = {
  varKey: string;
  scope: string;
};

/** Shows whether a key/scope has a pending draft, and which kind. */
export const DraftBadge = (props: DraftBadgeProps) => {
  const { varKey, scope } = props;
  const draft = useDrafts().draftFor(varKey, scope);
  if (!draft) return null;
  const color = { create: 'teal', update: 'yellow', delete: 'red' }[draft.type];
  const label = { create: 'new', update: 'edited', delete: 'deleting' }[
    draft.type
  ];
  return (
    <Badge size="sm" color={color} variant="light">
      {label}
    </Badge>
  );
};
