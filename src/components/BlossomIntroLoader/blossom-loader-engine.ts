export interface LogoLayout {
  width: number;
  height: number;
  cx: number;
  cy: number;
  logoW: number;
  logoH: number;
  svgScale: number;
  svgLeft: number;
  svgTop: number;
  /** Exact screen coordinate of the lotus "O" final slot (SVG 630, 100) */
  lotusSlotX: number;
  lotusSlotY: number;
  /** Final lotus radius in screen px (SVG rx=74, ry=78) */
  lotusRx: number;
  lotusRy: number;
  /** Studio floor baseline Y for contact shadows */
  shadowY: number;
}

export const LOADER_TIMELINE = {
  /** Total duration of visual animation before fade-out begins (seconds) */
  HOLD_END: 5.05,
  /** Full duration including veil dissolve (seconds) */
  TOTAL_DURATION: 5.68,
  /** Time when Hero reveal welcome triggers so navbar & hero settle seamlessly */
  HERO_HANDOFF_TIME: 5.12,
} as const;

export const BIG_ORB_SCALE = 1.66;

/**
 * Shared sub-pixel layout geometry used by both the Canvas VFX engine and
 * the vector BLOSSOM SVG layer so orb docking, silk waves, shadows, and
 * lens flares stay locked across every viewport size.
 */
export function computeLogoLayout(width: number, height: number): LogoLayout {
  const safeW = Math.max(320, width);
  const safeH = Math.max(320, height);
  const cx = safeW * 0.5;
  const cy = safeH * 0.485;

  const maxW = Math.min(safeW * 0.78, 660);
  const maxH = safeH * 0.28;
  const logoW = Math.min(maxW, maxH * (920 / 200));
  const logoH = logoW * (200 / 920);
  const svgScale = logoW / 920;

  const svgLeft = cx - logoW * 0.5;
  const svgTop = cy - logoH * 0.5;

  const lotusSlotX = svgLeft + 630 * svgScale;
  const lotusSlotY = svgTop + 100 * svgScale;
  const lotusRx = 74 * svgScale;
  const lotusRy = 78 * svgScale;
  const shadowY = cy + Math.max(logoH * 1.18, lotusRy * BIG_ORB_SCALE + 34);

  return {
    width: safeW,
    height: safeH,
    cx,
    cy,
    logoW,
    logoH,
    svgScale,
    svgLeft,
    svgTop,
    lotusSlotX,
    lotusSlotY,
    lotusRx,
    lotusRy,
    shadowY,
  };
}

export function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeOutBack(t: number, overshoot = 1.45): number {
  const x = clamp01(t);
  const c3 = overshoot + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + overshoot * Math.pow(x - 1, 2);
}

export function easeInOutQuart(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
}

/** Deterministic PRNG so particles feel bespoke, rich, and flicker-free */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Parametric S-curve path for the Act 1 descending pink liquid comet */
function cometPoint(u: number, layout: LogoLayout): { x: number; y: number } {
  const { cx, cy, height, logoW } = layout;
  const span = Math.max(logoW * 0.34, 155);
  // Start upper-right above viewport, curve gently left, dip slightly below center, coil into center
  const p0x = cx + span * 0.24;
  const p0y = -height * 0.06;
  const p1x = cx + span * 0.14;
  const p1y = cy - height * 0.2;
  const p2x = cx - span * 0.88;
  const p2y = cy - height * 0.03;
  const p3x = cx;
  const p3y = cy + span * 0.26;

  // First 82% follows sweeping cubic S-curve, final 18% curls crisply upward into dead center (cx, cy)
  if (u <= 0.82) {
    const s = u / 0.82;
    const inv = 1 - s;
    const x =
      inv * inv * inv * p0x +
      3 * inv * inv * s * p1x +
      3 * inv * s * s * p2x +
      s * s * s * p3x;
    const y =
      inv * inv * inv * p0y +
      3 * inv * inv * s * p1y +
      3 * inv * s * s * p2y +
      s * s * s * p3y;
    return { x, y };
  }

  const c = (u - 0.82) / 0.18;
  const angle = Math.PI * 0.5 - c * Math.PI * 0.65;
  const radius = span * 0.26 * (1 - easeOutCubic(c));
  return {
    x: cx + Math.cos(angle) * radius * 0.85,
    y: cy + Math.sin(angle) * radius,
  };
}

interface CometMote {
  u: number;
  offsetX: number;
  offsetY: number;
  driftX: number;
  driftY: number;
  radius: number;
  hue: 'pink' | 'magenta' | 'pearl';
  life: number;
  twinklePhase: number;
}

interface BurstMote {
  angle: number;
  distMin: number;
  distMax: number;
  radius: number;
  delay: number;
  spin: number;
  alpha: number;
  color: string;
}

interface AmbientBokeh {
  rx: number; // normalized offset around logo (-0.6..0.6)
  ry: number; // normalized offset (-1.1..1.1)
  radius: number;
  driftX: number;
  driftY: number;
  phase: number;
  color: string;
  soft: boolean;
}

interface GoldSpark {
  u: number;
  spreadX: number;
  spreadY: number;
  driftY: number;
  radius: number;
  twinkle: number;
}

