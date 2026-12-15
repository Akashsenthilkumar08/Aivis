export function SantaHat({ className = '' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 320 250"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sh-red-main" x1="150" y1="28" x2="225" y2="185" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F02424" />
          <stop offset="65%" stopColor="#D91616" />
          <stop offset="100%" stopColor="#A60D11" />
        </linearGradient>
        <linearGradient id="sh-red-fold" x1="115" y1="70" x2="155" y2="165" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#C41418" />
          <stop offset="100%" stopColor="#8E0B10" />
        </linearGradient>
        <linearGradient id="sh-fur-fill" x1="186" y1="152" x2="186" y2="232" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="72%" stopColor="#F1F5FC" />
          <stop offset="100%" stopColor="#D2DFF2" />
        </linearGradient>
        <radialGradient id="sh-pom-fill" cx="42%" cy="36%" r="62%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="70%" stopColor="#EFF4FC" />
          <stop offset="100%" stopColor="#CEDCF0" />
        </radialGradient>
      </defs>

      {/* Main red cap body */}
      <path
        d="M 42 136
           C 56 92, 96 34, 154 30
           C 220 26, 266 90, 286 168
           C 240 156, 146 156, 86 172
           C 88 144, 96 124, 104 114
           C 80 126, 60 136, 42 136 Z"
        fill="url(#sh-red-main)"
        stroke="#18181B"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />

      {/* Inner fold shadow where the tip droops left */}
      <path
        d="M 104 114
           C 116 94, 134 76, 148 62
           C 140 86, 134 106, 142 124
           C 164 116, 196 112, 218 118
           C 182 122, 144 134, 110 156
           C 100 146, 98 128, 104 114 Z"
        fill="url(#sh-red-fold)"
        opacity="0.72"
      />

      {/* Cartoon fold creases */}
      <path
        d="M 104 114 C 116 96, 132 80, 144 68"
        stroke="#18181B"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <path
        d="M 120 144 C 154 124, 194 118, 228 124"
        stroke="#18181B"
        strokeWidth="2.8"
        strokeLinecap="round"
      />

      {/* Glossy highlights */}
      <path
        d="M 120 48 C 146 35, 180 37, 204 52 C 178 44, 146 43, 120 48 Z"
        fill="#FF8A8A"
        opacity="0.7"
      />
      <path
        d="M 222 66 C 244 88, 260 116, 266 142 C 254 116, 240 90, 222 66 Z"
        fill="#FF8A8A"
        opacity="0.55"
      />

      {/* Soft, fluffy rounded pom-pom on left */}
      <path
        d="M 42 124
           C 50 118, 60 122, 62 130
           C 70 128, 78 136, 74 145
           C 81 151, 79 162, 70 164
           C 72 173, 62 180, 54 175
           C 48 183, 36 182, 33 173
           C 24 176, 17 167, 22 159
           C 14 153, 16 141, 25 139
           C 22 130, 32 121, 42 124 Z"
        fill="url(#sh-pom-fill)"
        stroke="#18181B"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <path
        d="M 38 141 C 42 136, 48 135, 53 137 M 57 148 C 60 152, 59 158, 56 161"
        stroke="#B8CBE3"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Wide, soft fluffy fur brim that wraps snugly around the orb crown */}
      <path
        d="M 76 174
           C 84 162, 100 160, 110 165
           C 122 153, 142 152, 154 159
           C 168 148, 190 148, 204 157
           C 218 149, 238 151, 250 161
           C 262 156, 280 160, 288 172
           C 300 176, 304 190, 296 199
           C 303 209, 296 222, 284 222
           C 278 231, 264 231, 254 224
           C 212 208, 158 208, 112 224
           C 102 232, 86 231, 80 222
           C 68 221, 62 208, 70 198
           C 62 188, 66 176, 76 174 Z"
        fill="url(#sh-fur-fill)"
        stroke="#18181B"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />

      {/* Subtle fur tuft strokes */}
      <path
        d="M 114 184 C 112 190, 113 195, 116 199
           M 154 176 C 152 182, 154 188, 157 191
           M 196 175 C 198 181, 198 187, 195 191
           M 244 182 C 248 188, 248 194, 245 198"
        stroke="#B8CBE3"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
