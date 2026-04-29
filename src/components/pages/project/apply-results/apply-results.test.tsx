import { render, screen } from '@testing-library/react';

import type { Change, ChangeResult } from '@/api';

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
    render(<ApplyResults changes={changes} results={results} />);
    expect(screen.getByText('A @ *').closest('li')).toHaveTextContent(
      'Applied',
    );
    expect(screen.getByText('B @ *').closest('li')).toHaveTextContent(
      'Changed on the server since you loaded it. Reload and redo.',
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
      />,
    );
    expect(screen.getByText('A @ *').closest('li')).toHaveTextContent(
      'Too short.',
    );
  });
});