export interface TimelineVisualState {
  /** 0 -> 1 orb dock progress from center (0) to wordmark "O" slot (1) */
  orbDock: number;
  /** Current orb scale relative to final wordmark orb */
  orbScale: number;
  /** Orb opacity 0..1 */
  orbOpacity: number;
  /** Lotus petal unfold progress 0..1 */
  petalBloom: number;
  /** Letter reveal front in SVG x units (-120..1020) driven by purple silk sweep */
  silkRevealSvgX: number;
  /** Individual opacity of M letter (emerges as orb docks & silk passes) */
  mReveal: number;
  /** Diagonal silver specular sheen progress (-0.25..1.35) */
  silverSheen: number;
  /** Warm champagne-gold sweep progress (-0.2..1.25) */
  goldSweep: number;
  /** Soft white veil exit opacity (0 while playing, 0->1 when dissolving to Hero) */
  exitProgress: number;
}

/**
 * Pure deterministic function computing SVG animation state from timeline time `t` (seconds).
 * Guarantees 100% frame-locked sync between the Canvas VFX layers and the official SVG logo.
 */
export function computeTimelineState(t: number): TimelineVisualState {
  // Act 2: Orb appears at center right as pink comet coils in (0.94s -> 1.38s)
  const orbGrowRaw = clamp01((t - 0.94) / 0.44);
  const orbOpacity = smoothstep(0.92, 1.12, t);
  const orbPopScale = orbGrowRaw > 0 ? easeOutBack(orbGrowRaw, 1.15) * BIG_ORB_SCALE : 0;

  // Act 4: Orb glides from center to official "O" slot (2.48s -> 3.30s)
  const orbDock = easeInOutCubic(clamp01((t - 2.48) / 0.82));
  const orbScale =
    t < 2.48
      ? orbPopScale
      : BIG_ORB_SCALE + (1.0 - BIG_ORB_SCALE) * orbDock;

  // Lotus petals bloom inside the orb (1.08s -> 1.92s)
  const petalBloom = clamp01((t - 1.08) / 0.84);

  // Act 3: Purple chiffon silk wave sweeps left-to-right (1.72s -> 3.22s)
  // Silk reveal front trails slightly behind the leading crest so letters emerge from inside the silk
  const silkP = easeInOutCubic(clamp01((t - 1.88) / 1.12));
  const silkRevealSvgX = -140 + silkP * 1140;

  // Letter M unveils cleanly right as the silk crosses the right side & orb docks
  const mReveal = smoothstep(2.68, 3.24, t);

  // Act 5a: Satin-silver specular foil sheen across the wordmark (3.85s -> 4.46s)
  const silverSheen =
    t >= 3.82 && t <= 4.52
      ? -0.22 + easeInOutCubic((t - 3.82) / 0.7) * 1.48
      : -1;

  // Act 5b: Warm champagne-gold glow sweep (4.35s -> 5.06s)
  const goldSweep =
    t >= 4.32 && t <= 5.12
      ? -0.2 + easeInOutCubic((t - 4.32) / 0.8) * 1.45
      : -1;

  // Act 6: Seamless fade-out into BridalHero (5.05s -> 5.68s)
  const exitProgress = easeInOutCubic(
    clamp01(
      (t - LOADER_TIMELINE.HOLD_END) /
        (LOADER_TIMELINE.TOTAL_DURATION - LOADER_TIMELINE.HOLD_END),
    ),
  );

  return {
    orbDock,
    orbScale,
    orbOpacity,
    petalBloom,
    silkRevealSvgX,
    mReveal,
    silverSheen,
    goldSweep,
    exitProgress,
  };
}

/**
 * Dual-layer High-DPI Canvas VFX renderer:
 *  - `renderBack(ctx, t, layout)` renders studio lighting, 3D floor contact shadow,
 *    Act 1 pink comet ribbon + stardust wake, Act 2 orb aura + radial bokeh burst,
 *    and Act 3 main layered translucent violet chiffon silk wave.
 *  - `renderFront(ctx, t, layout)` renders Act 2 swirling translucent white orbital
 *    light ribbons over the pink orb, Act 3 foreground sheer violet silk accent wisps,
 *    Act 5a anamorphic pink-white starlight flare & floating bokeh motes, and Act 5b
 *    warm champagne-gold luminous wisp & sparkle comet sweeping across BLOSSOM.
 */
export class BlossomVfxEngine {
  private readonly cometMotes: CometMote[] = [];
  private readonly burstMotes: BurstMote[] = [];
  private readonly ambientBokeh: AmbientBokeh[] = [];
  private readonly goldSparks: GoldSpark[] = [];

