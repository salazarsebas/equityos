/**
 * The EquityOS mark: a capital E drawn as an index. The spine is the rule set, the arms are constituent weights,
 * and the middle arm is the accent. Colors follow the active theme through the design tokens, inverted the same
 * way as the browser icon in `src/app/icon.svg`. Decorative next to the wordmark, so it is hidden from assistive
 * technology.
 */
export function BrandMark({ className }: { readonly className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false" className={className}>
      <rect width="32" height="32" rx="7" style={{ fill: "var(--text-primary)" }} />
      <g style={{ fill: "var(--bg-page)" }}>
        <rect x="7" y="7" width="3.5" height="18" rx="1" />
        <rect x="12.5" y="7" width="12.5" height="4" rx="1" />
        <rect x="12.5" y="21" width="10" height="4" rx="1" />
      </g>
      <rect x="12.5" y="14" width="7.5" height="4" rx="1" style={{ fill: "light-dark(#93a8ff, #1d3fbf)" }} />
    </svg>
  );
}
