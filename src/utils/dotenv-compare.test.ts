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
    expect(b.cells.main).toEqual({ state: 'present', value: '20' });
    expect(c.cells.main).toEqual({ state: 'missing' });
    expect(c.isUniform).toBe(false);
  });

  it('reports scopes it could not read', () => {
    expect(rows.hidden).toEqual(['develop']);
    expect(rows.unparsed).toEqual(['review']);
    expect(rows.entries[0].cells.review).toBeUndefined();
  });
});
