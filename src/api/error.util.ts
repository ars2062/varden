import type { Error as CommandError } from './generated/bindings';

export type { CommandError };

const codes: CommandError['code'][] = [
  'Unauthorized',
  'Forbidden',
  'NotFound',
  'Conflict',
  'Validation',
  'Network',
  'Keychain',
  'Internal',
];

/** Normalises a rejected command (typed error, string or JS error) into a {@link CommandError}. */
export const toCommandError = (error: unknown): CommandError => {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    codes.includes((error as CommandError).code)
  ) {
    return error as CommandError;
  }
  const message =
    error instanceof globalThis.Error ? error.message : String(error);
  return { code: 'Internal', message };
};
