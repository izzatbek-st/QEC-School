import React, { useEffect, useRef, useContext, useId } from 'react';
import { useSnow } from '../context/snowStore';
import { ThemeContext } from '../context/ThemeContext';

function createFlake(width, height, randomY = false) {
  const depth = Math.random(); // 0 = far/tiny, 1 = near/bigger
  const radius = 0.75 + depth * 2.15;
  const terminalSpeed = 18 + depth * 46 + Math.random() * 10;
  return {
    x: Math.random() * width,
    y: randomY ? Math.random() * height : -radius - Math.random() * 40,
    radius,
    vx: (Math.random() - 0.5) * 8,
    vy: terminalSpeed * (0.35 + Math.random() * 0.35),
    terminalSpeed,
    driftX: (Math.random() - 0.5) * 10,
    swayAmp: 6 + depth * 18,
    swaySpeed: 0.4 + Math.random() * 0.9,
    phase: Math.random() * Math.PI * 2,
    opacity: 0.28 + depth * 0.62,
    depth,
    angle: Math.random() * Math.PI * 2,
    angularVelocity: (Math.random() - 0.5) * 1.2,
    crystal: depth > 0.62 && Math.random() > 0.72,
  };
}

const SnowEffect = () => {
  const { snowEnabled } = useSnow();
  const { theme } = useContext(ThemeContext);
  const canvasRef = useRef(null);
  const uid = useId().replace(/:/g, '');
  const isDark = theme === 'dark';

  useEffect(() => {
    if (!snowEnabled) return undefined;
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let flakes = [];
    let rafId = 0;
    let lastTime = performance.now();
    let elapsed = 0;
    let paused = document.hidden;
    const pointer = { x: 0, y: 0, vx: 0, vy: 0, active: false, lastX: 0, lastY: 0, lastTime: 0 };

    const calcFlakeCount = (w, h) => {
      const area = w * h;
      return Math.max(38, Math.min(135, Math.round(area / 14500)));
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const target = calcFlakeCount(width, height);
      if (flakes.length < target) {
        while (flakes.length < target) {
          flakes.push(createFlake(width, height, true));
        }
      } else if (flakes.length > target) {
        flakes.length = target;
      }
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < flakes.length; i += 1) {
        const f = flakes[i];
        const swayX = prefersReducedMotion
          ? 0
          : Math.sin(elapsed * f.swaySpeed + f.phase) * f.swayAmp;
        const drawX = ((f.x + swayX) % width + width) % width;
        const drawY = f.y;

        if (isDark) {
          // Soft subtle glow for closer flakes in dark mode
          if (f.depth > 0.72) {
            const grad = ctx.createRadialGradient(
              drawX,
              drawY,
              0,
              drawX,
              drawY,
              f.radius * 2.1
            );
            grad.addColorStop(0, `rgba(255, 255, 255, ${f.opacity})`);
            grad.addColorStop(0.5, `rgba(226, 238, 255, ${f.opacity * 0.35})`);
            grad.addColorStop(1, 'rgba(226, 238, 255, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(drawX, drawY, f.radius * 2.1, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle =
              f.depth > 0.35
                ? `rgba(248, 251, 255, ${f.opacity})`
                : `rgba(220, 232, 248, ${f.opacity * 0.85})`;
            ctx.beginPath();
            ctx.arc(drawX, drawY, f.radius, 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          // Crisp frosted blue-white flakes so they show clearly on light backgrounds
          ctx.fillStyle = `rgba(125, 162, 206, ${f.opacity * 0.48})`;
          ctx.beginPath();
          ctx.arc(drawX, drawY, f.radius + 0.55, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, f.opacity + 0.15)})`;
          ctx.beginPath();
          ctx.arc(drawX, drawY, f.radius * 0.82, 0, Math.PI * 2);
          ctx.fill();
        }

        if (f.crystal && f.radius > 1.8) {
          ctx.save();
          ctx.translate(drawX, drawY);
          ctx.rotate(f.angle);
          ctx.strokeStyle = isDark
            ? `rgba(238, 246, 255, ${f.opacity * 0.62})`
            : `rgba(133, 168, 205, ${f.opacity * 0.5})`;
          ctx.lineWidth = 0.55;
          ctx.beginPath();
          for (let arm = 0; arm < 6; arm += 1) {
            const angle = (arm * Math.PI) / 3;
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(angle) * f.radius * 1.7, Math.sin(angle) * f.radius * 1.7);
          }
          ctx.stroke();
          ctx.restore();
        }
      }
    };

    const tick = (now) => {
      if (paused) return;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      const gust = Math.sin(elapsed * 0.18) * 7 + Math.sin(elapsed * 0.57) * 3;
      pointer.vx *= Math.exp(-4.5 * dt);
      pointer.vy *= Math.exp(-4.5 * dt);

      for (let i = 0; i < flakes.length; i += 1) {
        const f = flakes[i];

        // Gravity plus drag toward the flake's terminal velocity.
        const gravity = 30 + f.depth * 34;
        f.vy += gravity * dt;
        f.vy += (f.terminalSpeed - f.vy) * (1 - Math.exp(-(1.15 + f.depth * 0.7) * dt));

        const turbulence =
          Math.sin(elapsed * f.swaySpeed * 1.7 + f.phase) * (2.5 + f.depth * 5);
        const windForce =
          (gust + f.driftX + turbulence) * (0.34 + f.depth * 0.66);
        f.vx += (windForce - f.vx) * (1 - Math.exp(-1.8 * dt));

        // Moving the pointer creates a local gust and gently pushes nearby flakes.
        if (pointer.active) {
          const dx = f.x - pointer.x;
          const dy = f.y - pointer.y;
          const distanceSquared = dx * dx + dy * dy;
          const influenceRadius = 130 + f.radius * 18;
          if (distanceSquared < influenceRadius * influenceRadius) {
            const distance = Math.sqrt(distanceSquared) || 1;
            const influence = 1 - distance / influenceRadius;
            const falloff = influence * influence * 115;
            f.vx += (pointer.vx + dx / distance * 18) * falloff * dt;
            f.vy += (pointer.vy + dy / distance * 7) * falloff * dt;
          }
        }

        f.vx = Math.max(-70, Math.min(70, f.vx));
        f.vy = Math.max(-12, Math.min(f.terminalSpeed * 1.18, f.vy));
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.angle += f.angularVelocity * dt;

        if (f.y > height + 12) {
          flakes[i] = createFlake(width, height, false);
        } else if (f.x > width + 24) {
          f.x = -12;
        } else if (f.x < -24) {
          f.x = width + 12;
        }
      }

      draw();
      rafId = requestAnimationFrame(tick);
    };

    const handleVisibility = () => {
      paused = document.hidden;
      if (!paused && !prefersReducedMotion) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      } else {
        cancelAnimationFrame(rafId);
      }
    };

    const handlePointerMove = (event) => {
      const now = performance.now();
      const elapsedMs = pointer.lastTime ? Math.min(48, now - pointer.lastTime) : 16;
      if (pointer.lastTime) {
        pointer.vx = ((event.clientX - pointer.lastX) / elapsedMs) * 1000;
        pointer.vy = ((event.clientY - pointer.lastY) / elapsedMs) * 1000;
      }
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.lastX = event.clientX;
      pointer.lastY = event.clientY;
      pointer.lastTime = now;
      pointer.active = true;
    };

    const handlePointerLeave = () => {
      pointer.active = false;
    };

    resize();
    draw();

    if (!prefersReducedMotion) {
      rafId = requestAnimationFrame(tick);
    }

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', handlePointerLeave);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      document.documentElement.removeEventListener('pointerleave', handlePointerLeave);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [snowEnabled, isDark]);

  if (!snowEnabled) return null;

  const backGradId = `snow-back-${uid}`;
  const frontGradId = `snow-front-${uid}`;
  const shadowGradId = `snow-shade-${uid}`;
  const ridgeShadowId = `snow-ridge-${uid}`;
  const grainFilterId = `snow-grain-${uid}`;
  const clipId = `snow-clip-${uid}`;

  return (
    <>
      {/* Bottom accumulated snow drifts */}
      <div
        className="snow-ground-layer fixed bottom-0 left-0 right-0 pointer-events-none z-[25] overflow-hidden select-none"
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 1440 112"
          preserveAspectRatio="none"
          className="snow-ground-svg block w-full h-[clamp(34px,5.2vw,74px)]"
        >
          <defs>
            <linearGradient id={backGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={isDark ? '#eef3f9' : '#f4f8fc'} />
              <stop offset="100%" stopColor={isDark ? '#cfd9e6' : '#dce7f3'} />
            </linearGradient>

            <linearGradient id={frontGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="42%" stopColor={isDark ? '#f1f5f9' : '#f8fbff'} />
              <stop offset="100%" stopColor={isDark ? '#d8e2ee' : '#e2ebf5'} />
            </linearGradient>

            <linearGradient id={shadowGradId} x1="0.15" y1="0" x2="0.85" y2="1">
              <stop offset="0%" stopColor="#b8c7da" stopOpacity="0" />
              <stop offset="50%" stopColor="#b8c7da" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#9fb3cc" stopOpacity="0.06" />
            </linearGradient>

            <linearGradient id={ridgeShadowId} x1="0" y1="0" x2="1" y2="0.3">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
              <stop offset="35%" stopColor="#e2eaf4" stopOpacity="0.45" />
              <stop offset="70%" stopColor="#c9d7e7" stopOpacity="0.3" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0.85" />
            </linearGradient>

            <filter id={grainFilterId} x="0%" y="0%" width="100%" height="100%">
              <feTurbulence
                type="fractalNoise"
                baseFrequency="0.9"
                numOctaves="2"
                seed="7"
                result="noise"
              />
              <feColorMatrix
                type="matrix"
                values="0 0 0 0 0.72  0 0 0 0 0.78  0 0 0 0 0.87  0 0 0 0.14 0"
                in="noise"
                result="tintedNoise"
              />
            </filter>

            <clipPath id={clipId}>
              <path d="M0,48 C95,24 195,28 295,62 C395,94 520,88 640,86 C755,84 855,94 970,74 C1065,58 1125,36 1215,38 C1285,40 1320,60 1365,58 C1400,56 1425,46 1440,42 L1440,112 L0,112 Z" />
            </clipPath>
          </defs>

          {/* Back snowbank ridge */}
          <path
            d="M0,62 C110,48 220,30 330,48 C430,64 560,78 700,72 C840,66 960,82 1085,54 C1185,32 1265,24 1345,42 C1390,52 1420,56 1440,54 L1440,112 L0,112 Z"
            fill={`url(#${backGradId})`}
            stroke={isDark ? 'none' : 'rgba(148, 163, 184, 0.28)'}
            strokeWidth={isDark ? 0 : 1}
          />

          {/* Main foreground billowing snow drift */}
          <path
            d="M0,48 C95,24 195,28 295,62 C395,94 520,88 640,86 C755,84 855,94 970,74 C1065,58 1125,36 1215,38 C1285,40 1320,60 1365,58 C1400,56 1425,46 1440,42 L1440,112 L0,112 Z"
            fill={`url(#${frontGradId})`}
            stroke={isDark ? 'none' : 'rgba(148, 163, 184, 0.35)'}
            strokeWidth={isDark ? 0 : 1.2}
          />

          {/* Soft sculptural slope shadows */}
          <g clipPath={`url(#${clipId})`}>
            <path
              d="M90,26 C185,30 275,66 365,112 L45,112 C62,72 78,44 90,26 Z"
              fill={`url(#${shadowGradId})`}
              opacity="0.7"
            />
            <path
              d="M1120,40 C1210,38 1280,68 1340,112 L1010,112 C1045,76 1085,50 1120,40 Z"
              fill={`url(#${shadowGradId})`}
              opacity="0.78"
            />
            <path
              d="M1260,48 C1325,42 1385,56 1440,48 L1440,112 L1235,112 Z"
              fill={`url(#${ridgeShadowId})`}
              opacity="0.45"
            />
            {/* Powdery grain texture */}
            <rect
              x="0"
              y="0"
              width="1440"
              height="112"
              filter={`url(#${grainFilterId})`}
            />
          </g>

          {/* Subtle top specular rim highlight */}
          <path
            d="M0,48 C95,24 195,28 295,62 C395,94 520,88 640,86 C755,84 855,94 970,74 C1065,58 1125,36 1215,38 C1285,40 1320,60 1365,58 C1400,56 1425,46 1440,42"
            fill="none"
            stroke="rgba(255, 255, 255, 0.85)"
            strokeWidth="1.5"
          />
        </svg>
      </div>

      {/* Falling snowflakes canvas */}
      <canvas
        ref={canvasRef}
        className="snow-canvas fixed inset-0 pointer-events-none z-[35]"
        aria-hidden="true"
      />
    </>
  );
};

export default SnowEffect;
