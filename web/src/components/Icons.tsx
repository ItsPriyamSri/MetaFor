// Game-style icons: thick black outline, flat fills — same art direction as the characters.
const S = { stroke: '#111', strokeWidth: 4, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

type IconProps = { size?: number };

export function SwordIcon({ size = 44 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <path d="M44 6 L58 6 L58 20 L28 50 L14 36 Z" fill="#e8eef5" {...S} />
      <path d="M12 34 L30 52" fill="none" {...S} />
      <path d="M10 44 L20 54 L14 60 L4 50 Z" fill="#c9852e" {...S} />
      <path d="M24 40 L40 24" fill="none" stroke="#9fb0c2" strokeWidth="3" />
    </svg>
  );
}

export function MapIcon({ size = 44 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <path d="M6 14 L22 8 L42 14 L58 8 L58 50 L42 56 L22 50 L6 56 Z" fill="#fff6d6" {...S} />
      <path d="M22 8 L22 50 M42 14 L42 56" fill="none" {...S} />
      <path d="M12 40 Q18 30 26 34 Q34 38 38 28" fill="none" stroke="#e0433a" strokeWidth="3" strokeDasharray="4 4" />
      <path d="M44 22 L52 30 M52 22 L44 30" fill="none" stroke="#e0433a" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function GearIcon({ size = 44 }: IconProps) {
  const teeth = Array.from({ length: 8 }, (_, i) => i * 45);
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      {teeth.map((a) => (
        <rect key={a} x="27" y="3" width="10" height="14" rx="3" fill="#7fb5ff" transform={`rotate(${a} 32 32)`} {...S} />
      ))}
      <circle cx="32" cy="32" r="18" fill="#7fb5ff" {...S} />
      <circle cx="32" cy="32" r="7" fill="#fff" {...S} />
    </svg>
  );
}

export function ShieldIcon({ size = 44 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <path d="M32 4 L56 12 L56 30 Q56 50 32 60 Q8 50 8 30 L8 12 Z" fill="#b48cff" {...S} />
      <circle cx="32" cy="26" r="7" fill="#fff" {...S} />
      <path d="M20 46 Q32 32 44 46" fill="#fff" {...S} />
    </svg>
  );
}

export function StudentIcon({ size = 52 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <circle cx="32" cy="36" r="16" fill="#f5c9a0" {...S} />
      <circle cx="26" cy="37" r="2" fill="#111" />
      <circle cx="38" cy="37" r="2" fill="#111" />
      <path d="M27 44 Q32 47 37 44" fill="none" stroke="#111" strokeWidth="3" strokeLinecap="round" />
      <path d="M8 18 L32 8 L56 18 L32 28 Z" fill="#2f2f3a" {...S} />
      <path d="M50 20 L50 32" fill="none" stroke="#ffcf3a" strokeWidth="4" strokeLinecap="round" />
      <circle cx="50" cy="34" r="3" fill="#ffcf3a" {...S} />
    </svg>
  );
}

export function ParentIcon({ size = 52 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <circle cx="22" cy="20" r="10" fill="#f5c9a0" {...S} />
      <path d="M6 54 Q6 34 22 34 Q38 34 38 54 Z" fill="#2f5fa8" {...S} />
      <circle cx="46" cy="30" r="8" fill="#f5c9a0" {...S} />
      <path d="M34 58 Q34 42 46 42 Q58 42 58 58 Z" fill="#e0433a" {...S} />
      <path d="M44 14 Q46 8 50 12 Q54 8 56 14 Q56 18 50 22 Q44 18 44 14 Z" fill="#ff5a8a" {...S} />
    </svg>
  );
}

export function BackIcon({ size = 22 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M15 4 L7 12 L15 20" fill="none" stroke="#111" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ChatIcon({ size = 22 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M3 5 H21 V16 H10 L5 20 V16 H3 Z" fill="#fff" stroke="#111" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M7 10 H17" stroke="#111" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/** The team mark (Team Afterburner): flame trail + italic chrome wordmark in a red-outlined black band. */
export function AfterburnerLogo({ width = 170 }: { width?: number }) {
  return (
    <svg width={width} height={width * 0.32} viewBox="0 0 400 128" role="img" aria-label="Afterburner">
      <defs>
        <linearGradient id="ab-flame" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#ffd23f" />
          <stop offset="0.45" stopColor="#ff8a00" />
          <stop offset="1" stopColor="#e3150f" />
        </linearGradient>
        <linearGradient id="ab-chrome" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.55" stopColor="#f2f2f2" />
          <stop offset="0.56" stopColor="#bdbdbd" />
          <stop offset="1" stopColor="#d9d9d9" />
        </linearGradient>
      </defs>
      {/* flame trail */}
      <path d="M40 70 Q30 30 80 26 Q60 14 110 18 Q100 4 150 14 Q140 2 190 10 Q170 22 210 30 L120 52 Q70 46 52 76 Z" fill="url(#ab-flame)" stroke="#e3150f" strokeWidth="5" strokeLinejoin="round" />
      <circle cx="58" cy="78" r="34" fill="#111" stroke="#e3150f" strokeWidth="6" />
      <path d="M30 104 Q50 118 86 104" fill="none" stroke="#ff8a00" strokeWidth="7" strokeLinecap="round" />
      {/* band */}
      <path d="M40 52 L392 52 L380 104 L28 104 Z" fill="#111" stroke="#e3150f" strokeWidth="6" strokeLinejoin="round" />
      <text x="206" y="96" textAnchor="middle" fontFamily="'Baloo 2', Arial Black, sans-serif" fontSize="50" fontWeight="800"
        fontStyle="italic" letterSpacing="2" fill="url(#ab-chrome)" stroke="#111" strokeWidth="2" transform="skewX(-10) translate(16 0)">
        AFTERBURNER
      </text>
    </svg>
  );
}
