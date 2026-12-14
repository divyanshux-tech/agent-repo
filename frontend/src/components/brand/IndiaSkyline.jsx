import React from 'react';
import { motion } from 'framer-motion';

/**
 * IndiaSkyline — layered SVG silhouette of Indian landmarks.
 *   far : Himalayan range
 *   mid : Qutub Minar · India Gate · Lotus Temple · Taj Mahal · Hawa Mahal · Gateway of India · Gopuram
 *   near: palms, ground line
 * Each layer can be shifted independently (pass motion values) for parallax.
 */
const Mountains = ({ fill }) => (
  <path
    fill={fill}
    d="M0 170 L60 140 L110 152 L170 104 L215 128 L260 92 L300 120 L350 86 L410 132 L470 110 L540 140 L600 100 L650 126 L700 76 L752 118 L800 96 L860 130 L920 90 L980 120 L1040 84 L1100 128 L1160 100 L1220 134 L1280 96 L1340 124 L1400 104 L1440 120 L1440 220 L0 220 Z"
  />
);

const Monuments = ({ fill, accent }) => (
  <g fill={fill}>
    {/* Qutub Minar */}
    <path d="M238 200 L243 58 L253 58 L258 200 Z" />
    <rect x="240" y="96" width="16" height="3" />
    <rect x="241" y="128" width="14" height="3" />
    <rect x="239" y="162" width="18" height="3" />
    <path d="M244 58 L248 46 L252 58 Z" />

    {/* India Gate */}
    <path fillRule="evenodd" d="M340 200 V120 H420 V200 Z M368 200 V158 A12 12 0 0 1 392 158 V200 Z" />
    <rect x="334" y="111" width="92" height="10" rx="1" />
    <rect x="352" y="101" width="56" height="10" />
    <ellipse cx="380" cy="99" rx="14" ry="5" />

    {/* Lotus Temple */}
    <path d="M470 200 Q488 160 506 150 Q516 168 520 200 Z" />
    <path d="M500 200 Q510 140 530 126 Q550 140 560 200 Z" />
    <path d="M540 200 Q544 168 554 150 Q572 160 590 200 Z" />
    <path d="M488 200 Q500 176 516 168 L520 200 Z" opacity="0.85" />

    {/* Taj Mahal */}
    <rect x="610" y="186" width="220" height="14" />
    <rect x="652" y="138" width="136" height="48" />
    <path fillRule="evenodd" d="M700 186 V160 A20 20 0 0 1 740 160 V186 Z" fill={accent} opacity="0.35" />
    <path d="M684 138 C676 104 698 86 720 78 C742 86 764 104 756 138 Z" />
    <rect x="718.5" y="62" width="3" height="18" />
    <circle cx="720" cy="61" r="2.6" />
    <path d="M660 138 C656 124 664 116 672 112 C680 116 688 124 684 138 Z" />
    <path d="M756 138 C752 124 760 116 768 112 C776 116 784 124 780 138 Z" />
    {/* minarets */}
    <rect x="620" y="104" width="7" height="82" />
    <path d="M617 104 C617 96 630 96 630 104 Z" />
    <rect x="813" y="104" width="7" height="82" />
    <path d="M810 104 C810 96 823 96 823 104 Z" />

    {/* Hawa Mahal */}
    <rect x="930" y="170" width="120" height="30" />
    <rect x="942" y="150" width="96" height="20" />
    <rect x="954" y="132" width="72" height="18" />
    <rect x="966" y="116" width="48" height="16" />
    <rect x="978" y="102" width="24" height="14" />
    {[940, 956, 972, 990, 1008, 1024, 1040].map((cx) => <circle key={cx} cx={cx} cy={170} r="5" />)}
    {[952, 968, 990, 1012, 1028].map((cx) => <circle key={cx} cx={cx} cy={150} r="4.5" />)}
    {[966, 990, 1014].map((cx) => <circle key={cx} cx={cx} cy={132} r="4" />)}
    <circle cx="990" cy="101" r="5" />

    {/* Gateway of India */}
    <path fillRule="evenodd" d="M1120 200 V132 H1222 V200 Z M1156 200 V160 A15 15 0 0 1 1186 160 V200 Z" />
    <rect x="1116" y="112" width="12" height="88" />
    <rect x="1214" y="112" width="12" height="88" />
    <ellipse cx="1122" cy="111" rx="8" ry="5" />
    <ellipse cx="1220" cy="111" rx="8" ry="5" />
    <rect x="1140" y="122" width="62" height="10" />
    <ellipse cx="1171" cy="121" rx="10" ry="4" />

    {/* Gopuram (South Indian temple tower) */}
    <path d="M1280 200 L1292 112 L1332 112 L1344 200 Z" />
    <rect x="1286" y="146" width="52" height="3" opacity="0.6" fill={accent} />
    <rect x="1290" y="126" width="44" height="3" opacity="0.6" fill={accent} />
    <path d="M1290 112 C1290 98 1334 98 1334 112 Z" />
    <rect x="1310" y="90" width="4" height="10" />
  </g>
);

