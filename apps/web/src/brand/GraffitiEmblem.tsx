export function GraffitiEmblem(props: { size?: number }) {
  const size = props.size ?? 32;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      role="img"
      aria-label="Provisional emblem, pending visual review"
      data-palette-status="unreviewed"
    >
      <title>Provisional emblem, pending visual review</title>
      <rect x="1" y="1" width="30" height="30" rx="6" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M9 8h14M9 16h11M9 24h14" stroke="currentColor" strokeWidth="2.5" strokeLinecap="square" />
      <path d="M10 9h14M10 17h11M10 25h14" stroke="currentColor" strokeWidth="1" opacity="0.45" />
    </svg>
  );
}
