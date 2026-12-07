import type { BuiltinBackgroundId } from '../types';

interface AmbientScenesProps {
  sceneId: Exclude<BuiltinBackgroundId, 'none'>;
  accentColor: string;
}

function parallaxStyle(depth: number) {
  return {
    transform: `translate3d(calc(var(--cs-px, 0) * ${depth}px), calc(var(--cs-py, 0) * ${depth}px), 0)`,
    willChange: 'transform',
  } as const;
}

export function AmbientScenes({ sceneId, accentColor }: AmbientScenesProps) {
  if (sceneId === 'misty-hills') {
    return (
      <svg
        viewBox="0 0 1600 1000"
        preserveAspectRatio="xMidYMid slice"
        className="w-full h-full"
      >
        <defs>
          <linearGradient id="imh-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#d9ceba" stopOpacity="0.82" />
            <stop offset="55%" stopColor="#ece4d3" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#f7f4ec" stopOpacity="0.08" />
          </linearGradient>
          <radialGradient id="imh-sun" cx="74%" cy="22%" r="36%">
            <stop offset="0%" stopColor={accentColor} stopOpacity="0.5" />
            <stop offset="55%" stopColor="#e4cfa8" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#e4cfa8" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="1600" height="1000" fill="url(#imh-sky)" />

        <g style={parallaxStyle(8)}>
          <rect width="1600" height="1000" fill="url(#imh-sun)" />
          <circle cx="1185" cy="225" r="58" fill="#efd8b3" fillOpacity="0.52" />
          <g stroke="#6c6150" strokeOpacity="0.32" strokeWidth="2.2" fill="none" strokeLinecap="round">
            <path d="M980,260 Q992,248 1004,260 Q1016,248 1028,260" />
            <path d="M1045,288 Q1054,279 1063,288 Q1072,279 1081,288" />
          </g>
        </g>

        <g style={parallaxStyle(14)}>
          <path
            d="M-60,515 C220,425 460,480 730,415 C1000,350 1260,465 1660,385 L1660,1060 L-60,1060 Z"
            fill="#9b8e77"
            fillOpacity="0.28"
          />
        </g>

        <g className="cs-mist-drift">
          <ellipse cx="520" cy="595" rx="560" ry="44" fill="#fcfaf4" fillOpacity="0.36" />
          <ellipse cx="1140" cy="645" rx="520" ry="38" fill="#fcfaf4" fillOpacity="0.3" />
        </g>

        <g style={parallaxStyle(24)}>
          <path
            d="M-60,640 C280,570 530,655 860,585 C1150,520 1370,610 1660,555 L1660,1060 L-60,1060 Z"
            fill="#7b6d57"
            fillOpacity="0.36"
          />
        </g>

        <g style={parallaxStyle(36)}>
          <path
            d="M-60,775 C260,720 580,805 940,745 C1240,695 1440,765 1660,730 L1660,1060 L-60,1060 Z"
            fill="#5b5141"
            fillOpacity="0.44"
          />
          <path
            d="M-60,880 C380,840 790,900 1660,850 L1660,1060 L-60,1060 Z"
            fill="#433b2e"
            fillOpacity="0.42"
          />
        </g>
      </svg>
    );
  }

  if (sceneId === 'window-rain') {
    const streaks = [
      { x: 160, y: 120, delay: '0s', dur: '3.4s' },
      { x: 310, y: 240, delay: '0.8s', dur: '4.1s' },
      { x: 440, y: 90, delay: '1.5s', dur: '3.6s' },
      { x: 640, y: 180, delay: '0.4s', dur: '4.4s' },
      { x: 820, y: 70, delay: '1.9s', dur: '3.5s' },
      { x: 990, y: 220, delay: '1.1s', dur: '4.0s' },
      { x: 1180, y: 140, delay: '2.3s', dur: '3.7s' },
      { x: 1360, y: 190, delay: '0.6s', dur: '4.3s' },
      { x: 240, y: 490, delay: '1.3s', dur: '3.9s' },
      { x: 740, y: 520, delay: '2.1s', dur: '3.5s' },
      { x: 1090, y: 480, delay: '0.9s', dur: '4.2s' },
      { x: 1430, y: 510, delay: '1.7s', dur: '3.8s' },
    ];

    return (
      <svg
        viewBox="0 0 1600 1000"
        preserveAspectRatio="xMidYMid slice"
        className="w-full h-full"
      >
        <defs>
          <linearGradient id="iwr-bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#94abbd" stopOpacity="0.54" />
            <stop offset="55%" stopColor="#bdccd8" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#e4eaee" stopOpacity="0.14" />
          </linearGradient>
          <radialGradient id="iwr-bokeh1" cx="22%" cy="68%" r="20%">
            <stop offset="0%" stopColor="#e7be84" stopOpacity="0.46" />
            <stop offset="100%" stopColor="#e7be84" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="iwr-bokeh2" cx="80%" cy="54%" r="17%">
            <stop offset="0%" stopColor="#9cc3e0" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#9cc3e0" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="1600" height="1000" fill="url(#iwr-bg)" />

        <g style={parallaxStyle(12)}>
          <rect width="1600" height="1000" fill="url(#iwr-bokeh1)" />
          <rect width="1600" height="1000" fill="url(#iwr-bokeh2)" />
          <circle cx="380" cy="610" r="46" fill="#edd0a4" fillOpacity="0.22" />
          <circle cx="1220" cy="660" r="54" fill="#a8cce4" fillOpacity="0.2" />
        </g>

        <g style={parallaxStyle(22)}>
          {streaks.map((s, idx) => (
            <line
              key={idx}
              x1={s.x}
              y1={s.y}
              x2={s.x - 28}
              y2={s.y + 130}
              stroke="#5c768a"
              strokeOpacity="0.32"
              strokeWidth="2"
              strokeLinecap="round"
              className="cs-rain-streak"
              style={{ animationDelay: s.delay, animationDuration: s.dur }}
            />
          ))}
        </g>

        <g
          style={parallaxStyle(34)}
          stroke="#5c7080"
          strokeOpacity="0.24"
          strokeWidth="22"
        >
          <line x1="500" y1="-40" x2="500" y2="1040" />
          <line x1="1100" y1="-40" x2="1100" y2="1040" />
          <line x1="-40" y1="430" x2="1640" y2="430" />
        </g>
      </svg>
    );
  }

  if (sceneId === 'bamboo-courtyard') {
    return (
      <svg
        viewBox="0 0 1600 1000"
        preserveAspectRatio="xMidYMid slice"
        className="w-full h-full"
      >
        <defs>
          <linearGradient id="ibc-bg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#bed5bd" stopOpacity="0.64" />
            <stop offset="100%" stopColor="#edf2ec" stopOpacity="0.14" />
          </linearGradient>
          <radialGradient id="ibc-moon" cx="76%" cy="24%" r="34%">
            <stop offset="0%" stopColor="#fbfdf9" stopOpacity="0.82" />
            <stop offset="55%" stopColor="#d7e8d4" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#d7e8d4" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="1600" height="1000" fill="url(#ibc-bg)" />

        <g style={parallaxStyle(10)}>
          <rect width="1600" height="1000" fill="url(#ibc-moon)" />
          <circle cx="1215" cy="240" r="142" fill="#ffffff" fillOpacity="0.38" />
        </g>

        <g
          style={parallaxStyle(18)}
          stroke="#4d6d55"
          strokeOpacity="0.2"
          strokeLinecap="round"
          fill="none"
        >
          <path d="M1260,1040 Q1278,640 1245,220" strokeWidth="7" />
          <path d="M235,1040 Q220,680 250,260" strokeWidth="6" />
        </g>

        <g style={parallaxStyle(30)}>
          <g className="cs-sway-slow">
            <g stroke="#3b5a44" strokeOpacity="0.34" strokeLinecap="round" fill="none">
              <path d="M1370,1040 Q1355,620 1385,70" strokeWidth="14" />
              <path d="M1465,1040 Q1485,580 1450,150" strokeWidth="10" />
              <path d="M155,1040 Q178,630 142,160" strokeWidth="9" />
            </g>
            <g fill="#3b5a44" fillOpacity="0.28">
              <ellipse cx="1310" cy="300" rx="64" ry="11" transform="rotate(-24 1310 300)" />
              <ellipse cx="1290" cy="340" rx="52" ry="9" transform="rotate(-12 1290 340)" />
              <ellipse cx="1430" cy="245" rx="58" ry="10" transform="rotate(22 1430 245)" />
              <ellipse cx="1400" cy="480" rx="66" ry="11" transform="rotate(-28 1400 480)" />
              <ellipse cx="215" cy="350" rx="54" ry="10" transform="rotate(20 215 350)" />
              <ellipse cx="235" cy="390" rx="44" ry="8" transform="rotate(8 235 390)" />
            </g>
          </g>
        </g>
      </svg>
    );
  }

  if (sceneId === 'sakura-dusk') {
    return (
      <svg
        viewBox="0 0 1600 1000"
        preserveAspectRatio="xMidYMid slice"
        className="w-full h-full"
      >
        <defs>
          <linearGradient id="isd-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5b4460" stopOpacity="0.82" />
            <stop offset="52%" stopColor="#b97f85" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#eecab0" stopOpacity="0.28" />
          </linearGradient>
          <radialGradient id="isd-sun" cx="70%" cy="42%" r="36%">
            <stop offset="0%" stopColor="#ffe5be" stopOpacity="0.64" />
            <stop offset="55%" stopColor={accentColor} stopOpacity="0.22" />
            <stop offset="100%" stopColor="#ffe5be" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="1600" height="1000" fill="url(#isd-sky)" />

        <g style={parallaxStyle(8)}>
          <rect width="1600" height="1000" fill="url(#isd-sun)" />
          <circle cx="1120" cy="420" r="88" fill="#ffe8c8" fillOpacity="0.48" />
        </g>

        <g style={parallaxStyle(16)}>
          <path
            d="M-60,695 C320,625 740,725 1660,645 L1660,1060 L-60,1060 Z"
            fill="#483546"
            fillOpacity="0.44"
          />
          <path
            d="M-60,810 C420,760 940,840 1660,785 L1660,1060 L-60,1060 Z"
            fill="#322331"
            fillOpacity="0.52"
          />
        </g>

        <g style={parallaxStyle(28)}>
          <g className="cs-sway-slow">
            <path
              d="M-30,175 Q250,205 510,120"
              stroke="#3b2835"
              strokeWidth="16"
              strokeLinecap="round"
              fill="none"
              opacity="0.72"
            />
            <path
              d="M210,175 Q310,235 425,220"
              stroke="#3b2835"
              strokeWidth="9"
              strokeLinecap="round"
              fill="none"
              opacity="0.66"
            />
            <g fill="#f6c4cf" fillOpacity="0.7">
              <circle cx="135" cy="180" r="46" />
              <circle cx="220" cy="145" r="56" />
              <circle cx="315" cy="175" r="44" />
              <circle cx="405" cy="135" r="40" />
              <circle cx="485" cy="118" r="34" />
              <circle cx="385" cy="222" r="32" />
            </g>
          </g>
        </g>
      </svg>
    );
  }

  if (sceneId === 'hearth-cabin') {
    return (
      <svg
        viewBox="0 0 1600 1000"
        preserveAspectRatio="xMidYMid slice"
        className="w-full h-full"
      >
        <defs>
          <linearGradient id="ihc-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#182233" stopOpacity="0.92" />
            <stop offset="65%" stopColor="#2c3a52" stopOpacity="0.64" />
            <stop offset="100%" stopColor="#424e63" stopOpacity="0.32" />
          </linearGradient>
          <radialGradient id="ihc-hearth" cx="50%" cy="92%" r="48%">
            <stop offset="0%" stopColor="#f49e4b" stopOpacity="0.56" />
            <stop offset="50%" stopColor="#c76832" stopOpacity="0.2" />
            <stop offset="100%" stopColor="#c76832" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="1600" height="1000" fill="url(#ihc-sky)" />

        <g style={parallaxStyle(10)}>
          <circle cx="1220" cy="210" r="44" fill="#e6eef8" fillOpacity="0.34" />
          <path
            d="M-60,720 C360,655 780,735 1660,675 L1660,1060 L-60,1060 Z"
            fill="#d0dae6"
            fillOpacity="0.28"
          />
        </g>

        <g style={parallaxStyle(18)} fill="#1d2838" fillOpacity="0.56">
          <polygon points="340,710 385,540 430,710" />
          <polygon points="410,720 465,510 520,720" />
          <polygon points="1080,715 1135,515 1190,715" />
          <polygon points="1165,710 1215,555 1265,710" />
        </g>

        <g
          style={parallaxStyle(28)}
          stroke="#3b291d"
          strokeOpacity="0.48"
          strokeWidth="28"
          fill="none"
        >
          <rect x="240" y="70" width="1120" height="750" rx="18" />
          <line x1="800" y1="70" x2="800" y2="820" />
          <line x1="240" y1="440" x2="1360" y2="440" />
        </g>

        <rect width="1600" height="1000" fill="url(#ihc-hearth)" />
      </svg>
    );
  }

  const stars = [
    { cx: 520, cy: 140, r: 2.5, delay: '0s' },
    { cx: 680, cy: 220, r: 2, delay: '1.1s' },
    { cx: 890, cy: 115, r: 3, delay: '2.2s' },
    { cx: 1110, cy: 190, r: 2, delay: '0.6s' },
    { cx: 1320, cy: 130, r: 2.5, delay: '1.8s' },
    { cx: 1440, cy: 260, r: 2, delay: '2.8s' },
    { cx: 420, cy: 310, r: 2, delay: '1.4s' },
    { cx: 1010, cy: 285, r: 2.4, delay: '0.3s' },
    { cx: 180, cy: 140, r: 1.8, delay: '2.4s' },
    { cx: 760, cy: 360, r: 1.8, delay: '0.9s' },
  ];

  return (
    <svg
      viewBox="0 0 1600 1000"
      preserveAspectRatio="xMidYMid slice"
      className="w-full h-full"
    >
      <defs>
        <linearGradient id="ish-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#161f2f" stopOpacity="0.88" />
          <stop offset="65%" stopColor="#243146" stopOpacity="0.58" />
          <stop offset="100%" stopColor="#354054" stopOpacity="0.26" />
        </linearGradient>
        <radialGradient id="ish-lantern" cx="76%" cy="74%" r="32%">
          <stop offset="0%" stopColor="#e0a965" stopOpacity="0.46" />
          <stop offset="100%" stopColor="#e0a965" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect width="1600" height="1000" fill="url(#ish-sky)" />

      <g style={parallaxStyle(8)}>
        <circle cx="280" cy="210" r="52" fill="#e2eaf6" fillOpacity="0.34" />
        <circle cx="300" cy="198" r="46" fill="#182233" fillOpacity="0.92" />
        <g fill="#eef4fc">
          {stars.map((st, idx) => (
            <circle
              key={idx}
              cx={st.cx}
              cy={st.cy}
              r={st.r}
              className="cs-star-twinkle"
              style={{ animationDelay: st.delay }}
            />
          ))}
        </g>
      </g>

      <g style={parallaxStyle(18)}>
        <rect width="1600" height="1000" fill="url(#ish-lantern)" />
        <path
          d="M-60,740 C340,680 640,775 980,715 C1260,670 1440,725 1660,695 L1660,1060 L-60,1060 Z"
          fill="#111722"
          fillOpacity="0.56"
        />
      </g>

      <g style={parallaxStyle(30)}>
        <path
          d="M-60,840 C380,800 840,860 1660,810 L1660,1060 L-60,1060 Z"
          fill="#0c1018"
          fillOpacity="0.62"
        />
      </g>
    </svg>
  );
}
