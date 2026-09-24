import { describe, expect, it } from 'vitest';

import { formatRelative, snapshotTime } from './snapshot.util';

describe('snapshotTime', () => {
  it('reads the millis prefix of a snapshot id', () => {
    expect(snapshotTime('1764170000000-ab12cd34')).toBe(1764170000000);
  });

  it('is null for a malformed id', () => {
    expect(snapshotTime('nope')).toBeNull();
  });
});

describe('formatRelative', () => {
  const now = 1764170000000;

  it('uses the largest whole unit', () => {
    expect(formatRelative(now - 30e3, now)).toBe('30 seconds ago');
    expect(formatRelative(now - 5 * 60e3, now)).toBe('5 minutes ago');
    expect(formatRelative(now - 3600e3, now)).toBe('1 hour ago');
    expect(formatRelative(now - 86400e3, now)).toBe('yesterday');
    expect(formatRelative(now - 3 * 86400e3, now)).toBe('3 days ago');
  });
});
