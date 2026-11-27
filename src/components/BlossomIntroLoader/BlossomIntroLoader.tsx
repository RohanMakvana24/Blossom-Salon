import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  BlossomVfxEngine,
  LOADER_TIMELINE,
  clamp01,
  computeLogoLayout,
  computeTimelineState,
  easeOutBack,
  easeOutCubic,
  smoothstep,
  type LogoLayout,
} from './blossom-loader-engine';
import './blossom-loader.css';

export interface BlossomIntroLoaderProps {
  /** Called slightly before veil finishes lifting so navbar & hero animate in seamlessly */
  onHandoff?: () => void;
  /** Called once the loader veil is completely finished and ready to unmount */
  onComplete?: () => void;
}

/**
 * Exact official BLOSSOM vector letterforms (viewBox 0 0 920 200) matching
 * src/assets/logo/logo-icon.tsx so the preloader wordmark is 100% on-brand.
 */
const LETTERS = [
  {
    id: 'B',
    cx: 72,
    fillRule: 'evenodd' as const,
    d: 'M24 36 C30 37 36 37 44 36 H76 C100 36 114 48 114 66 C114 81 103 92 86 96 C107 99 120 112 120 131 C120 152 103 166 74 166 H44 C36 165 30 165 24 166 C27 156 28 144 28 128 V74 C28 58 27 46 24 36 Z M47 46 V92 H70 C86 92 95 83 95 68 C95 54 86 46 69 46 H47 Z M47 102 V155 H72 C90 155 100 145 100 129 C100 112 89 102 69 102 H47 Z',
  },
  {
    id: 'L',
    cx: 180,
    d: 'M138 36 C145 37 153 37 161 36 C158 46 157 58 157 74 V154 H196 C208 154 217 151 224 145 L221 166 H138 C140 156 141 144 141 128 V74 C141 58 140 46 138 36 Z',
  },
  {
    id: 'O1',
    cx: 294,
    fillRule: 'evenodd' as const,
    d: 'M294 33 C332 33 358 61 358 101 C358 141 332 169 294 169 C256 169 230 141 230 101 C230 61 256 33 294 33 Z M294 43 C268 43 251 66 251 101 C251 136 268 159 294 159 C320 159 337 136 337 101 C337 66 320 43 294 43 Z',
  },
  {
    id: 'S1',
    cx: 412,
    d: 'M442 63 C436 49 425 43 411 43 C396 43 387 51 387 63 C387 75 397 82 417 91 C440 101 452 112 452 132 C452 154 434 169 407 169 C392 169 379 165 371 159 L376 136 C383 150 395 158 409 158 C425 158 435 149 435 136 C435 122 425 115 404 105 C382 95 371 84 371 66 C371 46 388 33 413 33 C427 33 439 37 447 42 L442 63 Z',
  },
  {
    id: 'S2',
    cx: 504,
    d: 'M534 63 C528 49 517 43 503 43 C488 43 479 51 479 63 C479 75 489 82 509 91 C532 101 544 112 544 132 C544 154 526 169 499 169 C484 169 471 165 463 159 L468 136 C475 150 487 158 501 158 C517 158 527 149 527 136 C527 122 517 115 496 105 C474 95 463 84 463 66 C463 46 480 33 505 33 C519 33 531 37 539 42 L534 63 Z',
  },
];

const LETTER_M_PATH =
  'M716 166 C720 155 723 141 726 120 L735 36 H752 L807 141 L861 36 H878 L888 120 C891 141 894 155 898 166 H875 C874 155 872 140 870 118 L864 64 L811 166 H800 L747 64 L741 118 C739 140 737 155 735 166 H716 Z';

