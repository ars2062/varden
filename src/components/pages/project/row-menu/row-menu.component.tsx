import { ActionIcon, Menu } from '@mantine/core';
import {
  IconArrowBackUp,
  IconColumns,
  IconDots,
  IconPencil,
  IconTrash,
} from '@tabler/icons-react';

import type { VariableMeta } from '@/api';
import { useDrafts } from '@/hooks';

import type { EditorTarget } from '../editor-drawer';

export type RowMenuProps = {
  /** Variables the menu acts on; one entry per scope it offers. */
  entries: VariableMeta[];
  onEdit: (target: EditorTarget) => void;
  /** Shown as "Compare across scopes" when given. */
  onCompare?: () => void;
};

/** ⋯ menu offering edit and delete (or undo delete) for each given scope. */
export const RowMenu = (props: RowMenuProps) => {
  const { entries, onEdit, onCompare } = props;
  const drafts = useDrafts();
  const isMulti = entries.length > 1;

  return (
    <Menu position="bottom-end" withinPortal>
      <Menu.Target>
        <ActionIcon variant="subtle" color="gray" aria-label="Variable actions">
          <IconDots size={18} />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        {onCompare && (
          <>
            <Menu.Item
              leftSection={<IconColumns size={16} />}
              onClick={onCompare}
            >
              Compare across scopes
            </Menu.Item>
            <Menu.Divider />
          </>
        )}
        {entries.map((meta) => {
          const suffix = isMulti ? ` in ${meta.scope}` : '';
          const isDeleted =
            drafts.draftFor(meta.key, meta.scope)?.type === 'delete';
          return [
            <Menu.Item
              key={`edit-${meta.scope}`}
              leftSection={<IconPencil size={16} />}
              onClick={() => onEdit({ key: meta.key, scope: meta.scope, meta })}
            >
              Edit{suffix}
            </Menu.Item>,
            isDeleted ? (
              <Menu.Item
                key={`undo-${meta.scope}`}
                leftSection={<IconArrowBackUp size={16} />}
                onClick={() => drafts.discard(meta.key, meta.scope)}
              >
                Undo delete{suffix}
              </Menu.Item>
            ) : (
              <Menu.Item
                key={`delete-${meta.scope}`}
                color="red"
                leftSection={<IconTrash size={16} />}
                onClick={() =>
                  drafts.upsert({
                    type: 'delete',
                    key: meta.key,
                    scope: meta.scope,
                    baseVersion: meta.version,
                  })
                }
              >
                Delete{suffix}
              </Menu.Item>
            ),
          ];
        })}
      </Menu.Dropdown>
    </Menu>
  );
};
