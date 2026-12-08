import type { Change } from '@/api';

export const draftLabels: Record<Change['type'], string> = {
  create: 'new',
  update: 'edited',
  delete: 'deleting',
  copy: 'copying',
  restore: 'restoring',
  transfer: 'pasting',
};

export const draftColors: Record<Change['type'], string> = {
  create: 'teal',
  update: 'yellow',
  delete: 'red',
  copy: 'cyan',
  restore: 'violet',
  transfer: 'cyan',
};
