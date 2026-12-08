import type { TransferSummary, VariableMeta } from '@/api';

import { transferChanges, variableId } from './variable-transfer.util';

const meta = (key: string, scope = '*'): VariableMeta => ({
  key,
  scope,
  kind: 'File',
  flags: { protected: true, masked: false, hidden: false, raw: true },
  version: 'source',
});
const transfer: TransferSummary = {
  id: 'demo-batch',
  variables: [meta('DEMO_A'), meta('DEMO_B'), meta('DEMO_A', 'staging')],
};

describe('transferChanges', () => {
  it('preserves scopes and metadata without carrying values', () => {
    const changes = transferChanges(transfer, [], new Set(), false);
    expect(changes).toHaveLength(3);
    expect(changes[0]).toEqual({
      type: 'transfer',
      transferId: 'demo-batch',
      meta: meta('DEMO_A'),
      baseVersion: null,
    });
    expect(changes[2]).toMatchObject({
      meta: { key: 'DEMO_A', scope: 'staging' },
    });
    expect(JSON.stringify(changes)).not.toContain('"value"');
  });

  it('skips existing targets unless overwrites are explicitly allowed', () => {
    const destination = [{ ...meta('DEMO_A'), version: 'destination' }];
    expect(
      transferChanges(transfer, destination, new Set(), false),
    ).toHaveLength(2);
    expect(
      transferChanges(transfer, destination, new Set(), true)[0],
    ).toMatchObject({ baseVersion: 'destination' });
  });

  it('never replaces pending drafts, even with overwrite enabled', () => {
    expect(
      transferChanges(
        transfer,
        [],
        new Set([variableId(meta('DEMO_A'))]),
        true,
      ),
    ).toHaveLength(2);
  });

  it('keeps ambiguous key and scope combinations distinct', () => {
    expect(variableId(meta('A@B', 'C'))).not.toBe(variableId(meta('A', 'B@C')));
  });
});
