import type { ThemePalette } from '../config/themes';

export type CompanionPose = 'focus' | 'page_turn' | 'break' | 'doze';

interface CompanionDeskSvgProps {
  pose: CompanionPose;
  lampLit: boolean;
  musicPlaying: boolean;
  palette: ThemePalette;
  onCompanionClick: () => void;
  onLampClick: () => void;
  onNotebookClick: () => void;
}

export function CompanionDeskSvg({
  pose,
  lampLit,
  musicPlaying,
  palette,
  onCompanionClick,
  onLampClick,
  onNotebookClick,
}: CompanionDeskSvgProps) {
  const isBreak = pose === 'break';
  const isPageTurn = pose === 'page_turn';
  const isDoze = pose === 'doze';
  const isDarkTheme = palette.id === 'dusk' || palette.id === 'night';

  const deskWoodTop = isDarkTheme ? '#3b2e26' : '#c9a682';
  const deskWoodEdge = isDarkTheme ? '#281f1a' : '#a8835e';
  const sweaterColor = isDarkTheme ? '#54463d' : '#7b6859';
  const sweaterShade = isDarkTheme ? '#40352e' : '#665548';
  const hairColor = isDarkTheme ? '#231f24' : '#352c2b';
  const hairHighlight = isDarkTheme ? '#3c343c' : '#524442';
  const skinColor = isDarkTheme ? '#eed3be' : '#f7decb';
  const skinShadow = isDarkTheme ? '#dbb49a' : '#e4beaa';

  return (
    <svg
      viewBox="0 0 560 350"
      className="w-full h-auto overflow-visible select-none"
      role="group"
      aria-label="书桌前的陪伴伙伴小屿"
    >
      <defs>
        {/* Soft horizontal mask so desk edges dissolve gently into the room */}
        <linearGradient id="cs-desk-fade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="white" stopOpacity="0" />
          <stop offset="10%" stopColor="white" stopOpacity="1" />
          <stop offset="90%" stopColor="white" stopOpacity="1" />
          <stop offset="100%" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <mask id="cs-desk-mask">
          <rect x="0" y="0" width="560" height="350" fill="url(#cs-desk-fade)" />
        </mask>

        {/* Warm desk lamp radial glow */}
        <radialGradient id="cs-lamp-glow" cx="50%" cy="42%" r="54%">
          <stop offset="0%" stopColor="#ffd79a" stopOpacity={lampLit ? '0.48' : '0'} />
          <stop offset="48%" stopColor="#f0b265" stopOpacity={lampLit ? '0.18' : '0'} />
          <stop offset="100%" stopColor="#f0b265" stopOpacity="0" />
        </radialGradient>

        {/* Soft character aura */}
        <radialGradient id="cs-char-shadow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#000000" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Ambient warm pool when desk lamp is lit */}
      <ellipse
        cx="190"
        cy="245"
        rx="235"
        ry="140"
        fill="url(#cs-lamp-glow)"
        className="pointer-events-none transition-opacity duration-700"
        style={{ opacity: lampLit ? 1 : 0 }}
      />

      {/* Character group */}
      <g
        role="button"
        tabIndex={0}
        aria-label="和小屿聊两句"
        onClick={onCompanionClick}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onCompanionClick();
          }
        }}
        className="cursor-pointer pointer-events-auto focus:outline-none"
      >
        <title>和小屿聊两句</title>

        {/* Subtle music floating notes when Lo-Fi music is playing */}
        {musicPlaying && (
          <g fill={palette.accent} className="pointer-events-none">
            <text
              x="355"
              y="108"
              fontSize="14"
              className="cs-note-float"
              style={{ animationDelay: '0s' }}
            >
              ♪
            </text>
            <text
              x="375"
              y="124"
              fontSize="12"
              className="cs-note-float"
              style={{ animationDelay: '1.8s' }}
            >
              ♫
            </text>
          </g>
        )}

        <g className="cs-breathe">
          {/* Torso / Cozy knit cardigan */}
          <g
            style={{
              transform: isBreak
                ? 'translateY(-4px)'
                : isDoze
                  ? 'translateY(3px)'
                  : 'translateY(0px)',
              transition: 'transform 600ms ease',
            }}
          >
            {/* Back hair bun / volume */}
            <circle cx="280" cy="112" r="39" fill={hairColor} />
            <circle cx="280" cy="72" r="17" fill={hairColor} />
            <path
              d="M266,72 Q280,63 294,72"
              stroke={palette.accent}
              strokeWidth="3.5"
              strokeLinecap="round"
              fill="none"
            />

            {/* Shoulders & Cardigan */}
            <path
              d="M214,274 C216,222 238,196 280,196 C322,196 344,222 346,274 Z"
              fill={sweaterColor}
            />
            {/* Inner cream collar */}
            <path d="M262,196 L280,224 L298,196 Z" fill="#efe7da" opacity="0.92" />
            {/* Cardigan shading */}
            <path
              d="M214,274 C216,232 232,208 256,200 L264,274 Z"
              fill={sweaterShade}
              opacity="0.45"
            />

            {/* Neck */}
            <rect x="271" y="176" width="18" height="26" rx="8" fill={skinShadow} />

            {/* Head & Hair (subtle nod when Lo-Fi plays) */}
            <g className={musicPlaying && !isDoze ? 'cs-head-nod' : ''}>
              {/* Face */}
              <path
                d="M248,130 C248,104 312,104 312,130 C312,160 299,180 280,180 C261,180 248,160 248,130 Z"
                fill={skinColor}
              />
              {/* Soft cheek blush */}
              <ellipse cx="260" cy="151" rx="6.5" ry="3.2" fill="#e59c8e" opacity="0.34" />
              <ellipse cx="300" cy="151" rx="6.5" ry="3.2" fill="#e59c8e" opacity="0.34" />

              {/* Facial Expression by Pose */}
              {isBreak ? (
                /* Break: looking forward with warm relaxed eyes & gentle smile */
                <g>
                  <g className="cs-eye-blink">
                    <ellipse cx="265" cy="141" rx="3.4" ry="4.1" fill="#2c2423" />
                    <circle cx="266.2" cy="139.5" r="1.2" fill="#ffffff" />
                    <ellipse cx="295" cy="141" rx="3.4" ry="4.1" fill="#2c2423" />
                    <circle cx="296.2" cy="139.5" r="1.2" fill="#ffffff" />
                  </g>
                  <path
                    d="M275,158 Q280,162.5 285,158"
                    stroke="#8c584c"
                    strokeWidth="1.9"
                    strokeLinecap="round"
                    fill="none"
                  />
                </g>
              ) : isDoze ? (
                /* Doze: peaceful closed curved eyelids */
                <g>
                  <path
                    d="M260,143 Q265,147 270,143"
                    stroke="#3a2f2d"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <path
                    d="M290,143 Q295,147 300,143"
                    stroke="#3a2f2d"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <circle cx="280" cy="160" r="1.8" fill="#a2685b" opacity="0.7" />
                </g>
              ) : (
                /* Focus / Page turn: calm eyes lowered slightly toward desk */
                <g>
                  <g className="cs-eye-blink">
                    <path
                      d="M260,142 Q265,146 270,142"
                      stroke="#2f2625"
                      strokeWidth="2.3"
                      strokeLinecap="round"
                      fill="none"
                    />
                    <path
                      d="M290,142 Q295,146 300,142"
                      stroke="#2f2625"
                      strokeWidth="2.3"
                      strokeLinecap="round"
                      fill="none"
                    />
                  </g>
                  <path
                    d="M276,159 Q280,161 284,159"
                    stroke="#8c584c"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    fill="none"
                  />
                </g>
              )}

              {/* Subtle eyebrows */}
              <path
                d="M260,132 Q265,130 270,132"
                stroke={hairColor}
                strokeWidth="1.6"
                strokeLinecap="round"
                fill="none"
                opacity="0.75"
              />
              <path
                d="M290,132 Q295,130 300,132"
                stroke={hairColor}
                strokeWidth="1.6"
                strokeLinecap="round"
                fill="none"
                opacity="0.75"
              />

              {/* Front Bangs & Side Locks */}
              <path
                d="M244,134 C244,98 316,98 316,134 C312,118 300,112 287,114 C282,126 273,128 265,118 C255,120 248,125 244,134 Z"
                fill={hairColor}
              />
              <path
                d="M244,128 C240,152 243,176 252,188 C250,168 251,148 254,134 Z"
                fill={hairColor}
              />
              <path
                d="M316,128 C320,152 317,176 308,188 C310,168 309,148 306,134 Z"
                fill={hairColor}
              />
              {/* Soft hair highlight */}
              <path
                d="M262,107 Q280,101 298,107"
                stroke={hairHighlight}
                strokeWidth="2.4"
                strokeLinecap="round"
                fill="none"
                opacity="0.65"
              />

              {/* Cozy Over-Ear Headphones */}
              {isBreak ? (
                <g opacity="0.92">
                  <path
                    d="M256,192 C258,215 302,215 304,192"
                    stroke={palette.accent}
                    strokeWidth="4"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <rect
                    x="249"
                    y="186"
                    width="11"
                    height="18"
                    rx="5"
                    transform="rotate(-14 254 195)"
                    fill={sweaterShade}
                    stroke={palette.accent}
                    strokeWidth="1.8"
                  />
                  <rect
                    x="300"
                    y="186"
                    width="11"
                    height="18"
                    rx="5"
                    transform="rotate(14 305 195)"
                    fill={sweaterShade}
                    stroke={palette.accent}
                    strokeWidth="1.8"
                  />
                </g>
              ) : (
                <g>
                  <path
                    d="M242,135 C242,84 318,84 318,135"
                    stroke={palette.accent}
                    strokeWidth="5"
                    strokeLinecap="round"
                    fill="none"
                    opacity="0.92"
                  />
                  <rect x="235" y="128" width="12" height="24" rx="6" fill={sweaterShade} stroke={palette.accent} strokeWidth="2" />
                  <rect x="313" y="128" width="12" height="24" rx="6" fill={sweaterShade} stroke={palette.accent} strokeWidth="2" />
                </g>
              )}
            </g>

            {/* Arms / Hands depending on pose */}
            {isBreak ? (
              /* Break: holding warm steaming ceramic mug with both hands */
              <g>
                <path
                  d="M226,238 Q242,256 266,252"
                  stroke={sweaterColor}
                  strokeWidth="16"
                  strokeLinecap="round"
                  fill="none"
                />
                <path
                  d="M334,238 Q318,256 294,252"
                  stroke={sweaterColor}
                  strokeWidth="16"
                  strokeLinecap="round"
                  fill="none"
                />
                <circle cx="266" cy="251" r="7.5" fill={skinColor} />
                <circle cx="294" cy="251" r="7.5" fill={skinColor} />
                {/* Mug held up */}
                <rect
                  x="269"
                  y="237"
                  width="22"
                  height="22"
                  rx="5"
                  fill="#f3ece1"
                  stroke={palette.accent}
                  strokeWidth="1.6"
                />
                <path
                  d="M291,243 C297,243 297,253 291,253"
                  stroke="#f3ece1"
                  strokeWidth="2.5"
                  fill="none"
                />
                {/* Steam wisps */}
                <path
                  d="M275,233 Q272,225 276,218"
                  stroke="#ffffff"
                  strokeOpacity="0.6"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  fill="none"
                  className="cs-steam"
                />
                <path
                  d="M284,232 Q287,224 283,217"
                  stroke="#ffffff"
                  strokeOpacity="0.55"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  fill="none"
                  className="cs-steam"
                  style={{ animationDelay: '1.4s' }}
                />
              </g>
            ) : isDoze ? (
              /* Doze: resting chin softly on left hand */
              <g>
                <path
                  d="M234,252 Q248,214 266,184"
                  stroke={sweaterColor}
                  strokeWidth="15"
                  strokeLinecap="round"
                  fill="none"
                />
                <circle cx="268" cy="180" r="8" fill={skinColor} />
                <path
                  d="M324,254 Q306,262 292,268"
                  stroke={sweaterColor}
                  strokeWidth="15"
                  strokeLinecap="round"
                  fill="none"
                />
                <circle cx="292" cy="268" r="7" fill={skinColor} />
              </g>
            ) : (
              /* Focus / Page turn: hands resting gently on desk notebook */
              <g>
                <path
                  d="M225,244 Q236,264 256,268"
                  stroke={sweaterColor}
                  strokeWidth="15"
                  strokeLinecap="round"
                  fill="none"
                />
                <path
                  d="M335,244 Q324,264 302,268"
                  stroke={sweaterColor}
                  strokeWidth="15"
                  strokeLinecap="round"
                  fill="none"
                />
                <circle cx="257" cy="268" r="7" fill={skinColor} />
                <g className={isPageTurn ? '' : 'cs-pen-write'}>
                  <circle cx="301" cy="268" r="7" fill={skinColor} />
                  {/* Fountain pen */}
                  <line
                    x1="295"
                    y1="274"
                    x2="313"
                    y2="256"
                    stroke={palette.accent}
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                </g>
              </g>
            )}
          </g>
        </g>
      </g>

      {/* Wooden Desk Foreground Layer */}
      <g mask="url(#cs-desk-mask)">
        {/* Desk shadow */}
        <ellipse cx="280" cy="276" rx="240" ry="18" fill="url(#cs-char-shadow)" />

        {/* Desk top surface */}
        <path d="M18,268 L542,268 L560,334 L0,334 Z" fill={deskWoodTop} />
        {/* Front desk edge */}
        <rect x="0" y="334" width="560" height="18" fill={deskWoodEdge} />
        {/* Warm lamp highlight on desk */}
        <ellipse
          cx="188"
          cy="296"
          rx="145"
          ry="24"
          fill="#ffdca8"
          className="transition-opacity duration-700"
          style={{ opacity: lampLit ? 0.16 : 0 }}
        />

        {/* Small Desk Plant (Left side) */}
        <g transform="translate(86, 238)">
          <path d="M-12,18 L12,18 L9,36 L-9,36 Z" fill="#d9cfc1" />
          <g className="cs-sway-slow">
            <path d="M0,18 Q-12,2 -18,10 Q-10,20 0,18 Z" fill="#5e8768" />
            <path d="M0,18 Q12,0 19,9 Q11,19 0,18 Z" fill="#6b9675" />
            <path d="M0,18 Q0,-4 4,-8 Q7,6 0,18 Z" fill="#7aa684" />
          </g>
        </g>

        {/* Desk Lamp Light Cone (non-interactive) */}
        {lampLit && (
          <polygon
            points="155,226 178,224 220,290 142,290"
            fill="#ffdca6"
            opacity="0.14"
            className="pointer-events-none"
          />
        )}

        {/* Brass Desk Lamp (Interactive toggle!) */}
        <g
          role="button"
          tabIndex={0}
          aria-label={lampLit ? '关闭书桌台灯' : '打开书桌台灯'}
          onClick={onLampClick}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onLampClick();
            }
          }}
          className="cursor-pointer pointer-events-auto focus:outline-none"
          transform="translate(132, 198)"
        >
          <title>{lampLit ? '点击关闭台灯' : '点击打开台灯'}</title>
          {/* Base & arm */}
          <ellipse cx="14" cy="78" rx="18" ry="5" fill="#7a6248" />
          <path
            d="M14,76 L8,34 L28,16"
            stroke="#9c7e5a"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          {/* Lamp shade */}
          <path d="M18,14 L42,8 L48,26 L20,28 Z" fill={palette.accent} />
          {/* Bulb glow */}
          <circle
            cx="35"
            cy="27"
            r="6"
            fill={lampLit ? '#ffe7b3' : '#8a7e72'}
            className="transition-colors duration-500"
          />
        </g>

        {/* Open Notebook on Desk (Click triggers page turn / chat) */}
        <g
          role="button"
          tabIndex={0}
          aria-label="翻一页笔记"
          onClick={onNotebookClick}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onNotebookClick();
            }
          }}
          className="cursor-pointer pointer-events-auto focus:outline-none"
          transform="translate(230, 266)"
        >
          <title>翻一页笔记</title>
          {/* Cover shadow */}
          <rect x="-2" y="2" width="104" height="32" rx="4" fill="#2c241e" opacity="0.28" />
          {/* Left & right open pages */}
          <path d="M2,2 L50,4 L50,30 L2,28 Z" fill="#f6f0e4" />
          <path d="M50,4 L98,2 L98,28 L50,30 Z" fill="#ede5d6" />
          <line x1="50" y1="4" x2="50" y2="30" stroke="#c8bda8" strokeWidth="1.5" />
          {/* Handwritten text lines */}
          <g stroke="#9b8f7c" strokeWidth="1.2" strokeLinecap="round" opacity="0.55">
            <line x1="10" y1="10" x2="40" y2="11" />
            <line x1="10" y1="16" x2="36" y2="17" />
            <line x1="10" y1="22" x2="42" y2="23" />
            <line x1="58" y1="11" x2="88" y2="10" />
            <line x1="58" y1="17" x2="82" y2="16" />
          </g>
          {/* Animated turning page */}
          {isPageTurn && (
            <path
              d="M50,4 L96,2 L96,27 L50,30 Z"
              fill="#fbf7ef"
              className="cs-page-flip"
            />
          )}
        </g>

        {/* Desk Ceramic Mug (visible when not held in break pose) */}
        {!isBreak && (
          <g transform="translate(384, 254)">
            <rect
              x="0"
              y="8"
              width="24"
              height="24"
              rx="5"
              fill="#efe7da"
              stroke={palette.accent}
              strokeWidth="1.4"
            />
            <path
              d="M24,14 C31,14 31,25 24,25"
              stroke="#efe7da"
              strokeWidth="2.6"
              fill="none"
            />
            <path
              d="M8,4 Q5,-4 9,-10"
              stroke="#ffffff"
              strokeOpacity="0.45"
              strokeWidth="1.6"
              strokeLinecap="round"
              fill="none"
              className="cs-steam"
            />
            <path
              d="M16,5 Q19,-3 15,-9"
              stroke="#ffffff"
              strokeOpacity="0.4"
              strokeWidth="1.6"
              strokeLinecap="round"
              fill="none"
              className="cs-steam"
              style={{ animationDelay: '1.6s' }}
            />
          </g>
        )}

        {/* Stacked books on far right */}
        <g transform="translate(432, 266)">
          <rect x="0" y="6" width="54" height="10" rx="2" fill="#5e6b62" />
          <rect x="4" y="-3" width="46" height="9" rx="2" fill={palette.accent} opacity="0.85" />
        </g>
      </g>
    </svg>
  );
}
