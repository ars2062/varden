import { fireEvent, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';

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
      .mockRejectedValueOnce('[authenticationFailed] - Not recognized')
      .mockResolvedValue(undefined);
    render(app);
    expect(await screen.findByText('Not recognized')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }));
    await waitFor(() =>
      expect(screen.queryByText('Varden is locked')).not.toBeInTheDocument(),
    );
  });

  it('opens on a device without a screen lock', async () => {
    checkStatus.mockResolvedValue({
      isAvailable: false,
      errorCode: 'biometryNotEnrolled',
    });
    authenticate.mockRejectedValue('[passcodeNotSet] - Device is not secure');
    render(app);
    await waitFor(() =>
      expect(screen.queryByText('Varden is locked')).not.toBeInTheDocument(),
    );
    expect(screen.getByText('variables').closest('[inert]')).toBeNull();
  });

  it('shows one prompt at a time, even under StrictMode', async () => {
    checkStatus.mockResolvedValue({ isAvailable: true });
    authenticate.mockReturnValue(new Promise(() => {}));
    render(<StrictMode>{app}</StrictMode>);
    await screen.findByText('Varden is locked');
    await waitFor(() => expect(authenticate).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(authenticate).toHaveBeenCalledTimes(1);
  });

  it('explains a canceled unlock', async () => {
    checkStatus.mockResolvedValue({ isAvailable: true });
    authenticate.mockRejectedValue('[userCancel] - User canceled');
    render(app);
    expect(await screen.findByText('Unlock was canceled.')).toBeInTheDocument();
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

  it('does not stack a second prompt when a long PIN entry hides the app', async () => {
    checkStatus.mockResolvedValue({ isAvailable: true });
    authenticate.mockReturnValue(new Promise(() => {}));
    render(app);
    await waitFor(() => expect(authenticate).toHaveBeenCalledTimes(1));
    const now = vi.spyOn(Date, 'now');
    const setHidden = (isHidden: boolean, at: number) => {
      now.mockReturnValue(at);
      Object.defineProperty(document, 'hidden', {
        configurable: true,
        value: isHidden,
      });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    setHidden(true, 0);
    setHidden(false, 120_000);
    expect(authenticate).toHaveBeenCalledTimes(1);
    now.mockRestore();
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      value: false,
    });
  });
});
