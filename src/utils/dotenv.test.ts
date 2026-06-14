import { parseDotenv, serializeDotenv } from './dotenv.util';

const sample = [
  '# Database',
  'DATABASE_URL=postgres://db.example.test/app',
  'export DATABASE_SSL=true',
  '',
  'GREETING="hello world"',
  "RAW='a $b c'",
  'MULTI="line1\\nline2"',
].join('\n');

describe('parseDotenv', () => {
  it('reads entries in order with their values', () => {
    const parsed = parseDotenv(sample);
    expect(parsed?.entries.map((e) => [e.key, e.value])).toEqual([
      ['DATABASE_URL', 'postgres://db.example.test/app'],
      ['DATABASE_SSL', 'true'],
      ['GREETING', 'hello world'],
      ['RAW', 'a $b c'],
      ['MULTI', 'line1\nline2'],
    ]);
  });

  it('rejects text that is not a dotenv file', () => {
    expect(parseDotenv('apiVersion: v1\nkind: Config')).toBeNull();
    expect(parseDotenv('-----BEGIN CERTIFICATE-----\nMIIB')).toBeNull();
  });

  it('treats empty text as an empty dotenv file', () => {
    expect(parseDotenv('')?.entries).toEqual([]);
  });

  it('reports duplicate keys', () => {
    expect(parseDotenv('A=1\nA=2')?.duplicates).toEqual(['A']);
  });
});

describe('serializeDotenv', () => {
  it('round-trips untouched text byte for byte', () => {
    const parsed = parseDotenv(sample)!;
    expect(serializeDotenv(parsed.lines, parsed.entries)).toBe(sample);
    expect(
      serializeDotenv(
        parseDotenv('A=1\n')!.lines,
        parseDotenv('A=1\n')!.entries,
      ),
    ).toBe('A=1\n');
  });

  it('rewrites only edited entries, quoting when needed', () => {
    const parsed = parseDotenv(sample)!;
    const entries = parsed.entries.map((e) =>
      e.key === 'DATABASE_SSL'
        ? { ...e, value: 'false' }
        : e.key === 'GREETING'
          ? { ...e, value: 'hi "you"' }
          : e,
    );
    const out = serializeDotenv(parsed.lines, entries).split('\n');
    expect(out[2]).toBe('DATABASE_SSL=false');
    expect(out[4]).toBe('GREETING="hi \\"you\\""');
    expect(out[0]).toBe('# Database');
    expect(out[5]).toBe("RAW='a $b c'");
  });

  it('drops removed entries and appends new ones', () => {
    const parsed = parseDotenv('A=1\n# keep\nB=2')!;
    const entries = [
      ...parsed.entries.filter((e) => e.key !== 'A'),
      { id: 'new', key: 'C', value: 'x y' },
    ];
    expect(serializeDotenv(parsed.lines, entries)).toBe('# keep\nB=2\nC="x y"');
  });
});
