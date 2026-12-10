/**
 * 콜타임 mark: a slate whose board is a clock face. The clapper says film set,
 * the clock says the one thing everyone on the call sheet needs: when to be there.
 */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="logomark">
      <g transform="rotate(-11 4 11)">
        <rect x="3" y="5.6" width="26" height="5.2" rx="1.4" style={{ fill: "var(--color-ink)" }} />
        <path d="M8 5.6h3.4l-2.6 5.2H5.4zM15 5.6h3.4l-2.6 5.2h-3.4zM22 5.6h3.4l-2.6 5.2h-3.4z" style={{ fill: "var(--color-paper)" }} />
      </g>
      <rect x="3" y="12.2" width="26" height="17" rx="4" style={{ fill: "var(--color-accent-deep)" }} />
      <circle cx="16" cy="20.7" r="5.2" style={{ fill: "none", stroke: "var(--color-paper)", strokeWidth: 1.9 }} />
      <path d="M16 17.6v3.1l2.3 1.5" style={{ fill: "none", stroke: "var(--color-paper)", strokeWidth: 1.9, strokeLinecap: "round", strokeLinejoin: "round" }} />
    </svg>
  );
}

export const APP_NAME = "콜타임";

export function Logo({ small = false }: { small?: boolean }) {
  return (
    <span className={`logo${small ? " logo--sm" : ""}`}>
      <LogoMark size={small ? 24 : 30} />
      <span className="logo__name">{APP_NAME}</span>
    </span>
  );
}
