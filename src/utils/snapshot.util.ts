/**
 * When a snapshot was taken, read from its id (`<unix millis>-<random>`).
 *
 * @returns unix millis, or `null` when the id doesn't have that shape
 */
export const snapshotTime = (id: string): number | null => {
  const match = /^(\d+)-[0-9a-f]+$/.exec(id);
  return match ? Number(match[1]) : null;
};

const units: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 86400e3],
  ['month', 30 * 86400e3],
  ['week', 7 * 86400e3],
  ['day', 86400e3],
  ['hour', 3600e3],
  ['minute', 60e3],
  ['second', 1e3],
];

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

/**
 * Formats a past or future time relative to `now` in its largest whole unit, e.g. "5 minutes ago".
 */
export const formatRelative = (ms: number, now = Date.now()) => {
  const delta = ms - now;
  const [unit, size] =
    units.find(([, size]) => Math.abs(delta) >= size) ??
    units[units.length - 1];
  return relative.format(Math.round(delta / size), unit);
};
