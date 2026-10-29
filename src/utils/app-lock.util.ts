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