  constructor() {
    const rand = mulberry32(20260417);

    // 115 pink stardust motes shedding along Act 1 comet ribbon
    for (let i = 0; i < 115; i++) {
      const u = rand() * 0.96;
      const spread = 6 + rand() * 34;
      const angle = rand() * Math.PI * 2;
      const pick = rand();
      this.cometMotes.push({
        u,
        offsetX: Math.cos(angle) * spread,
        offsetY: Math.sin(angle) * spread,
        driftX: (rand() - 0.5) * 44,
        driftY: -12 + (rand() - 0.5) * 34,
        radius: 0.9 + Math.pow(rand(), 1.8) * 3.1,
        hue: pick < 0.56 ? 'magenta' : pick < 0.85 ? 'pink' : 'pearl',
        life: 0.42 + rand() * 0.58,
        twinklePhase: rand() * Math.PI * 2,
      });
    }

    // 125 radial halo burst bokeh particles erupting around Act 2 magenta orb
    const burstPalette = [
      '#e91676',
      '#f4328b',
      '#ff6db3',
      '#ffa8d4',
      '#c80d62',
      '#ffffff',
    ];
    for (let i = 0; i < 125; i++) {
      const angle = rand() * Math.PI * 2;
      this.burstMotes.push({
        angle,
        distMin: 0.88 + rand() * 0.16,
        distMax: 1.18 + Math.pow(rand(), 0.72) * 1.12,
        radius: 0.9 + Math.pow(rand(), 2.0) * 3.4,
        delay: rand() * 0.24,
        spin: (rand() - 0.5) * 0.48,
        alpha: 0.35 + rand() * 0.65,
        color: burstPalette[Math.floor(rand() * burstPalette.length)],
      });
    }

    // 48 gentle ambient pink & lavender floating studio bokeh motes for Act 5
    const bokehPalette = [
      '#f24899',
      '#ff8bc2',
      '#c084d9',
      '#d8a5ec',
      '#f7b6d8',
      '#ffffff',
    ];
    for (let i = 0; i < 48; i++) {
      this.ambientBokeh.push({
        rx: (rand() - 0.5) * 1.45,
        ry: (rand() - 0.5) * 2.15,
        radius: 1.0 + Math.pow(rand(), 1.7) * 4.4,
        driftX: (rand() - 0.5) * 26,
        driftY: -14 - rand() * 22,
        phase: rand() * Math.PI * 2,
        color: bokehPalette[Math.floor(rand() * bokehPalette.length)],
        soft: rand() > 0.48,
      });
    }

    // 72 fine champagne-gold stardust particles for Act 5b finale sweep
    for (let i = 0; i < 72; i++) {
      this.goldSparks.push({
        u: rand(),
        spreadX: (rand() - 0.5) * 36,
        spreadY: (rand() - 0.5) * 38,
        driftY: -10 - rand() * 22,
        radius: 0.75 + Math.pow(rand(), 1.9) * 2.5,
        twinkle: rand() * Math.PI * 2,
      });
    }
  }

  public renderBack(
    ctx: CanvasRenderingContext2D,
    t: number,
    layout: LogoLayout,
    state: TimelineVisualState,
  ): void {
    const { width, height, cx, cy, logoW, lotusRx, shadowY } = layout;
    ctx.clearRect(0, 0, width, height);

    // 1. Soft Studio Radial Backdrop (matches clean bright white-to-pearl vignette)
    const bgGrad = ctx.createRadialGradient(
      cx,
      cy * 0.96,
      Math.min(width, height) * 0.06,
      cx,
      cy,
      Math.max(width, height) * 0.72,
    );
    bgGrad.addColorStop(0, '#ffffff');
    bgGrad.addColorStop(0.54, '#f8f7f9');
    bgGrad.addColorStop(0.84, '#ecebef');
    bgGrad.addColorStop(1, '#e1e0e5');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // 2. Realistic 3D Studio Floor Contact Shadow
    this.drawFloorShadow(ctx, t, layout, state);

    // 3. Act 1: Descending Liquid Hot-Pink Comet Ribbon & Pink Stardust Wake
    if (t >= 0.04 && t <= 1.55) {
      this.drawPinkComet(ctx, t, layout);
    }

    // 4. Act 2: Soft Magenta Ambient Halo & Radial Particle Burst around Center Orb
    if (t >= 0.9 && t <= 2.65) {
      const orbR = lotusRx * Math.max(0.1, state.orbScale);
      const orbX = cx + (layout.lotusSlotX - cx) * state.orbDock;
      const orbY = cy;
      this.drawOrbBurst(ctx, t, orbX, orbY, orbR);
    }

    // 5. Act 3: Main Layered Translucent Royal-Violet Chiffon Silk Wave (behind orb & wordmark)
    if (t >= 1.62 && t <= 3.55) {
      this.drawVioletSilkRibbon(ctx, t, layout, 'back');
    }

    // Subtle warm rose ambient glow on studio wall behind logo during Act 5 finale
    if (state.goldSweep > -0.15 && state.goldSweep < 1.25) {
      const sweepX = layout.svgLeft + state.goldSweep * logoW;
      const alpha =
        Math.sin(clamp01((state.goldSweep + 0.15) / 1.35) * Math.PI) * 0.24;
      const warm = ctx.createRadialGradient(
        sweepX,
        cy,
        4,
        sweepX,
        cy,
        logoW * 0.34,
      );
      warm.addColorStop(0, `rgba(255, 224, 186, ${alpha})`);
      warm.addColorStop(0.5, `rgba(255, 200, 170, ${alpha * 0.45})`);
      warm.addColorStop(1, 'rgba(255, 200, 170, 0)');
      ctx.fillStyle = warm;
      ctx.fillRect(0, 0, width, height);
    }
  }

  public renderFront(
    ctx: CanvasRenderingContext2D,
    t: number,
    layout: LogoLayout,
    state: TimelineVisualState,
  ): void {
    const { width, height, cx, cy, lotusRx } = layout;
    ctx.clearRect(0, 0, width, height);

    // 1. Act 2: Swirling White Translucent Silk/Light Orbits wrapping IN FRONT of the pink orb
    if (t >= 0.95 && t <= 2.45) {
      const orbR = lotusRx * Math.max(0.1, state.orbScale);
      const orbX = cx + (layout.lotusSlotX - cx) * state.orbDock;
      const orbY = cy;
      this.drawOrbitalWhiteStrands(ctx, t, orbX, orbY, orbR);
    }

    // 2. Act 3: Foreground gossamer purple silk edge wisps sweeping delicately in front
    if (t >= 1.7 && t <= 3.5) {
      this.drawVioletSilkRibbon(ctx, t, layout, 'front');
    }

    // 3. Act 5a: Crisp Anamorphic Starlight Flash at the bottom edge of the Lotus Orb (matches 00:05)
    if (t >= 3.28 && t <= 4.18) {
      this.drawOrbStarlightFlare(ctx, t, layout);
    }

    // 4. Act 5: Gentle floating pink & lavender bokeh sparks around the assembled wordmark
    if (t >= 3.25 && t <= 5.35) {
      this.drawAmbientBokeh(ctx, t, layout);
    }

    // 5. Act 5b: Warm Champagne-Gold Pearlescent Wisp & Stardust Comet (matches 00:09)
    if (t >= 4.25 && t <= 5.25) {
      this.drawChampagneWisp(ctx, t, layout, state);
    }
  }

