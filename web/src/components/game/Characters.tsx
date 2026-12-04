// Original chibi characters, drawn in the style of the team's game references (big heads, thick
// black outlines, flat colours). Not copies of the referenced stock sprites.

export type Pose = 'idle' | 'walk' | 'attack' | 'hurt' | 'cheer';

const OUTLINE = { stroke: '#111', strokeWidth: 2.5, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

/** The learner: red tunic, spiky brown hair, sword. */
export function Hero({ pose = 'idle', size = 72 }: { pose?: Pose; size?: number }) {
  return (
    <svg className={`char char-${pose}`} width={size} height={size * 1.25} viewBox="0 0 64 80" aria-hidden>
      {/* sword */}
      <g className="hero-sword">
        <rect x="47" y="20" width="5" height="30" rx="2" fill="#dfe6ee" {...OUTLINE} />
        <rect x="43" y="47" width="13" height="4" rx="2" fill="#8a5a2b" {...OUTLINE} />
        <rect x="48" y="50" width="3" height="7" fill="#5b3a1a" {...OUTLINE} />
      </g>
      {/* legs + boots */}
      <rect x="22" y="62" width="8" height="12" rx="3" fill="#6b4423" {...OUTLINE} />
      <rect x="34" y="62" width="8" height="12" rx="3" fill="#6b4423" {...OUTLINE} />
      {/* tunic */}
      <path d="M18 46 Q32 38 46 46 L44 66 Q32 70 20 66 Z" fill="#e0433a" {...OUTLINE} />
      <rect x="19" y="56" width="26" height="5" fill="#5b3a1a" {...OUTLINE} />
      {/* arms */}
      <circle cx="16" cy="52" r="5" fill="#f5c9a0" {...OUTLINE} />
      <circle cx="48" cy="52" r="5" fill="#f5c9a0" {...OUTLINE} />
      {/* head */}
      <circle cx="32" cy="27" r="17" fill="#f5c9a0" {...OUTLINE} />
      <path d="M15 24 Q16 6 33 8 Q50 7 49 25 Q45 15 38 17 L35 12 L31 17 L26 12 L23 18 Q18 17 15 24 Z" fill="#c98a3a" {...OUTLINE} />
      {/* eyes */}
      <ellipse cx="26" cy="29" rx="2.6" ry="3.4" fill="#111" />
      <ellipse cx="38" cy="29" rx="2.6" ry="3.4" fill="#111" />
      <circle cx="27" cy="28" r="0.9" fill="#fff" />
      <circle cx="39" cy="28" r="0.9" fill="#fff" />
      <path className="hero-mouth" d="M28 37 Q32 40 36 37" fill="none" {...OUTLINE} />
    </svg>
  );
}

/** The mentor: blue robe, tall hat, long white beard, staff with a glowing orb. */
export function Wizard({ talking = false, size = 80 }: { talking?: boolean; size?: number }) {
  return (
    <svg className={`char wizard-char ${talking ? 'char-talk' : 'char-idle'}`} width={size} height={size * 1.25} viewBox="0 0 64 80" aria-hidden>
      {/* staff */}
      <rect x="6" y="18" width="4" height="58" rx="2" fill="#8a5a2b" {...OUTLINE} />
      <circle className="wizard-orb" cx="8" cy="14" r="6" fill="#7fd3ff" {...OUTLINE} />
      {/* robe */}
      <path d="M16 42 Q32 34 48 42 L54 76 L10 76 Z" fill="#2f5fa8" {...OUTLINE} />
      <path d="M32 40 L32 76" stroke="#24467d" strokeWidth="3" />
      {/* hands */}
      <circle cx="12" cy="50" r="4.5" fill="#f2c6a4" {...OUTLINE} />
      {/* face */}
      <circle cx="32" cy="32" r="12" fill="#f2c6a4" {...OUTLINE} />
      {/* beard */}
      <path className="wizard-beard" d="M20 34 Q22 56 32 62 Q42 56 44 34 Q38 40 32 39 Q26 40 20 34 Z" fill="#f4f4f4" {...OUTLINE} />
      <path d="M26 37 Q32 33 38 37" fill="#f4f4f4" {...OUTLINE} />
      {/* eyes */}
      <circle cx="27.5" cy="30" r="1.8" fill="#111" />
      <circle cx="36.5" cy="30" r="1.8" fill="#111" />
      {/* hat */}
      <path d="M14 24 Q32 18 50 24 L42 22 Q38 4 26 2 Q30 12 22 22 Z" fill="#1f3f78" {...OUTLINE} />
      <rect x="12" y="21" width="40" height="6" rx="3" fill="#1f3f78" {...OUTLINE} />
      <circle cx="35" cy="14" r="2" fill="#ffcf3a" />
    </svg>
  );
}

const VILLAIN_COLORS = ['#6b6f78', '#b8322a', '#8e1f3f'];

/** A weak link: hooded chibi foe with glowing eyes. Variant 1 has horns. */
export function Villain({ variant = 0, defeated = false, size = 60 }: { variant?: number; defeated?: boolean; size?: number }) {
  const cloak = VILLAIN_COLORS[variant % VILLAIN_COLORS.length]!;
  return (
    <svg className={`char villain ${defeated ? 'villain-down' : 'char-idle'}`} width={size} height={size * 1.25} viewBox="0 0 64 80" aria-hidden>
      <path d="M14 44 Q32 34 50 44 L54 76 L10 76 Z" fill={cloak} {...OUTLINE} />
      <path d="M12 34 Q12 6 32 6 Q52 6 52 34 Q52 48 32 48 Q12 48 12 34 Z" fill={cloak} {...OUTLINE} />
      <ellipse cx="32" cy="32" rx="14" ry="12" fill="#1b1b22" {...OUTLINE} />
      <ellipse cx="26" cy="31" rx="3.2" ry="2" fill="#ffd23f" />
      <ellipse cx="38" cy="31" rx="3.2" ry="2" fill="#ffd23f" />
      {variant % VILLAIN_COLORS.length === 1 && (
        <>
          <path d="M18 14 L12 2 L24 10 Z" fill="#f1e6d0" {...OUTLINE} />
          <path d="M46 14 L52 2 L40 10 Z" fill="#f1e6d0" {...OUTLINE} />
        </>
      )}
    </svg>
  );
}
