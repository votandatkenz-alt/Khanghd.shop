interface IconSizeProps {
  className?: string;
}

/**
 * Glossy Hay Day royal-blue star badge with the exact account level number inside.
 */
export function HayDayLevelStar({
  level,
  className = 'w-6 h-6',
}: {
  level: number;
  className?: string;
}) {
  const digits = String(level).length;
  const fontSize = digits >= 4 ? 10 : digits === 3 ? 11.5 : 13.5;

  return (
    <svg
      viewBox="0 0 36 36"
      className={`shrink-0 drop-shadow-[0_1px_1px_rgba(12,74,110,0.35)] ${className}`}
      aria-label={`Level ${level}`}
      role="img"
    >
      <defs>
        <linearGradient id="hd-star-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="45%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
        <linearGradient id="hd-star-rim" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      <path
        d="M18 2.2l4.55 9.22 10.17 1.48-7.36 7.17 1.74 10.13L18 25.42 8.9 30.2l1.74-10.13-7.36-7.17 10.17-1.48L18 2.2z"
        fill="url(#hd-star-fill)"
        stroke="url(#hd-star-rim)"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <path
        d="M18 5.4l3.3 6.7 7.4 1.07-5.35 5.22c-2.9-1.7-7.8-1.7-10.7 0L7.3 13.17l7.4-1.07L18 5.4z"
        fill="#FFFFFF"
        fillOpacity="0.22"
      />
      <text
        x="18"
        y="21.5"
        textAnchor="middle"
        dominantBaseline="middle"
        fill="#FFFFFF"
        stroke="#0F265C"
        strokeWidth="2.2"
        paintOrder="stroke"
        fontSize={fontSize}
        fontWeight="900"
        fontFamily="ui-sans-serif, system-ui, -apple-system, sans-serif"
      >
        {level}
      </text>
    </svg>
  );
}

/**
 * Hay Day coin icon using uploaded asset.
 */
export function HayDayCoinIcon({ className = 'w-4 h-4' }: IconSizeProps) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white ring-1 ring-amber-300/70 ${className}`}
      aria-hidden="true"
    >
      <img
        src="/assets/aistudio/images_3977011b.jpg"
        alt=""
        className="h-full w-full object-contain scale-110"
        loading="lazy"
      />
    </span>
  );
}

/**
 * Hay Day diamond icon using uploaded asset.
 */
export function HayDayDiamondIcon({ className = 'w-4 h-4' }: IconSizeProps) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-black ring-1 ring-amber-400/60 ${className}`}
      aria-hidden="true"
    >
      <img
        src="/assets/aistudio/t_i_xu_ng_db647958.jpg"
        alt=""
        className="h-full w-full object-contain scale-110"
        loading="lazy"
      />
    </span>
  );
}

/**
 * Classic red wooden Hay Day Barn icon.
 */
export function HayDayBarnIcon({ className = 'w-4 h-4' }: IconSizeProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <path d="M2.5 12L5.5 6.5 12 3l6.5 3.5L21.5 12H2.5z" fill="#B91C1C" stroke="#7F1D1D" strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M2.5 12L5.5 6.5 12 3l6.5 3.5L21.5 12" fill="none" stroke="#FEE2E2" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="4" y="12" width="16" height="9.2" rx="0.8" fill="#DC2626" stroke="#7F1D1D" strokeWidth="1.1" />
      <rect x="8.2" y="14.2" width="7.6" height="7" fill="#991B1B" stroke="#FFFFFF" strokeWidth="1.1" />
      <path d="M8.4 14.4l7.2 6.6M15.6 14.4l-7.2 6.6" stroke="#FFFFFF" strokeWidth="1.05" />
      <rect x="10.2" y="7.5" width="3.6" height="3" rx="0.4" fill="#450A0A" stroke="#FFFFFF" strokeWidth="0.9" />
    </svg>
  );
}

/**
 * Classic Hay Day grain Silo icon with red dome roof.
 */
export function HayDaySiloIcon({ className = 'w-4 h-4' }: IconSizeProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="hd-silo-body" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#D6D3D1" />
          <stop offset="45%" stopColor="#F5F5F4" />
          <stop offset="100%" stopColor="#A8A29E" />
        </linearGradient>
      </defs>
      <rect x="6.5" y="9" width="11" height="12.2" rx="0.8" fill="url(#hd-silo-body)" stroke="#57534E" strokeWidth="1.1" />
      <path d="M5.5 9.2C5.5 5.2 8.4 2.8 12 2.8s6.5 2.4 6.5 6.4H5.5z" fill="#DC2626" stroke="#7F1D1D" strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M8.5 8.5c0-2.6 1.5-4.3 3.5-4.3" fill="none" stroke="#FECACA" strokeWidth="1.1" strokeLinecap="round" />
      <path d="M6.5 13h11M6.5 17h11" stroke="#78716C" strokeWidth="0.9" />
      <rect x="10.4" y="13.8" width="3.2" height="2.4" rx="0.3" fill="#44403C" />
    </svg>
  );
}
