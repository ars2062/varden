import type { Status } from '@tauri-apps/plugin-biometric';

/** How long Varden may sit in the background before it locks again. */
export const LOCK_AFTER_MS = 60_000;

/**
 * Whether returning to the app should lock it.
 *
 * @param hiddenAtMs when the app went to the background, `null` if it hasn't
 */
export const shouldLock = (hiddenAtMs: number | null, nowMs: number) =>
  hiddenAtMs !== null && nowMs - hiddenAtMs > LOCK_AFTER_MS;

/**
 * `lock` when the device can verify its owner (biometrics, or the PIN/pattern as fallback);
 * `unprotected` when it has no screen lock at all.
 */
export const lockMode = (
  status: Pick<Status, 'isAvailable' | 'errorCode'>,
): 'lock' | 'unprotected' =>
  !status.isAvailable && status.errorCode === 'passcodeNotSet'
    ? 'unprotected'
    : 'lock';

export const isAndroid = (userAgent: string) => /\bAndroid\b/.test(userAgent);

export type BiometricError = { code: string | undefined; message: string };

/**
 * Reads a biometric plugin rejection: the mobile form `"[code] - message"`, an object with
 * `code`/`message`, or anything else as plain text.
 */
export const readBiometricError = (error: unknown): BiometricError => {
  if (typeof error === 'string') {
    const match = /^\[(\w+)\]\s*-?\s*(.*)$/s.exec(error);
    return match
      ? { code: match[1], message: match[2] }
      : { code: undefined, message: error };
  }
  if (typeof error === 'object' && error !== null) {
    const { code, message } = error as { code?: unknown; message?: unknown };
    if (typeof message === 'string')
      return { code: typeof code === 'string' ? code : undefined, message };
  }
  return { code: undefined, message: String(error) };
};

const unlockErrors: Record<string, string> = {
  userCancel: 'Unlock was canceled.',
  systemCancel: 'Unlock was interrupted. Try again.',
  appCancel: 'Unlock was interrupted. Try again.',
  biometryLockout:
    'Too many attempts. Unlock with your device PIN, or try again later.',
};

/** A short sentence for the lock screen; falls back to the plugin's own message. */
export const unlockErrorText = (error: BiometricError) =>
  (error.code && unlockErrors[error.code]) || error.message;
