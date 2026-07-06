import { parseDotenv } from './dotenv.util';

export type DotenvCell =
  { state: 'present'; value: string } | { state: 'missing' };

export type DotenvRow = {
  key: string;
  cells: Record<string, DotenvCell>;
  /** Present with the same value in every readable scope. */
  isUniform: boolean;
};

export type DotenvComparison = {
  entries: DotenvRow[];
  /** Scopes whose value GitLab doesn't return. */
  hidden: string[];
  /** Scopes whose value isn't `.env` text. */
  unparsed: string[];
};

/**
 * Compares one file variable's `.env` entries across scopes. Later duplicates win, as in a shell.
 *
 * @param values the variable's value per scope, `null` when hidden
 */
export const compareDotenvScopes = (
  values: Record<string, string | null>,
): DotenvComparison => {
  const hidden: string[] = [];
  const unparsed: string[] = [];
  const parsed: Record<string, Map<string, string>> = {};
  for (const [scope, value] of Object.entries(values)) {
    if (value === null) {
      hidden.push(scope);
      continue;
    }
    const result = parseDotenv(value);
    if (!result) unparsed.push(scope);
    else parsed[scope] = new Map(result.entries.map((e) => [e.key, e.value]));
  }
  const readable = Object.keys(parsed);
  const keys = [
    ...new Set(readable.flatMap((scope) => [...parsed[scope].keys()])),
  ].sort();
  const entries = keys.map((key) => {
    const cells: Record<string, DotenvCell> = {};
    for (const scope of readable) {
      const value = parsed[scope].get(key);
      cells[scope] =
        value === undefined
          ? { state: 'missing' }
          : { state: 'present', value };
    }
    const values = Object.values(cells);
    const isUniform = values.every(
      (cell) =>
        cell.state === 'present' &&
        cell.value === (values[0] as { value: string }).value,
    );
    return { key, cells, isUniform };
  });
  return { entries, hidden, unparsed };
};
