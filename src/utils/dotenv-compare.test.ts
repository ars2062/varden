import { compareDotenvScopes } from './dotenv-compare.util';

describe('compareDotenvScopes', () => {
  const rows = compareDotenvScopes({
    '*': 'A=1\nB=2\nC=3',
    main: 'A=1\nB=20',
    develop: null,
    review: 'not a dotenv file: {',
  });

  it('lists every entry key across scopes, sorted', () => {
    expect(rows.entries.map((r) => r.key)).toEqual(['A', 'B', 'C']);
  });

  it('marks values same, different and missing', () => {
    const [a, b, c] = rows.entries;
    expect(a.isUniform).toBe(true);
    expect(b.isUniform).toBe(false);
    expect(b.cells.main).toEqual({ state: 'present', value: '20', group: 1 });
    expect(b.cells['*']).toEqual({ state: 'present', value: '2', group: 0 });
    expect(c.cells.main).toEqual({ state: 'missing' });
    expect(c.isUniform).toBe(false);
  });

  it('groups scopes that share a value', () => {
    const shared = compareDotenvScopes({
      '*': 'A=1',
      develop: 'A=1',
      main: 'A=2',
    });
    const cells = shared.entries[0].cells;
    expect(
      [cells['*'], cells.develop, cells.main].map(
        (c) => c.state === 'present' && c.group,
      ),
    ).toEqual([0, 0, 1]);
  });

  it('reports scopes it could not read', () => {
    expect(rows.hidden).toEqual(['develop']);
    expect(rows.unparsed).toEqual(['review']);
    expect(rows.entries[0].cells.review).toBeUndefined();
  });
});