  private drawFloorShadow(
    ctx: CanvasRenderingContext2D,
    t: number,
    layout: LogoLayout,
    state: TimelineVisualState,
  ): void {
    const { cx, logoW, lotusRx, shadowY } = layout;

    // Phase A: Curved shadow underneath descending pink comet (0.18s -> 1.15s)
    if (t >= 0.14 && t <= 1.2) {
      const headU = easeInOutCubic(clamp01((t - 0.08) / 0.98));
      const fadeOut = 1 - smoothstep(0.92, 1.18, t);
      const fadeIn = smoothstep(0.14, 0.45, t);
      const alpha = fadeIn * fadeOut * 0.14;
      if (alpha > 0.002) {
        const pt = cometPoint(headU, layout);
        ctx.save();
        ctx.translate(pt.x, shadowY);
        ctx.scale(1, 0.2);
        const r = Math.max(48, logoW * 0.16);
        const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, r);
        grad.addColorStop(0, `rgba(115, 72, 95, ${alpha})`);
        grad.addColorStop(0.55, `rgba(130, 96, 114, ${alpha * 0.45})`);
        grad.addColorStop(1, 'rgba(130, 96, 114, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Phase B & C: Center Orb Elliptical Shadow morphing smoothly into Wide Wordmark Shadow
    if (t >= 0.94) {
      const appear = smoothstep(0.94, 1.32, t);
      const dock = state.orbDock;
      const rx =
        lotusRx * BIG_ORB_SCALE * 1.18 * (1 - dock) + logoW * 0.46 * dock;
      const ry = Math.max(8, layout.logoH * 0.085);
      const strength = (0.19 * (1 - dock) + 0.135 * dock) * appear;

      ctx.save();
      ctx.translate(cx, shadowY);
      ctx.scale(1, ry / Math.max(1, rx));
      const grad = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
      grad.addColorStop(0, `rgba(48, 36, 52, ${strength})`);
      grad.addColorStop(0.45, `rgba(68, 56, 72, ${strength * 0.55})`);
      grad.addColorStop(0.78, `rgba(88, 78, 92, ${strength * 0.18})`);
      grad.addColorStop(1, 'rgba(88, 78, 92, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawPinkComet(
    ctx: CanvasRenderingContext2D,
    t: number,
    layout: LogoLayout,
  ): void {
    // Comet sweeps from u=0 -> 1 over 0.08s..1.08s, tail catches up by 1.36s
    const headU = easeInOutCubic(clamp01((t - 0.08) / 0.98));
    const tailU = easeInOutCubic(clamp01((t - 0.28) / 1.05));
    const ribbonFade = 1 - smoothstep(1.06, 1.38, t);

    if (headU > tailU + 0.005 && ribbonFade > 0.005) {
      const steps = 64;
      const pts: Array<{ x: number; y: number; frac: number }> = [];
      for (let i = 0; i <= steps; i++) {
        const frac = i / steps;
        const u = tailU + (headU - tailU) * frac;
        const p = cometPoint(u, layout);
        pts.push({ x: p.x, y: p.y, frac });
      }

      // 5 interwoven fluid strands (deep magenta -> hot pink -> rose -> bright white core)
      const strands = [
        { amp: 7.2, freq: 7.5, phase: 0.4, width: 4.8, color: '#d40868', alpha: 0.48 },
        { amp: 5.5, freq: 9.2, phase: 2.1, width: 3.4, color: '#f0127a', alpha: 0.72 },
        { amp: 3.6, freq: 11.4, phase: 3.9, width: 2.3, color: '#ff52a8', alpha: 0.85 },
        { amp: 1.8, freq: 13.0, phase: 1.2, width: 1.5, color: '#ffb3db', alpha: 0.9 },
        { amp: 0.5, freq: 8.0, phase: 0.0, width: 2.1, color: '#ffffff', alpha: 0.95 },
      ];

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Soft magenta bloom glow along main spine
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = `rgba(244, 24, 130, ${0.26 * ribbonFade})`;
      ctx.lineWidth = Math.max(12, layout.svgScale * 26);
      ctx.shadowColor = 'rgba(245, 22, 128, 0.65)';
      ctx.shadowBlur = 22;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Render each woven silk energy filament with natural taper at tail & bright swelling near tip
      for (const s of strands) {
        for (let i = 1; i < pts.length; i++) {
          const prev = pts[i - 1];
          const curr = pts[i];
          const dx = curr.x - prev.x;
          const dy = curr.y - prev.y;
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len;
          const ny = dx / len;

          const envPrev = Math.sin(prev.frac * Math.PI) * (0.4 + 0.6 * prev.frac);
          const envCurr = Math.sin(curr.frac * Math.PI) * (0.4 + 0.6 * curr.frac);
          const w1 =
            Math.sin(prev.frac * s.freq + s.phase - t * 9) * s.amp * envPrev;
          const w2 =
            Math.sin(curr.frac * s.freq + s.phase - t * 9) * s.amp * envCurr;

          const segAlpha =
            s.alpha * ribbonFade * Math.pow(curr.frac, 0.65);

          ctx.beginPath();
          ctx.moveTo(prev.x + nx * w1, prev.y + ny * w1);
          ctx.lineTo(curr.x + nx * w2, curr.y + ny * w2);
          ctx.strokeStyle = s.color;
          ctx.globalAlpha = clamp01(segAlpha);
          ctx.lineWidth = Math.max(
            0.7,
            s.width * (0.28 + 0.92 * Math.sin(curr.frac * Math.PI * 0.85)),
          );
          ctx.stroke();
        }
      }

      // White-hot glowing leading tip
      const tip = pts[pts.length - 1];
      const tipR = Math.max(18, layout.svgScale * 44);
      const tipGrad = ctx.createRadialGradient(
        tip.x,
        tip.y,
        1,
        tip.x,
        tip.y,
        tipR,
      );
      tipGrad.addColorStop(0, `rgba(255, 255, 255, ${0.98 * ribbonFade})`);
      tipGrad.addColorStop(0.28, `rgba(255, 118, 185, ${0.82 * ribbonFade})`);
      tipGrad.addColorStop(0.62, `rgba(240, 18, 122, ${0.32 * ribbonFade})`);
      tipGrad.addColorStop(1, 'rgba(240, 18, 122, 0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = tipGrad;
      ctx.beginPath();
      ctx.arc(tip.x, tip.y, tipR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Shedding pink stardust particles trailing the comet
    ctx.save();
    for (const m of this.cometMotes) {
      const spawnTime = 0.08 + m.u * 0.96;
      const age = t - spawnTime;
      if (age < 0 || age > m.life) continue;

      const p = age / m.life;
      const base = cometPoint(m.u, layout);
      const x = base.x + m.offsetX * (0.45 + p * 0.9) + m.driftX * p;
      const y = base.y + m.offsetY * (0.45 + p * 0.9) + m.driftY * p;
      const twinkle = 0.7 + 0.3 * Math.sin(t * 14 + m.twinklePhase);
      const alpha = Math.sin(p * Math.PI) * twinkle * 0.88;

      ctx.globalAlpha = clamp01(alpha);
      ctx.fillStyle =
        m.hue === 'magenta'
          ? '#e91476'
          : m.hue === 'pink'
            ? '#ff75b8'
            : '#fff0f7';
      ctx.beginPath();
      ctx.arc(x, y, m.radius * (1 - p * 0.35), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawOrbBurst(
    ctx: CanvasRenderingContext2D,
    t: number,
    orbX: number,
    orbY: number,
    orbR: number,
  ): void {
    // Soft radiant pink bloom behind the expanding orb
    const pulseIn = smoothstep(0.92, 1.25, t);
    const pulseOut = 1 - smoothstep(1.75, 2.55, t);
    const auraAlpha = pulseIn * pulseOut * 0.34;
    if (auraAlpha > 0.002) {
      const auraR = orbR * 2.25;
      const grad = ctx.createRadialGradient(
        orbX,
        orbY,
        orbR * 0.65,
        orbX,
        orbY,
        auraR,
      );
      grad.addColorStop(0, `rgba(244, 30, 132, ${auraAlpha})`);
      grad.addColorStop(0.55, `rgba(255, 130, 194, ${auraAlpha * 0.42})`);
      grad.addColorStop(1, 'rgba(255, 130, 194, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(orbX, orbY, auraR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Radial halo burst of pink bokeh specks (matches 00:02)
    ctx.save();
    for (const b of this.burstMotes) {
      const localT = t - (0.98 + b.delay);
      if (localT < 0 || localT > 1.48) continue;

      const p = localT / 1.48;
      const ease = easeOutCubic(p);
      const dist = orbR * (b.distMin + (b.distMax - b.distMin) * ease);
      const angle = b.angle + b.spin * ease;
      const x = orbX + Math.cos(angle) * dist;
      const y = orbY + Math.sin(angle) * dist;
      const alpha =
        b.alpha * smoothstep(0, 0.14, p) * (1 - smoothstep(0.58, 1.0, p));

      if (alpha <= 0.01) continue;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(x, y, b.radius * (1 - p * 0.25), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawOrbitalWhiteStrands(
    ctx: CanvasRenderingContext2D,
    t: number,
    orbX: number,
    orbY: number,
    orbR: number,
  ): void {
    const appear = smoothstep(0.96, 1.2, t);
    const fade = 1 - smoothstep(1.88, 2.38, t);
    const master = appear * fade;
    if (master <= 0.005) return;

    const orbits = [
      { rx: 0.94, ry: 0.62, tilt: -0.45, speed: 3.1, phase: 0.2, width: 2.3, span: 1.55 },
      { rx: 1.06, ry: 0.72, tilt: 0.52, speed: -2.7, phase: 2.0, width: 1.9, span: 1.35 },
      { rx: 0.84, ry: 0.88, tilt: 0.12, speed: 3.7, phase: 4.1, width: 1.5, span: 1.2 },
      { rx: 1.12, ry: 0.54, tilt: -0.82, speed: -3.4, phase: 5.2, width: 1.3, span: 1.1 },
    ];

    ctx.save();
    ctx.lineCap = 'round';
    for (const o of orbits) {
      const startAngle = o.phase + (t - 0.95) * o.speed;
      const steps = 36;
      const cosT = Math.cos(o.tilt);
      const sinT = Math.sin(o.tilt);

      for (let i = 1; i <= steps; i++) {
        const f0 = (i - 1) / steps;
        const f1 = i / steps;
        const a0 = startAngle + f0 * Math.PI * o.span;
        const a1 = startAngle + f1 * Math.PI * o.span;

        const lx0 = Math.cos(a0) * orbR * o.rx;
        const ly0 = Math.sin(a0) * orbR * o.ry;
        const lx1 = Math.cos(a1) * orbR * o.rx;
        const ly1 = Math.sin(a1) * orbR * o.ry;

        const x0 = orbX + lx0 * cosT - ly0 * sinT;
        const y0 = orbY + lx0 * sinT + ly0 * cosT;
        const x1 = orbX + lx1 * cosT - ly1 * sinT;
        const y1 = orbY + lx1 * sinT + ly1 * cosT;

        const bell = Math.sin(f1 * Math.PI);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
        ctx.globalAlpha = master * bell * 0.78;
        ctx.lineWidth = Math.max(0.6, o.width * (0.35 + 0.9 * bell));
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /**
   * Photorealistic translucent violet chiffon silk ribbon sweeping across the stage (matches 00:02 - 00:04).
   * Computed as a twisted 3D parametric organza mesh with Fresnel edge shading and gossamer threads.
   */
  private drawVioletSilkRibbon(
    ctx: CanvasRenderingContext2D,
    t: number,
    layout: LogoLayout,
    pass: 'back' | 'front',
  ): void {
    const { width, cy, logoH } = layout;

    // Leading edge enters far left at 1.65s, crosses center by 2.45s, exits far right by 3.38s
    const leadP = easeInOutCubic(clamp01((t - 1.65) / 1.48));
    // Trailing edge starts pulling off left at 2.18s and clears far right at 3.50s
    const tailP = easeInOutQuart(clamp01((t - 2.15) / 1.36));

    const startX = -width * 0.08 + tailP * (width * 1.18);
    const endX = -width * 0.06 + leadP * (width * 1.18);

    if (endX <= startX + 12) return;

    const segments = 96;
    const baseAmp = Math.min(logoH * 0.44, 54);
    const baseWidth = Math.min(logoH * 0.52, 64);

    // Helper: evaluate ribbon upper & lower edges at horizontal coordinate x
    const sampleRibbon = (x: number) => {
      const nx = x / width; // 0..1 across viewport
      const along = clamp01((x - startX) / Math.max(1, endX - startX));
      // Smooth tapered tips at both leading & trailing ends
      const tipEnv =
        Math.pow(Math.sin(along * Math.PI), 0.55) *
        smoothstep(0, 0.14, along) *
        smoothstep(1, 0.86, along);

      // Primary graceful silk wave undulation
      const centerY =
        cy +
        Math.sin(nx * Math.PI * 3.1 - t * 3.6 + 0.5) * baseAmp * 0.72 +
        Math.cos(nx * Math.PI * 1.8 - t * 2.1) * baseAmp * 0.28;

      // Twisted ribbon width modulation: naturally pinches thin where silk twists edge-on and opens wide at crests
      const twist = Math.sin(nx * Math.PI * 4.4 - t * 4.3 + 0.9);
      const halfW = baseWidth * (0.14 + 0.86 * Math.abs(twist)) * tipEnv;
      const topY = centerY - halfW * (0.9 + 0.18 * twist);
      const botY = centerY + halfW * (0.9 - 0.18 * twist);

      return { x, centerY, topY, botY, halfW, twist, tipEnv, along };
    };

    const samples: ReturnType<typeof sampleRibbon>[] = [];
    for (let i = 0; i <= segments; i++) {
      const f = i / segments;
      samples.push(sampleRibbon(startX + (endX - startX) * f));
    }

    ctx.save();

    if (pass === 'back') {
      // 1. Sheer chiffon body fill (vertical translucent strips so twisted folds look genuinely 3D!)
      for (let i = 0; i < segments; i++) {
        const a = samples[i];
        const b = samples[i + 1];
        if (a.tipEnv < 0.01 && b.tipEnv < 0.01) continue;

        const minY = Math.min(a.topY, a.botY, b.topY, b.botY);
        const maxY = Math.max(a.topY, a.botY, b.topY, b.botY);
        if (maxY - minY < 0.5) continue;

        // Narrower pinched folds look optically denser (real sheer organza Fresnel effect!)
        const density = 0.24 + (1 - Math.abs(a.twist)) * 0.34;
        const grad = ctx.createLinearGradient(0, minY, 0, maxY);
        grad.addColorStop(0, `rgba(74, 21, 108, ${density * 0.92})`);
        grad.addColorStop(0.24, `rgba(126, 56, 168, ${density * 0.55})`);
        grad.addColorStop(0.5, `rgba(164, 102, 206, ${density * 0.26})`);
        grad.addColorStop(0.76, `rgba(116, 44, 158, ${density * 0.62})`);
        grad.addColorStop(1, `rgba(62, 16, 94, ${density * 0.95})`);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(a.x, a.topY);
        ctx.lineTo(b.x, b.topY);
        ctx.lineTo(b.x, b.botY);
        ctx.lineTo(a.x, a.botY);
        ctx.closePath();
        ctx.fill();
      }

      // 2. Secondary translucent folded silk veil offset slightly for multi-layered chiffon richness
      ctx.beginPath();
      for (let i = 0; i <= segments; i++) {
        const s = samples[i];
        const wave2 = Math.sin(s.x / width * Math.PI * 5.2 - t * 4.8) * 14 * s.tipEnv;
        const y = s.topY + (s.botY - s.topY) * 0.22 + wave2;
        if (i === 0) ctx.moveTo(s.x, y);
        else ctx.lineTo(s.x, y);
      }
      for (let i = segments; i >= 0; i--) {
        const s = samples[i];
        const wave2 = Math.cos(s.x / width * Math.PI * 4.1 - t * 3.9) * 12 * s.tipEnv;
        const y = s.topY + (s.botY - s.topY) * 0.78 + wave2;
        ctx.lineTo(s.x, y);
      }
      ctx.closePath();
      const veilGrad = ctx.createLinearGradient(startX, cy - baseWidth, endX, cy + baseWidth);
      veilGrad.addColorStop(0, 'rgba(92, 31, 130, 0.04)');
      veilGrad.addColorStop(0.35, 'rgba(118, 46, 162, 0.24)');
      veilGrad.addColorStop(0.65, 'rgba(79, 24, 114, 0.28)');
      veilGrad.addColorStop(1, 'rgba(138, 68, 182, 0.04)');
      ctx.fillStyle = veilGrad;
      ctx.fill();

      // 3. 18 fine gossamer silk contour threads woven inside the chiffon
      const threadCount = 18;
      for (let k = 0; k < threadCount; k++) {
        const v = k / (threadCount - 1); // 0..1 across ribbon width
        const isEdge = k === 0 || k === threadCount - 1;
        const isSatinRim = k === 1 || k === threadCount - 2;

        ctx.beginPath();
        for (let i = 0; i <= segments; i++) {
          const s = samples[i];
          const ripple =
            Math.sin(s.x * 0.018 + k * 0.55 - t * 5.2) * 3.5 * s.tipEnv;
          const y = s.topY + (s.botY - s.topY) * v + ripple;
          if (i === 0) ctx.moveTo(s.x, y);
          else ctx.lineTo(s.x, y);
        }

        if (isEdge) {
          ctx.strokeStyle = 'rgba(64, 18, 96, 0.62)';
          ctx.lineWidth = 1.65;
        } else if (isSatinRim) {
          ctx.strokeStyle = 'rgba(208, 164, 238, 0.48)';
          ctx.lineWidth = 1.1;
        } else {
          const edgeBias = Math.abs(v - 0.5) * 2; // denser near edges
          ctx.strokeStyle = `rgba(112, 46, 154, ${0.08 + edgeBias * 0.2})`;
          ctx.lineWidth = 0.75;
        }
        ctx.stroke();
      }
    } else {
      // Front pass: delicate translucent purple satin edge wisps gliding softly OVER the letters
      const frontStrands = [
        { v: 0.08, color: 'rgba(136, 62, 182, 0.32)', width: 1.4, phase: 0.3 },
        { v: 0.92, color: 'rgba(84, 26, 124, 0.28)', width: 1.5, phase: 1.9 },
        { v: 0.5, color: 'rgba(222, 184, 245, 0.28)', width: 0.95, phase: 3.1 },
      ];
      for (const fs of frontStrands) {
        ctx.beginPath();
        for (let i = 0; i <= segments; i++) {
          const s = samples[i];
          const y =
            s.topY +
            (s.botY - s.topY) * fs.v +
            Math.sin(s.x * 0.015 + fs.phase - t * 5.4) * 5 * s.tipEnv;
          if (i === 0) ctx.moveTo(s.x, y);
          else ctx.lineTo(s.x, y);
        }
        ctx.strokeStyle = fs.color;
        ctx.lineWidth = fs.width;
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawOrbStarlightFlare(
    ctx: CanvasRenderingContext2D,
    t: number,
    layout: LogoLayout,
  ): void {
    const p = clamp01((t - 3.3) / 0.84);
    const intensity = Math.sin(p * Math.PI);
    if (intensity <= 0.01) return;

    const fx = layout.lotusSlotX + layout.lotusRx * 0.14;
    const fy = layout.lotusSlotY + layout.lotusRy * 0.72;
    const streakW = layout.lotusRx * (1.8 + intensity * 1.4);
    const streakH = Math.max(2.2, layout.svgScale * 5.2);

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    // Horizontal anamorphic pink-white lens streak (matches 00:05)
    const hGrad = ctx.createLinearGradient(fx - streakW, fy, fx + streakW, fy);
    hGrad.addColorStop(0, 'rgba(255, 80, 170, 0)');
    hGrad.addColorStop(0.32, `rgba(255, 110, 185, ${intensity * 0.45})`);
    hGrad.addColorStop(0.5, `rgba(255, 255, 255, ${intensity * 0.98})`);
    hGrad.addColorStop(0.68, `rgba(255, 110, 185, ${intensity * 0.45})`);
    hGrad.addColorStop(1, 'rgba(255, 80, 170, 0)');

    ctx.fillStyle = hGrad;
    ctx.beginPath();
    ctx.ellipse(fx, fy, streakW, streakH, 0, 0, Math.PI * 2);
    ctx.fill();

    // Vertical soft starlight spike
    const vLen = layout.lotusRy * (0.45 + intensity * 0.42);
    const vGrad = ctx.createLinearGradient(fx, fy - vLen, fx, fy + vLen);
    vGrad.addColorStop(0, 'rgba(255, 160, 215, 0)');
    vGrad.addColorStop(0.5, `rgba(255, 255, 255, ${intensity * 0.85})`);
    vGrad.addColorStop(1, 'rgba(255, 160, 215, 0)');

    ctx.fillStyle = vGrad;
    ctx.beginPath();
    ctx.ellipse(fx, fy, Math.max(1.4, streakH * 0.48), vLen, 0, 0, Math.PI * 2);
    ctx.fill();

    // Central bright core bloom
    const coreR = layout.lotusRx * 0.55;
    const coreGrad = ctx.createRadialGradient(fx, fy, 0.5, fx, fy, coreR);
    coreGrad.addColorStop(0, `rgba(255, 255, 255, ${intensity * 0.95})`);
    coreGrad.addColorStop(0.35, `rgba(255, 130, 198, ${intensity * 0.48})`);
    coreGrad.addColorStop(1, 'rgba(255, 130, 198, 0)');
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(fx, fy, coreR, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawAmbientBokeh(
    ctx: CanvasRenderingContext2D,
    t: number,
    layout: LogoLayout,
  ): void {
    const local = clamp01((t - 3.25) / 2.0);
    const env = smoothstep(0, 0.18, local) * (1 - smoothstep(0.74, 1.0, local));
    if (env <= 0.01) return;

    const { cx, cy, logoW, logoH } = layout;

    ctx.save();
    for (const m of this.ambientBokeh) {
      const x = cx + m.rx * logoW + m.driftX * local;
      const y = cy + m.ry * logoH + m.driftY * local;
      const twinkle = 0.55 + 0.45 * Math.sin(t * 5.2 + m.phase);
      const alpha = env * twinkle * (m.soft ? 0.36 : 0.62);

      if (m.soft) {
        const r = m.radius * 2.1;
        const g = ctx.createRadialGradient(x, y, 0.2, x, y, r);
        g.addColorStop(0, m.color);
        g.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.globalAlpha = alpha;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = m.color;
        ctx.beginPath();
        ctx.arc(x, y, m.radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /**
   * Act 5b: Warm champagne-gold pearlescent light wisp & fine stardust ribbon sweeping
   * left-to-right across BLOSSOM (matches frame 00:09).
   */
  private drawChampagneWisp(
    ctx: CanvasRenderingContext2D,
    t: number,
    layout: LogoLayout,
    state: TimelineVisualState,
  ): void {
    if (state.goldSweep < -0.18 || state.goldSweep > 1.24) return;

    const { svgLeft, cy, logoW, logoH } = layout;
    const headFrac = state.goldSweep;
    const tailFrac = Math.max(-0.28, headFrac - 0.54);
    const fade =
      smoothstep(-0.18, 0.06, headFrac) * (1 - smoothstep(0.9, 1.22, headFrac));
    if (fade <= 0.01) return;

    const steps = 44;
    const pathPts: Array<{ x: number; y: number; frac: number }> = [];
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const u = tailFrac + (headFrac - tailFrac) * f;
      const x = svgLeft + u * logoW;
      const y =
        cy +
        Math.sin(u * Math.PI * 2.4 - 0.6) * logoH * 0.3 +
        Math.cos(u * Math.PI * 1.3) * logoH * 0.1;
      pathPts.push({ x, y, frac: f });
    }

    ctx.save();
    ctx.lineCap = 'round';

    // Soft warm champagne ribbon trail
    for (let i = 1; i < pathPts.length; i++) {
      const a = pathPts[i - 1];
      const b = pathPts[i];
      const bell = Math.sin(b.frac * Math.PI);

      // Outer rose-gold halo stroke
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = `rgba(255, 224, 184, ${bell * fade * 0.42})`;
      ctx.lineWidth = Math.max(4, layout.svgScale * 14 * bell);
      ctx.stroke();

      // Fine luminous pearl-gold filament
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = `rgba(255, 250, 240, ${bell * fade * 0.88})`;
      ctx.lineWidth = Math.max(1.0, layout.svgScale * 2.6 * bell);
      ctx.stroke();
    }

    // Luminous warm lens bloom riding the wisp head (casts warm golden glow over letters like 00:09)
    const head = pathPts[pathPts.length - 1];
    const bloomR = Math.max(54, logoH * 0.92);
    const bloom = ctx.createRadialGradient(
      head.x,
      head.y,
      2,
      head.x,
      head.y,
      bloomR,
    );
    bloom.addColorStop(0, `rgba(255, 252, 245, ${0.86 * fade})`);
    bloom.addColorStop(0.28, `rgba(255, 226, 188, ${0.46 * fade})`);
    bloom.addColorStop(0.62, `rgba(255, 200, 168, ${0.16 * fade})`);
    bloom.addColorStop(1, 'rgba(255, 200, 168, 0)');
    ctx.fillStyle = bloom;
    ctx.beginPath();
    ctx.arc(head.x, head.y, bloomR, 0, Math.PI * 2);
    ctx.fill();

    // Trailing golden micro-sparks
    for (const s of this.goldSparks) {
      const sparkU = tailFrac + (headFrac - tailFrac) * s.u;
      if (sparkU < tailFrac || sparkU > headFrac) continue;
      const sx = svgLeft + sparkU * logoW + s.spreadX * (1 - s.u);
      const sy =
        cy +
        Math.sin(sparkU * Math.PI * 2.4 - 0.6) * logoH * 0.3 +
        s.spreadY * (1 - s.u) +
        s.driftY * (1 - s.u);
      const tw = 0.55 + 0.45 * Math.sin(t * 16 + s.twinkle);
      const alpha = Math.sin(s.u * Math.PI) * fade * tw * 0.85;
      if (alpha <= 0.01) continue;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#fff5e4';
      ctx.beginPath();
      ctx.arc(sx, sy, s.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
