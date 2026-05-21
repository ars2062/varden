import { screen } from '@testing-library/react';

import { render } from '@/test.utils';

import { ErrorMessage } from './error-message.component';

describe('ErrorMessage', () => {
  it('explains an unauthorized token', () => {
    render(<ErrorMessage error={{ code: 'Unauthorized', message: '401' }} />);
    expect(
      screen.getByText(
        "Token rejected. Check it hasn't expired and has the api scope.",
      ),
    ).toBeInTheDocument();
  });

  it('shows the detail for a network error', () => {
    render(
      <ErrorMessage
        error={{ code: 'Network', message: 'connection refused' }}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('connection refused');
  });

  it('handles a plain string rejection', () => {
    render(<ErrorMessage error="command not found" />);
    expect(screen.getByRole('alert')).toHaveTextContent('command not found');
  });
});
