export type LogoProps = {
  size?: number;
};

/** Varden's cairn mark: three stacked stones. */
export const Logo = (props: LogoProps) => {
  const { size = 28 } = props;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="varden-logo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7c8cff" />
          <stop offset="1" stopColor="#4c3fd1" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill="url(#varden-logo)" />
      <ellipse cx="32" cy="47" rx="18" ry="7" fill="#fff" />
      <ellipse cx="30" cy="33.5" rx="13" ry="6" fill="#fff" opacity="0.9" />
      <ellipse cx="33" cy="21.5" rx="8.5" ry="5" fill="#fff" opacity="0.8" />
    </svg>
  );
};
