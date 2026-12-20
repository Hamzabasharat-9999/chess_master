import { AVATARS, getCoachById } from './coachData';

export function AvatarSvg({ avatarId = 'king', size = 44, className = '' }) {
  const meta = AVATARS.find((a) => a.id === avatarId) || AVATARS[9];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
      style={{ borderRadius: '50%', display: 'block', flexShrink: 0 }}
    >
      <rect width="64" height="64" rx="32" fill={meta.bg} />
      <circle cx="32" cy="32" r="30" fill="none" stroke={meta.accent} strokeWidth="2" strokeOpacity="0.55" />

      {avatarId === 'dog' && (
        <g>
          <ellipse cx="18" cy="28" rx="7" ry="13" fill="#a67449" transform="rotate(-12 18 28)" />
          <ellipse cx="46" cy="28" rx="7" ry="13" fill="#a67449" transform="rotate(12 46 28)" />
          <circle cx="32" cy="34" r="15" fill="#d9a26c" />
          <ellipse cx="32" cy="39" rx="7" ry="5" fill="#f6e3c8" />
          <circle cx="26" cy="31" r="2.2" fill="#18181b" />
          <circle cx="38" cy="31" r="2.2" fill="#18181b" />
          <ellipse cx="32" cy="37" rx="3.2" ry="2.2" fill="#18181b" />
        </g>
      )}

      {avatarId === 'cat' && (
        <g>
          <polygon points="16,18 27,23 19,33" fill="#f4a261" />
          <polygon points="48,18 37,23 45,33" fill="#f4a261" />
          <circle cx="32" cy="36" r="15" fill="#f4a261" />
          <circle cx="26" cy="34" r="2.3" fill="#18181b" />
          <circle cx="38" cy="34" r="2.3" fill="#18181b" />
          <polygon points="30,38 34,38 32,41" fill="#ec4899" />
          <path d="M27,43 Q32,46 37,43" fill="none" stroke="#18181b" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      )}

      {avatarId === 'man' && (
        <g>
          <path d="M16,56 C18,44 46,44 48,56" fill="#2563eb" />
          <circle cx="32" cy="30" r="12" fill="#f1c29b" />
          <path d="M20,27 C21,16 43,16 44,27 C40,22 24,22 20,27 Z" fill="#2d2420" />
          <circle cx="27.5" cy="30" r="1.8" fill="#18181b" />
          <circle cx="36.5" cy="30" r="1.8" fill="#18181b" />
          <path d="M28,36 Q32,39 36,36" fill="none" stroke="#7c4a2d" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      )}

      {avatarId === 'woman' && (
        <g>
          <path d="M16,56 C18,44 46,44 48,56" fill="#db2777" />
          <ellipse cx="32" cy="30" rx="15" ry="15" fill="#3b1d2e" />
          <circle cx="32" cy="31" r="11.5" fill="#f3c6a5" />
          <path d="M20,28 C23,19 41,19 44,28 C38,24 26,24 20,28 Z" fill="#3b1d2e" />
          <circle cx="27.5" cy="31" r="1.8" fill="#18181b" />
          <circle cx="36.5" cy="31" r="1.8" fill="#18181b" />
          <path d="M28,37 Q32,40 36,37" fill="none" stroke="#9f1239" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      )}

      {avatarId === 'knight' && (
        <text x="32" y="44" textAnchor="middle" fontSize="34" fill="#e5b84b" fontFamily="Georgia, serif">
          ♞
        </text>
      )}

      {avatarId === 'fox' && (
        <g>
          <polygon points="15,16 28,23 19,35" fill="#ea580c" />
          <polygon points="49,16 36,23 45,35" fill="#ea580c" />
          <polygon points="17,33 32,49 47,33 32,20" fill="#fb923c" />
          <polygon points="22,38 32,49 42,38 32,41" fill="#fff7ed" />
          <circle cx="26" cy="33" r="2" fill="#18181b" />
          <circle cx="38" cy="33" r="2" fill="#18181b" />
          <circle cx="32" cy="45" r="2.2" fill="#18181b" />
        </g>
      )}

      {avatarId === 'owl' && (
        <g>
          <ellipse cx="32" cy="36" rx="15" ry="16" fill="#64748b" />
          <circle cx="25.5" cy="31" r="6" fill="#f8fafc" />
          <circle cx="38.5" cy="31" r="6" fill="#f8fafc" />
          <circle cx="25.5" cy="31" r="2.8" fill="#0f172a" />
          <circle cx="38.5" cy="31" r="2.8" fill="#0f172a" />
          <polygon points="29,36 35,36 32,41" fill="#f59e0b" />
        </g>
      )}

      {avatarId === 'panda' && (
        <g>
          <circle cx="20" cy="21" r="6" fill="#18181b" />
          <circle cx="44" cy="21" r="6" fill="#18181b" />
          <circle cx="32" cy="35" r="15" fill="#f8fafc" />
          <ellipse cx="25.5" cy="33" rx="4.5" ry="5.5" fill="#18181b" transform="rotate(-15 25.5 33)" />
          <ellipse cx="38.5" cy="33" rx="4.5" ry="5.5" fill="#18181b" transform="rotate(15 38.5 33)" />
          <circle cx="26" cy="32.5" r="1.4" fill="#fff" />
          <circle cx="38" cy="32.5" r="1.4" fill="#fff" />
          <ellipse cx="32" cy="40" rx="3" ry="2" fill="#18181b" />
        </g>
      )}

      {avatarId === 'cyber' && (
        <g>
          <rect x="18" y="20" width="28" height="26" rx="8" fill="#1e293b" stroke="#22d3ee" strokeWidth="2" />
          <rect x="22" y="28" width="20" height="7" rx="3.5" fill="#22d3ee" />
          <line x1="25" y1="40" x2="39" y2="40" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" />
          <circle cx="32" cy="16" r="2.5" fill="#22d3ee" />
        </g>
      )}

      {avatarId === 'king' && (
        <text x="32" y="45" textAnchor="middle" fontSize="36" fill="#f3dc84" fontFamily="Georgia, serif">
          ♔
        </text>
      )}
    </svg>
  );
}

export function CoachPortrait({ coachId = 'david', size = 56, className = '' }) {
  const coach = getCoachById(coachId);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
      style={{ borderRadius: '14px', display: 'block', flexShrink: 0 }}
    >
      <rect width="64" height="64" rx="14" fill="#151924" />
      <rect x="1" y="1" width="62" height="62" rx="13" fill="none" stroke={coach.accent} strokeWidth="2" strokeOpacity="0.6" />
      <path d="M12,62 C15,46 49,46 52,62" fill={coach.shirt} />
      <circle cx="32" cy="29" r="13" fill={coach.skin} />
      <path d="M18,27 C19,14 45,14 46,27 C40,21 24,21 18,27 Z" fill={coach.hair} />
      <circle cx="27" cy="29" r="1.9" fill="#18181b" />
      <circle cx="37" cy="29" r="1.9" fill="#18181b" />
      <path d="M27,36 Q32,40 37,36" fill="none" stroke="#6b3e26" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="51" cy="14" r="6" fill={coach.accent} />
      <text x="51" y="17.5" textAnchor="middle" fontSize="9" fill="#121419" fontWeight="800">
        ♔
      </text>
    </svg>
  );
}
