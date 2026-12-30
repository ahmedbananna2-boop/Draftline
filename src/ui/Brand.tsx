import { useId } from 'react';

export function LogoMark({ size = 36 }: { size?: number }) {
  const id = `dl-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  return (
    <svg
      className="logo-mark"
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={id} x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
          <stop stopColor="var(--logo-from)" />
          <stop offset="1" stopColor="var(--logo-to)" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="38" height="38" rx="11" fill={`url(#${id})`} />
      <path
        d="M11.5 12.5h8.7c5.2 0 8.8 3.2 8.8 7.5s-3.6 7.5-8.8 7.5h-8.7z"
        stroke="var(--logo-ink)"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path d="M11.5 20h9.5" stroke="var(--logo-ink)" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="29" cy="11.2" r="2.1" fill="var(--logo-ink)" />
    </svg>
  );
}

export function Brand({ subtitle = false }: { subtitle?: boolean }) {
  return (
    <div className="brand" aria-label="Draftline">
      <LogoMark size={36} />
      <div className="brand-copy">
        <span className="brand-name">Draftline</span>
        {subtitle ? <span className="brand-sub">Story studio</span> : null}
      </div>
    </div>
  );
}
