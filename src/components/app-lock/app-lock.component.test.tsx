import { fireEvent, screen, waitFor } from '@testing-library/react';

import { render } from '@/test.utils';

import { AppLock } from './app-lock.component';

const checkStatus = vi.fn();
const authenticate = vi.fn();

vi.mock('@tauri-apps/plugin-biometric', () => ({
  checkStatus: () => checkStatus(),
  authenticate: (...args: unknown[]) => authenticate(...args),
}));
vi.mock('@mantine/notifications', () => ({
  notifications: { show: vi.fn() },
}));

const app = (
  <AppLock isEnabled>
    <p>variables</p>
  </AppLock>
);

describe('AppLock', () => {
  beforeEach(() => {
    checkStatus.mockReset();
    authenticate.mockReset();
  });

  it('asks to unlock on open and keeps the app mounted underneath', async () => {
    checkStatus.mockResolvedValue({ isAvailable: true });
    let unlock = () => {};
    authenticate.mockReturnValue(new Promise<void>((r) => (unlock = r)));
    render(app);
    expect(await screen.findByText('Varden is locked')).toBeInTheDocument();
    expect(screen.getByText('variables').closest('[inert]')).not.toBeNull();
    await waitFor(() =>
      expect(authenticate).toHaveBeenCalledWith(
        'Unlock Varden',
        expect.objectContaining({ allowDeviceCredential: true }),
      ),
    );
    unlock();
    await waitFor(() =>
      expect(screen.queryByText('Varden is locked')).not.toBeInTheDocument(),
    );
    expect(screen.getByText('variables').closest('[inert]')).toBeNull();
  });

  it('retries after a failed unlock', async () => {
    checkStatus.mockResolvedValue({ isAvailable: true });
    authenticate
      .mockRejectedValueOnce('User canceled')
      .mockResolvedValue(undefined);
    render(app);
    expect(await screen.findByText('User canceled')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }));
    await waitFor(() =>
      expect(screen.queryByText('Varden is locked')).not.toBeInTheDocument(),
    );
  });

  it('stays open on a device without a screen lock', async () => {
    checkStatus.mockResolvedValue({
      isAvailable: false,
      errorCode: 'passcodeNotSet',
    });
    render(app);
    await waitFor(() => expect(checkStatus).toHaveBeenCalled());
    expect(screen.queryByText('Varden is locked')).not.toBeInTheDocument();
    expect(authenticate).not.toHaveBeenCalled();
  });

  it('does nothing off Android', () => {
    render(
      <AppLock isEnabled={false}>
        <p>variables</p>
      </AppLock>,
    );
    expect(checkStatus).not.toHaveBeenCalled();
    expect(screen.getByText('variables')).toBeInTheDocument();
  });
});
