import { fireEvent, screen } from '@testing-library/react';

import type { SnapshotSummary, VariableMeta } from '@/api';
import { render } from '@/test.utils';

import { HistoryView } from './history-view.component';

const upsert = vi.fn();
let isPhone = false;
const snapshots: SnapshotSummary[] = [
  {
    id: '1764170000000-ab12cd34',
    takenAtMs: Date.now() - 3600e3,
    entries: [
      { key: 'API_URL', scope: 'main', state: 'present' },
      { key: 'TOKEN', scope: 'main', state: 'hidden' },
    ],
  },
];

vi.mock('@/api', () => ({
  useSnapshots: () => ({ data: snapshots, isError: false }),
}));
vi.mock('@/hooks', () => ({
  useIsPhone: () => isPhone,
  useDrafts: () => ({ upsert }),
  useCollectionRoute: () => ({
    connectionId: 'demo',
    collection: { kind: 'project', id: 7 },
  }),
}));
vi.mock('@mantine/notifications', () => ({
  notifications: { show: vi.fn() },
}));

const current: VariableMeta = {
  key: 'API_URL',
  scope: 'main',
  kind: 'Env',
  flags: { protected: false, masked: false, hidden: false, raw: false },
  version: 'a2',
};

describe('HistoryView', () => {
  beforeEach(() => {
    upsert.mockClear();
    isPhone = false;
  });

  it('lists the newest snapshot open with its entries', () => {
    render(<HistoryView variables={[current]} />);
    expect(screen.getByText('1 hour ago')).toBeInTheDocument();
    expect(screen.getByText('2 variables')).toBeInTheDocument();
    expect(screen.getByText('had value')).toBeInTheDocument();
    expect(screen.getByText('hidden')).toBeInTheDocument();
  });

  it('queues a restore draft on the current version', () => {
    render(<HistoryView variables={[current]} />);
    const [restoreApi, restoreToken] = screen.getAllByRole('button', {
      name: 'Restore',
    });
    expect(restoreToken).toBeDisabled();
    fireEvent.click(restoreApi);
    expect(upsert).toHaveBeenCalledExactlyOnceWith({
      type: 'restore',
      snapshotId: '1764170000000-ab12cd34',
      key: 'API_URL',
      scope: 'main',
      baseVersion: 'a2',
    });
  });

  it('restores all restorable entries', () => {
    render(<HistoryView variables={[current]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Restore all' }));
    expect(upsert).toHaveBeenCalledTimes(1);
  });

  it('stacks entries without a table on phones', () => {
    isPhone = true;
    render(<HistoryView variables={[current]} />);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button', { name: 'Restore' })[0]);
    expect(upsert).toHaveBeenCalledTimes(1);
  });
});
