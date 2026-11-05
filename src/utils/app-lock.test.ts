import { describe, expect, it } from 'vitest';

import {
  isAndroid,
  LOCK_AFTER_MS,
  lockMode,
  readBiometricError,
  shouldLock,
  unlockErrorText,
} from './app-lock.util';

describe('shouldLock', () => {
  const now = 1_000_000;

  it('locks after more than a minute in the background', () => {
    expect(shouldLock(now - LOCK_AFTER_MS - 1, now)).toBe(true);
  });

  it('stays unlocked after a short switch away', () => {
    expect(shouldLock(now - 5_000, now)).toBe(false);
    expect(shouldLock(now - LOCK_AFTER_MS, now)).toBe(false);
  });

  it('stays unlocked when the app was never hidden', () => {
    expect(shouldLock(null, now)).toBe(false);
  });
});

describe('lockMode', () => {
  it('locks when biometrics are available', () => {
    expect(lockMode({ isAvailable: true })).toBe('lock');
  });

  it('locks with the device PIN when no biometrics are enrolled', () => {
    expect(
      lockMode({ isAvailable: false, errorCode: 'biometryNotEnrolled' }),
    ).toBe('lock');
    expect(
      lockMode({ isAvailable: false, errorCode: 'biometryNotAvailable' }),
    ).toBe('lock');
  });

  it('cannot lock a device without a screen lock', () => {
    expect(lockMode({ isAvailable: false, errorCode: 'passcodeNotSet' })).toBe(
      'unprotected',
    );
  });
});

describe('isAndroid', () => {
  it('reads the WebView user agent', () => {
    expect(
      isAndroid(
        'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36',
      ),
    ).toBe(true);
    expect(
      isAndroid(
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)',
      ),
    ).toBe(false);
  });
});

describe('readBiometricError', () => {
  it('reads the mobile plugin string form', () => {
    expect(readBiometricError('[passcodeNotSet] - Device has no lock')).toEqual(
      { code: 'passcodeNotSet', message: 'Device has no lock' },
    );
  });

  it('reads an error object', () => {
    expect(
      readBiometricError({ code: 'userCancel', message: 'Canceled' }),
    ).toEqual({ code: 'userCancel', message: 'Canceled' });
  });

  it('keeps unknown errors readable', () => {
    expect(readBiometricError(new Error('boom'))).toEqual({
      code: undefined,
      message: 'boom',
    });
  });
});

describe('unlockErrorText', () => {
  it('explains the common failures in plain words', () => {
    expect(unlockErrorText({ code: 'userCancel', message: 'x' })).toBe(
      'Unlock was canceled.',
    );
    expect(unlockErrorText({ code: 'biometryLockout', message: 'x' })).toBe(
      'Too many attempts. Unlock with your device PIN, or try again later.',
    );
    expect(unlockErrorText({ code: undefined, message: 'boom' })).toBe('boom');
  });
});
