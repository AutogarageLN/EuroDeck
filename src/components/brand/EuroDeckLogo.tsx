export function EuroDeckLogo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 36 36"
        fill="none"
        className="h-7 w-7 shrink-0"
        aria-hidden="true"
      >
        <rect
          x="1"
          y="1"
          width="34"
          height="34"
          rx="8"
          fill="var(--bg-surface)"
          stroke="var(--border-subtle)"
          strokeWidth="1.5"
        />
        <path d="M7 25.5L15.2 15H18.8L10.6 25.5H7Z" fill="var(--text-primary)" />
        <path d="M13 25.5L21.2 15H24.8L16.6 25.5H13Z" fill="var(--text-secondary)" />
        <path
          d="M19.5 10.5H27V18"
          stroke="var(--accent-primary)"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M18.5 19L27 10.5"
          stroke="var(--accent-primary)"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <circle cx="26" cy="25" r="3.2" fill="var(--accent-primary)" />
        <circle cx="26" cy="25" r="1.2" fill="var(--bg-surface)" />
      </svg>
      {!compact && (
        <span className="text-[17px] font-semibold tracking-[-0.03em] text-[var(--text-primary)]">
          Euro<span className="text-[var(--accent-primary)]">Deck</span>
        </span>
      )}
    </span>
  );
}
