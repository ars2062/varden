export type DotenvEntry = { id: string; key: string; value: string };

export type DotenvLine =
  | { kind: 'entry'; id: string; key: string; value: string; raw: string }
  | { kind: 'other'; raw: string };

export type ParsedDotenv = {
  lines: DotenvLine[];
  entries: DotenvEntry[];
  duplicates: string[];
};

const ASSIGNMENT = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_.-]*)\s*=\s*(.*)$/;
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
    const value = match && parseValue(match[2]);
    if (!match || value === null) return null;
    const entry = { id: `l${index}`, key: match[1], value };
    if (seen.has(entry.key)) duplicates.add(entry.key);
    seen.add(entry.key);
    lines.push({ kind: 'entry', raw, ...entry });
    entries.push(entry);
  }
  return { lines, entries, duplicates: [...duplicates] };
};

const formatEntry = (entry: DotenvEntry) =>
  BARE_SAFE.test(entry.value)
    ? `${entry.key}=${entry.value}`
    : `${entry.key}="${entry.value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n')}"`;

/**
 * Writes entries back over the original lines: untouched entries, comments and blanks keep
 * their exact text, edited entries are reformatted, removed ones dropped, new ones appended.
 */
export const serializeDotenv = (
  lines: DotenvLine[],
  entries: DotenvEntry[],
) => {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const out: string[] = [];
  for (const line of lines) {
    if (line.kind === 'other') {
      out.push(line.raw);
      continue;
    }
    const entry = byId.get(line.id);
    if (!entry) continue;
    out.push(
      entry.key === line.key && entry.value === line.value
        ? line.raw
        : formatEntry(entry),
    );
  }
  const known = new Set(
    lines.flatMap((l) => (l.kind === 'entry' ? [l.id] : [])),
  );
  const added = entries.filter((e) => !known.has(e.id)).map(formatEntry);
  const hasTrailingNewline = out.length > 1 && out[out.length - 1] === '';
  if (hasTrailingNewline) out.splice(out.length - 1, 0, ...added);
  else out.push(...added);
  return out.join('\n');
};
