import { Alert, Box, Button, Stack, Text, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconLock } from '@tabler/icons-react';
import { authenticate, checkStatus } from '@tauri-apps/plugin-biometric';
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';

import { Logo } from '@/components/logo';
import { isAndroid, lockMode, shouldLock } from '@/utils';

export type AppLockProps = {
  children: ReactNode;
  /** Defaults to running on Android. */
  isEnabled?: boolean;
};

type LockState = 'checking' | 'locked' | 'open' | 'unprotected';

const LockScreen = (props: {
  error: string | null;
  isBusy: boolean;
  onUnlock: () => void;
}) => {
  const { error, isBusy, onUnlock } = props;
  return (
    <Box
      pos="fixed"
      inset={0}
      bg="var(--mantine-color-body)"
      style={{ zIndex: 1000 }}
    >
      <Stack align="center" justify="center" h="100%" gap="md" p="lg">
        <Logo size={56} />
        <Title order={3}>Varden is locked</Title>
        <Text c="dimmed" ta="center">
          Unlock with your fingerprint, face or device PIN.
        </Text>
        {error && (
          <Alert color="red" variant="light" maw={360}>
            {error}
          </Alert>
        )}
        <Button
          leftSection={<IconLock size={16} />}
          loading={isBusy}
          onClick={onUnlock}
        >
          Unlock
        </Button>
      </Stack>
    </Box>
  );
};

/**
 * Locks the app on Android when it opens and when it returns after more than a minute in the
 * background. The app stays mounted underneath (inert), so drafts survive a lock.
 */
export const AppLock = (props: AppLockProps) => {
  const { children, isEnabled = isAndroid(navigator.userAgent) } = props;
  const [state, setState] = useState<LockState>(
    isEnabled ? 'checking' : 'open',
  );
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const hiddenAt = useRef<number | null>(null);
  const isProtected = useRef(false);

  const unlock = useCallback(async () => {
    setIsBusy(true);
    try {
      await authenticate('Unlock Varden', {
        allowDeviceCredential: true,
        title: 'Unlock Varden',
      });
      setError(null);
      setState('open');
    } catch (e) {
      setError(String(e));
    } finally {
      setIsBusy(false);
    }
  }, []);

  const lock = useCallback(() => {
    isProtected.current = true;
    setState('locked');
    void unlock();
  }, [unlock]);

  useEffect(() => {
    if (!isEnabled) return;
    checkStatus()
      .then((status) => {
        if (lockMode(status) === 'lock') return lock();
        setState('unprotected');
        notifications.show({
          color: 'yellow',
          title: 'No screen lock',
          message:
            'Set a screen lock on this device so Varden can lock itself.',
        });
      })
      .catch(lock);
  }, [isEnabled, lock]);

  useEffect(() => {
    if (!isEnabled) return;
    const onVisibilityChange = () => {
      if (document.hidden) {
        hiddenAt.current = Date.now();
        return;
      }
      if (isProtected.current && shouldLock(hiddenAt.current, Date.now()))
        lock();
      hiddenAt.current = null;
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () =>
      document.removeEventListener('visibilitychange', onVisibilityChange);
  }, [isEnabled, lock]);

  const isLocked = state === 'checking' || state === 'locked';
  return (
    <>
      <div inert={isLocked}>{children}</div>
      {isLocked && (
        <LockScreen error={error} isBusy={isBusy} onUnlock={unlock} />
      )}
    </>
  );
};
