export default function LearningArt() {
  return (
    <svg className="learning-art" viewBox="0 0 400 250" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="orb" x1="120" y1="40" x2="280" y2="220">
          <stop stopColor="#c8bcfa" />
          <stop offset="1" stopColor="#ece6ff" />
        </linearGradient>
        <filter id="shadow">
          <feDropShadow dx="0" dy="7" stdDeviation="7" floodColor="#5e46a8" floodOpacity=".12" />
        </filter>
        <pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" fill="#bfb3e7" />
        </pattern>
      </defs>
      <circle cx="225" cy="127" r="101" fill="url(#orb)" />
      <ellipse
        cx="225"
        cy="127"
        rx="139"
        ry="55"
        transform="rotate(-30 225 127)"
        stroke="#b4a2e2"
        strokeDasharray="4 6"
      />
      <circle cx="120" cy="175" r="61" fill="url(#dots)" />
      <g transform="translate(125 53) rotate(-8 85 65)" filter="url(#shadow)">
        <rect width="173" height="135" rx="13" fill="white" />
        <rect x="13" y="14" width="55" height="6" rx="3" fill="#ddd6ef" />
        <path d="M27 110H151M40 118V37" stroke="#e2ddef" strokeWidth="1.5" />
        <path
          d="M42 97C66 99 66 75 86 78S107 68 120 51S135 44 149 32"
          stroke="#8062d6"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <circle cx="86" cy="78" r="5" fill="#fff" stroke="#8062d6" strokeWidth="3" />
        <circle cx="120" cy="51" r="5" fill="#fff" stroke="#8062d6" strokeWidth="3" />
        <text x="84" y="120" fill="#9686ba" fontSize="11" fontFamily="sans-serif">
          y = f(x)
        </text>
      </g>
      <g transform="translate(292 37) rotate(10)" filter="url(#shadow)">
        <rect width="65" height="65" rx="17" fill="#f9bf7a" />
        <path
          d="M19 41L33 18L47 41H19Z"
          stroke="#805023"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      </g>
      <g transform="translate(85 43) rotate(-14)" filter="url(#shadow)">
        <rect width="54" height="54" rx="15" fill="#7754bf" />
        <text x="14" y="36" fill="white" fontSize="30" fontStyle="italic" fontFamily="Georgia">
          x²
        </text>
      </g>
      <g transform="translate(244 177) rotate(6)" filter="url(#shadow)">
        <rect width="112" height="42" rx="12" fill="#fff" />
        <circle cx="23" cy="21" r="12" fill="#eaf5dc" />
        <path
          d="M17 21L21 25L28 17"
          stroke="#598444"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <text x="43" y="26" fill="#4a405e" fontFamily="sans-serif" fontSize="13" fontWeight="600">
          Ajoyib!
        </text>
      </g>
      <path
        d="M331 132V146M324 139H338M164 205V215M159 210H169"
        stroke="#9478cf"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="127" cy="208" r="5" fill="#edb46d" />
      <circle cx="210" cy="26" r="4" fill="#ad96df" />
    </svg>
  );
}
