import { AppShell } from '@mantine/core';
import { fireEvent, screen } from '@testing-library/react';
import type { ReactElement } from 'react';

import { render as renderPlain } from '@/test.utils';

import { ViewTabs } from './view-tabs.component';

const render = (ui: ReactElement) => renderPlain(<AppShell>{ui}</AppShell>);

describe('ViewTabs', () => {
  it('is a labelled navigation landmark', () => {
    render(<ViewTabs view="matrix" reviewCount={0} onChange={vi.fn()} />);
    expect(
      screen.getByRole('navigation', { name: 'Project views' }),
    ).toBeInTheDocument();
  });

  it('shows the main views and the review count', () => {
    render(<ViewTabs view="matrix" reviewCount={3} onChange={vi.fn()} />);
    for (const name of ['Matrix', 'List', 'Review', 'History', 'More'])
      expect(
        screen.getByRole('button', { name: new RegExp(name) }),
      ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Review/ })).toHaveAccessibleName(
      /3 pending/,
    );
  });

  it('marks the current view', () => {
    render(<ViewTabs view="history" reviewCount={0} onChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: /History/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('switches views', () => {
    const onChange = vi.fn();
    render(<ViewTabs view="matrix" reviewCount={0} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: /List/ }));
    expect(onChange).toHaveBeenCalledWith('list');
  });

  it('reaches By scope and Compare through More', async () => {
    const onChange = vi.fn();
    render(<ViewTabs view="matrix" reviewCount={0} onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: /More/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Compare/ }));
    expect(onChange).toHaveBeenCalledWith('compare');
  });

  it('marks More when a view inside it is open', () => {
    render(<ViewTabs view="scope" reviewCount={0} onChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: /More/ })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});
