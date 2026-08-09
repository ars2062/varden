export type DotenvEntry = { id: string; key: string; value: string };

export type DotenvLine =
  | {
      kind: 'entry';
      id: string;
      key: string;
      value: string;
      raw: string;
      prefix: string;
    }
  | { kind: 'other'; raw: string };

export type ParsedDotenv = {
  lines: DotenvLine[];
  entries: DotenvEntry[];
  duplicates: string[];
};

const ASSIGNMENT = /^\s*(export\s+)?([A-Za-z_][A-Za-z0-9_.-]*)\s*=\s*(.*)$/;
const DOUBLE_QUOTED = /^"((?:[^"\\]|\\.)*)"\s*(?:#.*)?$/;
const SINGLE_QUOTED = /^'([^']*)'\s*(?:#.*)?$/;
const BARE_SAFE = /^[A-Za-z0-9_./:@%+,-]*$/;

const unescape = (text: string) =>
  text.replace(/\\(.)/g, (_, char: string) => (char === 'n' ? '\n' : char));

/** Parses one value; `null` when quoting is malformed. */
const parseValue = (text: string): string | null => {
  if (text.startsWith('"')) {
    const match = DOUBLE_QUOTED.exec(text);
    return match ? unescape(match[1]) : null;
  }
  if (text.startsWith("'")) {
    const match = SINGLE_QUOTED.exec(text);
    return match ? match[1] : null;
  }
  return text.replace(/\s+#.*$/, '').trim();
};

/**
 * Parses `.env` text, keeping every line so it can be written back unchanged.
 *
 * @returns `null` when any non-blank, non-comment line isn't a `KEY=value` assignment
 */
export const parseDotenv = (text: string): ParsedDotenv | null => {
  const lines: DotenvLine[] = [];
  const entries: DotenvEntry[] = [];
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const [index, raw] of text.split('\n').entries()) {
    const trimmed = raw.trim();
    if (trimmed === '' || trimmed.startsWith('#')) {
      lines.push({ kind: 'other', raw });
      continue;
    }
    const match = ASSIGNMENT.exec(raw);
    const value = match && parseValue(match[3]);
    if (!match || value === null) return null;
    const entry = { id: `l${index}`, key: match[2], value };
    if (seen.has(entry.key)) duplicates.add(entry.key);
    seen.add(entry.key);
    lines.push({
      kind: 'entry',
      raw,
      prefix: match[1] ? 'export ' : '',
      ...entry,
    });
    entries.push(entry);
  }
  return { lines, entries, duplicates: [...duplicates] };
};

/**
 * Formats an edited entry: bare when safe, single-quoted (literal, no `$` expansion) when
 * possible, double-quoted with escapes otherwise.
 */
const formatEntry = (entry: DotenvEntry, prefix = '') => {
  const { key, value } = entry;
  if (BARE_SAFE.test(value)) return `${prefix}${key}=${value}`;
  if (!/['\n\r]/.test(value)) return `${prefix}${key}='${value}'`;
  const escaped = value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n');
  return `${prefix}${key}="${escaped}"`;
};

/**
 * Writes entries back over the original lines: untouched entries, comments and blanks keep
 * their exact text, edited entries are reformatted, removed ones dropped, new ones appended.
 */
export const serializeDotenv = (
  lines: DotenvLine[],
  entries: DotenvEntry[],
) => {
  const byId = new Map(
    entries.filter((e) => e.key.trim() !== '').map((e) => [e.id, e]),
  );
  const out: string[] = [];
  for (const line of lines) {
    if (line.kind === 'other') {
      out.push(line.raw);
      continue;
    }
    const entry = byId.get(line.id);
    if (!entry) continue;
    const isUntouched = entry.key === line.key && entry.value === line.value;
    out.push(isUntouched ? line.raw : formatEntry(entry, line.prefix));
  }
  const known = new Set(
    lines.flatMap((l) => (l.kind === 'entry' ? [l.id] : [])),
  );
  const added = [...byId.values()]
    .filter((e) => !known.has(e.id))
    .map((e) => formatEntry(e));
  const hasTrailingNewline =
    lines.length > 1 && lines[lines.length - 1].raw === '';
  if (hasTrailingNewline) out.splice(out.length - 1, 0, ...added);
  else {
    if (out.length === 1 && out[0] === '') out.pop();
    out.push(...added);
  }
  return out.join('\n');
};
