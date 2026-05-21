import { fireEvent, screen } from '@testing-library/react';

import type { Change, ChangeResult } from '@/api';
import { render } from '@/test.utils';

import { ApplyResults } from './apply-results.component';

const del = (key: string): Change => ({
  type: 'delete',
  key,
  scope: '*',
  baseVersion: 'v0',
});

describe('ApplyResults', () => {
  it('reports each change outcome', () => {
    const changes = [del('A'), del('B'), del('C')];
    const results: ChangeResult[] = [
      { type: 'applied' },
      { type: 'conflict', currentVersion: 'h1' },
      { type: 'failed', error: { code: 'Network', message: 'timed out' } },
    ];
    render(
      <ApplyResults changes={changes} results={results} onRebase={vi.fn()} />,
    );
    expect(screen.getByText('A @ *').closest('li')).toHaveTextContent(
      'Applied',
    );
    expect(screen.getByText('B @ *').closest('li')).toHaveTextContent(
      'Changed on the server since you loaded it.',
    );
    expect(screen.getByText('C @ *').closest('li')).toHaveTextContent(
      'timed out',
    );
  });

  it('lists validation errors', () => {
    render(
      <ApplyResults
        changes={[del('A')]}
        results={[
          {
            type: 'invalid',
            issues: [{ level: 'Error', field: 'value', message: 'Too short.' }],
          },
        ]}
        onRebase={vi.fn()}
      />,
    );
    expect(screen.getByText('A @ *').closest('li')).toHaveTextContent(
      'Too short.',
    );
  });
});

describe('ApplyResults conflicts', () => {
  it('offers to apply a conflicted draft anyway', () => {
    const onRebase = vi.fn();
    render(
      <ApplyResults
        changes={[del('B')]}
        results={[{ type: 'conflict', currentVersion: 'h1' }]}
        onRebase={onRebase}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Apply anyway' }));
    expect(onRebase).toHaveBeenCalledWith('B', '*', 'h1');
  });
});
