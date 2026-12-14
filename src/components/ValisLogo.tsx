export function ValisLogo({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <polygon points="3,4 11,4 16,21 16,28 3,4" fill="#F5F5F0" />
      <polygon points="21,4 29,4 18,28 18,19 21,4" fill="#FF4D00" />
    </svg>
  );
}
