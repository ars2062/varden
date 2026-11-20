import { useMediaQuery } from '@mantine/hooks';

/** Narrower than Mantine's `sm` breakpoint (48em, 768 px): phones and very narrow windows. */
export const PHONE_QUERY = '(max-width: 47.99em)';

/** Whether the window is phone-sized; read synchronously so the first render is already right. */
export const useIsPhone = () =>
  useMediaQuery(PHONE_QUERY, false, { getInitialValueInEffect: false });
