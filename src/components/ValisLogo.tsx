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
      <polygon points="3,16 14,5 14,10 8,16 14,22 14,27" fill="#F5F5F0" />
      <polygon points="29,16 18,5 18,10 24,16 18,22 18,27" fill="#F5F5F0" />
      <polygon points="16,11 21,16 16,21 11,16" fill="#FF4D00" />
    </svg>
  );
}
