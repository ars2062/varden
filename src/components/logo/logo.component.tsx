export type LogoProps = {
  size?: number;
};

/** Varden's mark: three stacked scope cards, the front one locked. */
export const Logo = (props: LogoProps) => {
  const { size = 28 } = props;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="varden-logo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6d7bff" />
          <stop offset="1" stopColor="#7b2ff7" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill="url(#varden-logo)" />
      <rect
        x="20"
        y="11"
        width="31"
        height="22"
        rx="4"
        fill="#fff"
        opacity="0.45"
      />
      <rect
        x="17"
        y="18"
        width="31"
        height="22"
        rx="4"
        fill="#fff"
        opacity="0.7"
      />
      <rect x="14" y="25" width="31" height="22" rx="4" fill="#fff" />
      <circle cx="29.5" cy="34" r="3" fill="#6a3df0" />
      <rect x="28.3" y="35.5" width="2.4" height="6" rx="1" fill="#6a3df0" />
    </svg>
  );
};
