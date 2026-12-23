import React, { useContext, useId } from 'react';
import { useSnow } from '../context/snowStore';
import { ThemeContext } from '../context/ThemeContext';

const SnowCap = ({ variant = 'card', topClass, className = '' }) => {
  const { snowEnabled } = useSnow();
  const { theme } = useContext(ThemeContext);
  const uid = useId().replace(/:/g, '');

  if (!snowEnabled) return null;

  const isDark = theme === 'dark';
  const isWide = variant === 'wide';

  const baseGradId = `cap-base-${uid}`;
  const shadeGradId = `cap-shade-${uid}`;
  const grainFilterId = `cap-grain-${uid}`;
  const clipId = `cap-clip-${uid}`;

  // Organic puffy snow pile silhouette matching the screenshot
  const pathD = isWide
    ? 'M6,56 C-2,44 6,28 38,24 C84,18 148,8 215,14 C272,19 322,26 378,18 C432,10 492,2 558,6 C622,10 676,22 722,18 C754,15 786,28 794,42 C798,50 792,58 776,56 C710,50 648,59 580,55 C510,50 442,60 374,55 C304,50 232,59 164,55 C98,51 34,60 6,56 Z'
    : 'M8,62 C-2,50 4,28 34,20 C72,10 124,14 168,20 C216,26 260,12 314,6 C362,1 412,12 436,28 C452,38 456,52 446,60 C432,68 400,58 358,60 C316,62 276,56 232,61 C188,66 146,56 102,61 C62,65 24,69 8,62 Z';

  const viewBox = isWide ? '0 0 800 64' : '0 0 456 70';
  const defaultTop = isWide ? '-top-6 sm:-top-7' : '-top-8';
  const positioning = isWide
    ? `absolute ${topClass || defaultTop} -left-1 -right-1 h-9 sm:h-11`
    : `absolute ${topClass || defaultTop} -left-2.5 -right-2.5 h-12`;

  return (
    <div
      className={`snow-cap-layer pointer-events-none select-none z-20 ${positioning} ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox={viewBox}
        preserveAspectRatio="none"
        className="w-full h-full block"
        style={{
          filter: isDark
            ? 'drop-shadow(0 5px 10px rgba(0, 0, 0, 0.36))'
            : 'drop-shadow(0 4px 8px rgba(100, 116, 139, 0.24))',
        }}
      >
        <defs>
          <linearGradient id={baseGradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="55%" stopColor={isDark ? '#f1f5f9' : '#f7faff'} />
            <stop offset="100%" stopColor={isDark ? '#dce5f0' : '#e2ebf5'} />
          </linearGradient>

          <linearGradient id={shadeGradId} x1="0" y1="0" x2="1" y2="0.8">
            <stop offset="0%" stopColor="#c5d3e3" stopOpacity="0.18" />
            <stop offset="45%" stopColor="#b8c7d9" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#dce5f0" stopOpacity="0.06" />
          </linearGradient>

          <filter id={grainFilterId} x="0%" y="0%" width="100%" height="100%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="1.05"
              numOctaves="2"
              seed="13"
            />
            <feColorMatrix
              type="matrix"
              values="0 0 0 0 0.72  0 0 0 0 0.78  0 0 0 0 0.87  0 0 0 0.14 0"
            />
          </filter>

          <clipPath id={clipId}>
            <path d={pathD} />
          </clipPath>
        </defs>

        <path
          d={pathD}
          fill={`url(#${baseGradId})`}
          stroke={isDark ? 'rgba(255, 255, 255, 0.4)' : 'rgba(148, 163, 184, 0.35)'}
          strokeWidth={isDark ? 0.8 : 1.1}
        />

        <g clipPath={`url(#${clipId})`}>
          {/* Sculpted inner snowbank shadow folds */}
          {isWide ? (
            <>
              <path
                d="M155,14 C235,28 295,48 345,64 L110,64 C122,42 138,24 155,14 Z"
                fill={`url(#${shadeGradId})`}
              />
              <path
                d="M475,10 C555,22 625,44 685,64 L430,64 C444,38 460,20 475,10 Z"
                fill={`url(#${shadeGradId})`}
              />
            </>
          ) : (
            <>
              <path
                d="M95,14 C145,28 190,46 225,70 L40,70 C55,44 74,24 95,14 Z"
                fill={`url(#${shadeGradId})`}
              />
              <path
                d="M275,10 C328,22 375,44 415,70 L235,70 C246,42 260,22 275,10 Z"
                fill={`url(#${shadeGradId})`}
              />
            </>
          )}

          {/* Subtle powdery grain */}
          <rect
            x="0"
            y="0"
            width={isWide ? 800 : 456}
            height={isWide ? 64 : 70}
            filter={`url(#${grainFilterId})`}
          />
        </g>
      </svg>
    </div>
  );
};

export default SnowCap;