export function BlossomIntroLoader({
  onHandoff,
  onComplete,
}: BlossomIntroLoaderProps) {
  const uid = useId().replace(/:/g, '');
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const backCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const frontCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Direct DOM refs for 60/120fps zero-re-render SVG choreography
  const orbGroupRef = useRef<SVGGElement | null>(null);
  const leftPetalRef = useRef<SVGPathElement | null>(null);
  const rightPetalRef = useRef<SVGPathElement | null>(null);
  const topBudRef = useRef<SVGPathElement | null>(null);
  const letterRefs = useRef<Array<SVGPathElement | null>>([]);
  const letterMRef = useRef<SVGPathElement | null>(null);
  const sheenGroupRef = useRef<SVGGElement | null>(null);
  const sheenGradRef = useRef<SVGLinearGradientElement | null>(null);
  const goldGroupRef = useRef<SVGGElement | null>(null);
  const goldGradRef = useRef<SVGRadialGradientElement | null>(null);

  const handoffFiredRef = useRef(false);
  const completedRef = useRef(false);
  const skippingRef = useRef(false);
  const skipStartRef = useRef(0);

  const [layout, setLayout] = useState<LogoLayout>(() =>
    computeLogoLayout(
      typeof window !== 'undefined' ? window.innerWidth : 1440,
      typeof window !== 'undefined' ? window.innerHeight : 900,
    ),
  );
  const layoutRef = useRef<LogoLayout>(layout);

  const triggerHandoff = useCallback(() => {
    if (handoffFiredRef.current) return;
    handoffFiredRef.current = true;
    document.documentElement.style.overflow = '';
    onHandoff?.();
  }, [onHandoff]);

  const triggerComplete = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    triggerHandoff();
    onComplete?.();
  }, [onComplete, triggerHandoff]);

  const handleSkip = useCallback(() => {
    if (skippingRef.current || completedRef.current) return;
    skippingRef.current = true;
    skipStartRef.current = performance.now();
    triggerHandoff();
  }, [triggerHandoff]);

  // Keep layout & high-DPI canvases synchronized with viewport resizing
  useEffect(() => {
    const syncSize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const next = computeLogoLayout(w, h);
      layoutRef.current = next;
      setLayout(next);

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      for (const canvas of [backCanvasRef.current, frontCanvasRef.current]) {
        if (!canvas) continue;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
    };

    syncSize();
    window.addEventListener('resize', syncSize);
    return () => window.removeEventListener('resize', syncSize);
  }, []);

  // Lock page scroll cleanly while the studio intro plays & support Escape to skip
  useEffect(() => {
    const prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleSkip();
    };
    window.addEventListener('keydown', onKey);

    return () => {
      document.documentElement.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [handleSkip]);

  // Master 60/120fps studio animation loop
  useEffect(() => {
    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;

    if (reducedMotion) {
      // Respect reduced motion: crisp static studio wordmark hold then soft fade
      if (orbGroupRef.current) {
        orbGroupRef.current.setAttribute('opacity', '1');
        orbGroupRef.current.setAttribute('transform', 'translate(0, 0)');
      }
      letterRefs.current.forEach((el) => {
        if (el) el.setAttribute('opacity', '1');
      });
      if (letterMRef.current) letterMRef.current.setAttribute('opacity', '1');

      const handoffTimer = window.setTimeout(() => {
        triggerHandoff();
        if (overlayRef.current) {
          overlayRef.current.style.opacity = '0';
        }
      }, 900);
      const doneTimer = window.setTimeout(triggerComplete, 1280);
      return () => {
        window.clearTimeout(handoffTimer);
        window.clearTimeout(doneTimer);
      };
    }

    const engine = new BlossomVfxEngine();
    const startTime = performance.now();
    let rafId = 0;

    const frame = (now: number) => {
      const currentLayout = layoutRef.current;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      // Fast graceful exit if user clicked Skip
      if (skippingRef.current) {
        const skipP = clamp01((now - skipStartRef.current) / 360);
        if (overlayRef.current) {
          overlayRef.current.style.opacity = String(1 - easeOutCubic(skipP));
        }
        if (skipP >= 1) {
          triggerComplete();
          return;
        }
        rafId = requestAnimationFrame(frame);
        return;
      }

      const t = (now - startTime) / 1000;
      const state = computeTimelineState(t);

      // Trigger Hero welcome & navbar reveal smoothly as the veil begins lifting
      if (t >= LOADER_TIMELINE.HERO_HANDOFF_TIME) {
        triggerHandoff();
      }

      // 1. Render Back Canvas (studio backdrop, contact shadow, pink comet, orb halo, purple silk)
      const backCanvas = backCanvasRef.current;
      const backCtx = backCanvas?.getContext('2d');
      if (backCanvas && backCtx) {
        backCtx.save();
        backCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        engine.renderBack(backCtx, t, currentLayout, state);
        backCtx.restore();
      }

      // 2. Update Official SVG Lotus Orb (center-to-slot seamless docking & petal bloom)
      if (orbGroupRef.current) {
        const currentOrbSvgX = 460 + (630 - 460) * state.orbDock;
        const s = Math.max(0.001, state.orbScale);
        orbGroupRef.current.setAttribute(
          'opacity',
          state.orbOpacity.toFixed(4),
        );
        orbGroupRef.current.setAttribute(
          'transform',
          `translate(${currentOrbSvgX.toFixed(2)}, 100) scale(${s.toFixed(4)}) translate(-630, -100)`,
        );
      }

      // Unfold the 3 lotus petals organically inside the pink sphere
      const pLeft = easeOutBack(clamp01(state.petalBloom * 1.18), 1.25);
      const pRight = easeOutBack(
        clamp01((state.petalBloom - 0.08) * 1.18),
        1.25,
      );
      const pTop = easeOutBack(clamp01((state.petalBloom - 0.18) * 1.28), 1.4);

      if (leftPetalRef.current) {
        const rot = (1 - clamp01(pLeft)) * 22;
        const sc = Math.max(0.001, pLeft);
        leftPetalRef.current.setAttribute(
          'transform',
          `translate(625, 146) rotate(${rot.toFixed(2)}) scale(${sc.toFixed(4)}) translate(-625, -146)`,
        );
        leftPetalRef.current.setAttribute(
          'opacity',
          clamp01(state.petalBloom * 2.4).toFixed(3),
        );
      }

      if (rightPetalRef.current) {
        const rot = -(1 - clamp01(pRight)) * 22;
        const sc = Math.max(0.001, pRight);
        rightPetalRef.current.setAttribute(
          'transform',
          `translate(635, 146) rotate(${rot.toFixed(2)}) scale(${sc.toFixed(4)}) translate(-635, -146)`,
        );
        rightPetalRef.current.setAttribute(
          'opacity',
          clamp01((state.petalBloom - 0.06) * 2.4).toFixed(3),
        );
      }

      if (topBudRef.current) {
        const ty = (1 - clamp01(pTop)) * 24;
        const sc = Math.max(0.001, pTop);
        topBudRef.current.setAttribute(
          'transform',
          `translate(630, ${(64 + ty).toFixed(2)}) scale(${sc.toFixed(4)}) translate(-630, -64)`,
        );
        topBudRef.current.setAttribute(
          'opacity',
          clamp01((state.petalBloom - 0.16) * 2.6).toFixed(3),
        );
      }

      // 3. Reveal B L O S S letters seamlessly out of the sweeping violet silk wave
      LETTERS.forEach((letter, idx) => {
        const el = letterRefs.current[idx];
        if (!el) return;
        const reveal = smoothstep(
          letter.cx - 88,
          letter.cx + 76,
          state.silkRevealSvgX,
        );
        // Subtle silk settle slide into exact final kerning as orb docks
        const slideX = (1 - reveal) * -14;
        const settleScale = 0.96 + 0.04 * reveal;
        el.setAttribute('opacity', reveal.toFixed(4));
        el.setAttribute(
          'transform',
          `translate(${(letter.cx + slideX).toFixed(2)}, 100) scale(${settleScale.toFixed(4)}) translate(${-letter.cx}, -100)`,
        );
      });

      // Reveal final M letter crisply on the right as silk finishes passing
      if (letterMRef.current) {
        const m = state.mReveal;
        const slideX = (1 - m) * 16;
        letterMRef.current.setAttribute('opacity', m.toFixed(4));
        letterMRef.current.setAttribute(
          'transform',
          `translate(${(807 + slideX).toFixed(2)}, 100) scale(${(0.96 + 0.04 * m).toFixed(4)}) translate(-807, -100)`,
        );
      }

      // 4. Act 5a: Satin-silver specular foil sheen gliding across the letters (matches 00:07)
      if (sheenGroupRef.current && sheenGradRef.current) {
        if (state.silverSheen > -0.22 && state.silverSheen < 1.26) {
          const x1 = (state.silverSheen - 0.16) * 100;
          const x2 = (state.silverSheen + 0.16) * 100;
          sheenGradRef.current.setAttribute('x1', `${x1.toFixed(1)}%`);
          sheenGradRef.current.setAttribute('x2', `${x2.toFixed(1)}%`);
          sheenGroupRef.current.setAttribute('opacity', '0.88');
        } else {
          sheenGroupRef.current.setAttribute('opacity', '0');
        }
      }

      // 5. Act 5b: Warm champagne-gold illumination blooming across letters (matches 00:09)
      if (goldGroupRef.current && goldGradRef.current) {
        if (state.goldSweep > -0.18 && state.goldSweep < 1.24) {
          const cxPct = state.goldSweep * 100;
          const env = Math.sin(clamp01((state.goldSweep + 0.18) / 1.42) * Math.PI);
          goldGradRef.current.setAttribute('cx', `${cxPct.toFixed(1)}%`);
          goldGroupRef.current.setAttribute(
            'opacity',
            (env * 0.82).toFixed(3),
          );
        } else {
          goldGroupRef.current.setAttribute('opacity', '0');
        }
      }

      // 6. Render Front Canvas (white orbital strands, foreground silk wisps, lens flare, champagne wisp)
      const frontCanvas = frontCanvasRef.current;
      const frontCtx = frontCanvas?.getContext('2d');
      if (frontCanvas && frontCtx) {
        frontCtx.save();
        frontCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        engine.renderFront(frontCtx, t, currentLayout, state);
        frontCtx.restore();
      }

      // 7. Act 6: Seamless veil dissolve into the BridalHero
      if (overlayRef.current) {
        const fadeOut = 1 - state.exitProgress;
        overlayRef.current.style.opacity = fadeOut.toFixed(4);
        overlayRef.current.style.transform =
          state.exitProgress > 0
            ? `scale(${(1 + state.exitProgress * 0.032).toFixed(4)})`
            : 'none';
      }

      if (t >= LOADER_TIMELINE.TOTAL_DURATION) {
        triggerComplete();
        return;
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [triggerComplete, triggerHandoff]);

  return (
    <div
      ref={overlayRef}
      className="blossom-loader"
      role="status"
      aria-live="polite"
      aria-label="Loading Blossom Family Salon"
    >
      {/* Layer 1: Studio backdrop, 3D floor shadow, pink comet, radial bokeh & back violet silk */}
      <canvas
        ref={backCanvasRef}
        className="blossom-loader-canvas blossom-loader-canvas--back"
        aria-hidden="true"
      />

      {/* Layer 2: Official crisp BLOSSOM vector wordmark & morphing hot-magenta Lotus Orb */}
      <div className="blossom-loader-stage" aria-hidden="true">
        <svg
          className="blossom-loader-svg"
          viewBox="0 0 920 200"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          style={{
            left: `${layout.svgLeft}px`,
            top: `${layout.svgTop}px`,
            width: `${layout.logoW}px`,
            height: `${layout.logoH}px`,
          }}
        >
          <defs>
            {/* Regal Deep Plum-Violet Official Wordmark Ink (matches video 00:04 - 00:09) */}
            <linearGradient
              id={`${uid}-plum-ink`}
              x1="0%"
              y1="0%"
              x2="0%"
              y2="100%"
            >
              <stop offset="0%" stopColor="#5c2476" />
              <stop offset="48%" stopColor="#46185e" />
              <stop offset="100%" stopColor="#320e46" />
            </linearGradient>

            {/* Dimensional Hot Magenta-Pink Lotus Sphere */}
            <radialGradient
              id={`${uid}-pink-orb`}
              cx="38%"
              cy="28%"
              r="72%"
              fx="34%"
              fy="24%"
            >
              <stop offset="0%" stopColor="#ff46a2" />
              <stop offset="40%" stopColor="#ee177c" />
              <stop offset="82%" stopColor="#d90b6a" />
              <stop offset="100%" stopColor="#b00555" />
            </radialGradient>

            {/* Subtle Top Studio Specular Sheen on Pink Orb */}
            <linearGradient
              id={`${uid}-orb-sheen`}
              x1="0%"
              y1="0%"
              x2="0%"
              y2="100%"
            >
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.28" />
              <stop offset="46%" stopColor="#ffffff" stopOpacity="0.04" />
              <stop offset="100%" stopColor="#58002b" stopOpacity="0.16" />
            </linearGradient>

            {/* Pure Satin Pearl White for Lotus Petals */}
            <linearGradient
              id={`${uid}-petal-white`}
              x1="0%"
              y1="0%"
              x2="100%"
              y2="100%"
            >
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="72%" stopColor="#fff9fc" />
              <stop offset="100%" stopColor="#fdebf4" />
            </linearGradient>

            {/* Soft Studio Drop Shadow under Lotus Orb */}
            <filter
              id={`${uid}-orb-glow`}
              x="-35%"
              y="-35%"
              width="170%"
              height="170%"
            >
              <feDropShadow
                dx="0"
                dy="4"
                stdDeviation="7"
                floodColor="#e91578"
                floodOpacity="0.28"
              />
            </filter>

            {/* Act 5a: Diagonal Satin-Silver Foil Sheen Gradient */}
            <linearGradient
              ref={sheenGradRef}
              id={`${uid}-silver-sheen`}
              x1="-30%"
              y1="0%"
              x2="0%"
              y2="34%"
            >
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0" />
              <stop offset="34%" stopColor="#f5e9fb" stopOpacity="0.28" />
              <stop offset="50%" stopColor="#ffffff" stopOpacity="0.86" />
              <stop offset="66%" stopColor="#f5e9fb" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
            </linearGradient>

            {/* Act 5b: Warm Champagne-Gold Illumination Gradient */}
            <radialGradient
              ref={goldGradRef}
              id={`${uid}-gold-glow`}
              cx="-20%"
              cy="52%"
              r="24%"
            >
              <stop offset="0%" stopColor="#fff8ee" stopOpacity="0.92" />
              <stop offset="46%" stopColor="#ffd7ad" stopOpacity="0.52" />
              <stop offset="100%" stopColor="#ffd7ad" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Primary Deep Plum Serif Wordmark: B L O S S + M */}
          <g
            fill={`url(#${uid}-plum-ink)`}
            stroke={`url(#${uid}-plum-ink)`}
            strokeWidth="7.5"
            strokeLinejoin="round"
            paintOrder="stroke fill"
          >
            {LETTERS.map((letter, idx) => (
              <path
                key={letter.id}
                ref={(node) => {
                  letterRefs.current[idx] = node;
                }}
                d={letter.d}
                fillRule={letter.fillRule}
                clipRule={letter.fillRule}
                opacity="0"
              />
            ))}
            <path ref={letterMRef} d={LETTER_M_PATH} opacity="0" />
          </g>

          {/* Official Hot Magenta-Pink Lotus Emblem — blooms at center, then docks into "O" slot */}
          <g
            ref={orbGroupRef}
            opacity="0"
            filter={`url(#${uid}-orb-glow)`}
          >
            <ellipse
              cx="630"
              cy="100"
              rx="74"
              ry="78"
              fill={`url(#${uid}-pink-orb)`}
            />
            <ellipse
              cx="630"
              cy="100"
              rx="73"
              ry="77"
              fill={`url(#${uid}-orb-sheen)`}
            />
            <ellipse
              cx="630"
              cy="100"
              rx="72.5"
              ry="76.5"
              fill="none"
              stroke="#ff8ac6"
              strokeOpacity="0.42"
              strokeWidth="1.2"
            />

            {/* 1. Top Center Lotus Diamond Bud */}
            <path
              ref={topBudRef}
              d="M630 39 L646 56 L630 73 L614 56 Z"
              fill={`url(#${uid}-petal-white)`}
              opacity="0"
            />

            {/* 2. Left Sweeping White Lotus Petal */}
            <path
              ref={leftPetalRef}
              d="M582 49 C567 84 577 135 625 156 C638 124 635 76 582 49 Z"
              fill={`url(#${uid}-petal-white)`}
              opacity="0"
            />

            {/* 3. Right Sweeping White Lotus Petal */}
            <path
              ref={rightPetalRef}
              d="M678 49 C660 56 646 65 634 77 C646 95 648 126 635 155 C683 134 693 84 678 49 Z"
              fill={`url(#${uid}-petal-white)`}
              opacity="0"
            />
          </g>

          {/* Act 5a: Satin-Silver Specular Foil Sweep across full BLOSSOM mark */}
          <g
            ref={sheenGroupRef}
            opacity="0"
            fill={`url(#${uid}-silver-sheen)`}
            stroke={`url(#${uid}-silver-sheen)`}
            strokeWidth="7.5"
            strokeLinejoin="round"
            paintOrder="stroke fill"
          >
            {LETTERS.map((letter) => (
              <path
                key={`${letter.id}-sheen`}
                d={letter.d}
                fillRule={letter.fillRule}
                clipRule={letter.fillRule}
              />
            ))}
            <ellipse cx="630" cy="100" rx="74" ry="78" stroke="none" opacity="0.42" />
            <path d={LETTER_M_PATH} />
          </g>

          {/* Act 5b: Warm Champagne-Gold Illumination across full BLOSSOM mark */}
          <g
            ref={goldGroupRef}
            opacity="0"
            fill={`url(#${uid}-gold-glow)`}
            stroke={`url(#${uid}-gold-glow)`}
            strokeWidth="7.5"
            strokeLinejoin="round"
            paintOrder="stroke fill"
          >
            {LETTERS.map((letter) => (
              <path
                key={`${letter.id}-gold`}
                d={letter.d}
                fillRule={letter.fillRule}
                clipRule={letter.fillRule}
              />
            ))}
            <ellipse cx="630" cy="100" rx="74" ry="78" stroke="none" opacity="0.38" />
            <path d={LETTER_M_PATH} />
          </g>
        </svg>
      </div>

      {/* Layer 3: White orbital silk ribbons, front silk wisps, starlight flare & champagne wisp */}
      <canvas
        ref={frontCanvasRef}
        className="blossom-loader-canvas blossom-loader-canvas--front"
        aria-hidden="true"
      />

      {/* Discreet editorial skip button */}
      <button
        type="button"
        className="blossom-loader-skip"
        onClick={handleSkip}
        aria-label="Skip intro animation"
      >
        Skip
      </button>
    </div>
  );
}

export default BlossomIntroLoader;
