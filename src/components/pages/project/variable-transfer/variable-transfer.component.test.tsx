import { fireEvent, screen, waitFor } from '@testing-library/react';

import type { VariableMeta } from '@/api';
import { render } from '@/test.utils';

import { VariableTransfer } from './variable-transfer.component';

const mocks = vi.hoisted(() => ({
  copy: vi.fn().mockResolvedValue({}),
  value: vi.fn().mockResolvedValue(undefined),
  clipboard: vi.fn(),
  upsert: vi.fn(),
  export: vi.fn().mockResolvedValue(true),
  import: vi.fn(),
}));
vi.mock('@/api', () => ({
  copyVariables: mocks.copy,
  copyVariableValue: mocks.value,
  variableClipboard: mocks.clipboard,
  exportVariables: mocks.export,
  importVariables: mocks.import,
  toCommandError: () => ({ message: 'Transfer failed' }),
}));
vi.mock('@/hooks', () => ({
  useCollectionRoute: () => ({
    connectionId: 'demo',
    collection: { kind: 'project', id: 7 },
  }),
  useDrafts: () => ({ changes: [], upsert: mocks.upsert }),
  changeTarget: vi.fn(),
}));
vi.mock('@mantine/notifications', () => ({ notifications: { show: vi.fn() } }));

const variable: VariableMeta = {
  key: 'DEMO_API',
  scope: '*',
  kind: 'Env',
  version: 'v1',
  flags: { raw: true, masked: false, hidden: false, protected: false },
};
const copied = { id: 'demo-batch', variables: [variable] };

const key = (
  key: string,
  extras: { shiftKey?: boolean; altKey?: boolean } = {},
) =>
  fireEvent.keyDown(document.body, {
    key,
    code: `Key${key.toUpperCase()}`,
    ctrlKey: true,
    ...extras,
  });

describe('VariableTransfer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.clipboard.mockResolvedValue(copied);
  });

  it('copies full variables and values with distinct shortcuts and warns before value disclosure', async () => {
    render(<VariableTransfer variables={[variable]} />);
    expect(screen.getByRole('button', { name: 'Copy value' })).toBeDisabled();
    fireEvent.click(
      screen.getByRole('button', { name: 'Select all readable' }),
    );
    key('C', { shiftKey: true });
    await waitFor(() => expect(mocks.copy).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Copy value' })).toBeEnabled(),
    );
    expect(mocks.value).not.toHaveBeenCalled();
    key('C', { altKey: true });
    expect(
      await screen.findByText(/plaintext value will be available/),
    ).toBeInTheDocument();
    expect(mocks.value).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole('button', { name: 'Copy plaintext value' }),
    );
    await waitFor(() => expect(mocks.value).toHaveBeenCalledTimes(1));
  });

  it('previews paste and requires staging before creating drafts', async () => {
    render(<VariableTransfer variables={[]} />);
    key('V', { shiftKey: true });
    expect(
      await screen.findByText('Review variable transfer'),
    ).toBeInTheDocument();
    expect(mocks.upsert).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole('button', { name: 'Stage 1 variable(s)' }),
    );
    expect(mocks.upsert).toHaveBeenCalledWith({
      type: 'transfer',
      transferId: 'demo-batch',
      meta: variable,
      baseVersion: null,
    });
  });

  it('does not intercept shortcuts while typing or inside a dialog', async () => {
    render(<VariableTransfer variables={[variable]} />);
    fireEvent.click(
      screen.getByRole('button', { name: 'Select all readable' }),
    );
    fireEvent.keyDown(
      screen.getByPlaceholderText('Select one or more variables'),
      { key: 'C', code: 'KeyC', ctrlKey: true, shiftKey: true },
    );
    expect(mocks.copy).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    await screen.findByRole('dialog');
    key('C', { shiftKey: true });
    expect(mocks.copy).not.toHaveBeenCalled();
  });

  it('never offers hidden variables for copying', () => {
    render(
      <VariableTransfer
        variables={[
          { ...variable, flags: { ...variable.flags, hidden: true } },
        ]}
      />,
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Select all readable' }),
    );
    expect(
      screen.getByRole('button', { name: 'Copy variables' }),
    ).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Copy value' })).toBeDisabled();
  });
});

it('previews an encrypted import without exposing values or writing drafts', async () => {
  mocks.import.mockResolvedValue(copied);
  render(<VariableTransfer variables={[]} />);
  fireEvent.click(screen.getByRole('button', { name: 'Import' }));
  fireEvent.change(await screen.findByLabelText('Archive password'), {
    target: { value: 'demo-password-123' },
  });
  fireEvent.click(
    screen.getByRole('button', { name: 'Choose archive and preview' }),
  );
  expect(
    await screen.findByText('Review variable transfer'),
  ).toBeInTheDocument();
  expect(mocks.import).toHaveBeenCalledWith('demo-password-123');
  expect(
    screen.getByRole('button', { name: 'Stage 1 variable(s)' }),
  ).toBeEnabled();
});

it('requires matching export passwords before opening the native save dialog', async () => {
  render(<VariableTransfer variables={[variable]} />);
  fireEvent.click(screen.getByRole('button', { name: 'Select all readable' }));
  fireEvent.click(screen.getByRole('button', { name: 'Export' }));
  fireEvent.change(await screen.findByLabelText('Archive password'), {
    target: { value: 'demo-password-123' },
  });
  const save = screen.getByRole('button', { name: 'Save encrypted archive' });
  expect(save).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Confirm password'), {
    target: { value: 'demo-password-123' },
  });
  fireEvent.click(save);
  await waitFor(() =>
    expect(mocks.export).toHaveBeenCalledWith(
      expect.anything(),
      [variable],
      'demo-password-123',
    ),
  );
});
