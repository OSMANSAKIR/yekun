/** Two flows merging into one account: the "Y" of Yekûn, ending in the accent dot. */
export function LogoMark({ className = 'size-9', onDark = false }: { className?: string; onDark?: boolean }) {
  const surface = onDark ? '#dcdcbb' : '#244c3c';
  const stroke = onDark ? '#244c3c' : '#f7f7ee';
  return (
    <svg className={className} viewBox="0 0 40 40" aria-hidden>
      <rect width="40" height="40" rx="10" fill={surface} />
      <g fill="none" stroke={stroke} strokeWidth="3.5" strokeLinecap="round">
        <path d="M11 9c0 9 9 8 9 15M29 9c0 9-9 8-9 15M20 24v4" />
      </g>
      <circle cx="20" cy="31.5" r="3.6" fill="#fa6e06" />
    </svg>
  );
}

export function Logo({ onDark = false, subtitle }: { onDark?: boolean; subtitle?: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark onDark={onDark} />
      <div className="leading-tight">
        <p className={`text-[15px] font-bold tracking-tight ${onDark ? 'text-cream-50' : 'text-brand-900'}`}>
          Yekûn <span className="font-medium opacity-80">Fintech</span>
        </p>
        {subtitle && <p className={`text-xs ${onDark ? 'text-cream-200/70' : 'text-stone-500'}`}>{subtitle}</p>}
      </div>
    </div>
  );
}