const Palms = ({ fill }) => (
  <g fill={fill}>
    {/* left palm cluster */}
    <path d="M92 210 C96 170 100 140 112 112 L116 113 C106 142 102 172 100 210 Z" />
    <path d="M114 112 C96 98 76 100 60 112 C80 106 96 108 112 116 Z" />
    <path d="M114 112 C120 92 138 84 158 88 C140 94 128 102 118 116 Z" />
    <path d="M114 112 C100 90 102 76 110 64 C110 82 114 96 118 112 Z" />
    <path d="M114 112 C134 104 152 110 164 124 C148 116 134 114 118 116 Z" />
    <path d="M150 210 C152 184 156 166 164 148 L168 149 C162 168 158 186 158 210 Z" />
    <path d="M166 148 C154 138 140 140 130 148 C144 144 154 146 164 152 Z" />
    <path d="M166 148 C172 134 186 130 198 134 C184 138 176 144 168 152 Z" />
    {/* right palm */}
    <path d="M1398 210 C1394 176 1388 150 1376 126 L1372 128 C1382 152 1388 178 1390 210 Z" />
    <path d="M1374 126 C1392 114 1410 116 1424 128 C1406 122 1392 124 1376 130 Z" />
    <path d="M1374 126 C1366 108 1350 100 1332 104 C1348 110 1360 118 1370 130 Z" />
    <path d="M1374 126 C1384 104 1382 92 1374 80 C1376 98 1372 112 1370 126 Z" />
    {/* ground */}
    <rect x="0" y="200" width="1440" height="20" />
  </g>
);

export const IndiaSkyline = ({
  className,
  far = 'rgba(255,255,255,0.06)',
  mid = 'rgba(255,255,255,0.14)',
  near = 'rgba(5,8,26,0.9)',
  accent = '#FFB627',
  farStyle,
  midStyle,
  nearStyle,
  draw = false,
}) => (
  <div className={className} aria-hidden="true">
    <div className="relative h-full w-full">
      <motion.svg style={farStyle} viewBox="0 0 1440 220" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full">
        <Mountains fill={far} />
      </motion.svg>
      <motion.svg
        style={midStyle}
        viewBox="0 0 1440 220"
        preserveAspectRatio="xMidYMax slice"
        className="absolute inset-0 h-full w-full"
        initial={draw ? { opacity: 0, y: 30 } : false}
        animate={draw ? { opacity: 1, y: 0 } : undefined}
        transition={{ duration: 1.4, ease: [0.2, 0.8, 0.2, 1], delay: 0.3 }}
      >
        <Monuments fill={mid} accent={accent} />
      </motion.svg>
      <motion.svg style={nearStyle} viewBox="0 0 1440 220" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full">
        <Palms fill={near} />
      </motion.svg>
    </div>
  </div>
);

/** A plane that flies along a dashed arc — used on auth + landing heroes. */
export const FlightPath = ({ className, stroke = 'rgba(255,255,255,0.35)', planeColor = '#fff', duration = 9 }) => {
  const d = 'M -20 260 C 220 60, 520 20, 760 120 S 1180 240, 1460 40';
  return (
    <svg viewBox="0 0 1440 300" preserveAspectRatio="none" className={className} aria-hidden="true">
      <motion.path
        d={d}
        fill="none"
        stroke={stroke}
        strokeWidth="1.5"
        strokeDasharray="2 8"
        strokeLinecap="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 3, ease: 'easeInOut' }}
      />
      <g>
        <path d="M0 -5 L14 0 L0 5 L3 0 Z M2 -1 L-6 -9 L-3 -9 L8 -1 Z M2 1 L-6 9 L-3 9 L8 1 Z" fill={planeColor}>
          <animateMotion dur={`${duration}s`} repeatCount="indefinite" rotate="auto" path={d} />
        </path>
      </g>
    </svg>
  );
};
