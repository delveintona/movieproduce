/**
 * Full loading state: the 콜타임 slate claps once and its clock hand sweeps while data arrives.
 * It waits a beat before showing, so fast loads never flash it.
 */
export function Loader({ label = "불러오는 중" }: { label?: string }) {
  return (
    <div className="loader" role="status" aria-live="polite">
      <svg width="56" height="56" viewBox="0 0 32 32" aria-hidden="true" className="loader__mark">
        <g className="loader__stick">
          <rect x="3" y="5.6" width="26" height="5.2" rx="1.4" style={{ fill: "var(--color-ink)" }} />
          <path d="M8 5.6h3.4l-2.6 5.2H5.4zM15 5.6h3.4l-2.6 5.2h-3.4zM22 5.6h3.4l-2.6 5.2h-3.4z" style={{ fill: "var(--color-paper)" }} />
        </g>
        <rect x="3" y="12.2" width="26" height="17" rx="4" style={{ fill: "var(--color-accent-deep)" }} />
        <circle cx="16" cy="20.7" r="5.2" style={{ fill: "none", stroke: "var(--color-paper)", strokeWidth: 1.9 }} />
        <path className="loader__hand" d="M16 20.7v-3.1" style={{ fill: "none", stroke: "var(--color-paper)", strokeWidth: 1.9, strokeLinecap: "round" }} />
        <circle cx="16" cy="20.7" r="1.1" style={{ fill: "var(--color-paper)" }} />
      </svg>
      <span className="loader__label">{label}</span>
    </div>
  );
}
