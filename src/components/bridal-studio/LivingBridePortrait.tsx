import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import {
  BRIDE_FRAMES,
  BRIDAL_OUTFITS,
  type BridalOutfitId,
  type BrideFrameKey,
  type LightingMood,
} from './bridal-data';

export type CompareMode = 'lens' | 'split';

export interface LivingBrideHandle {
  triggerWelcome: () => void;
  triggerPetals: () => void;
  triggerKiss: () => void;
  triggerWink: () => void;
  triggerSparkle: () => void;
  triggerLaugh: () => void;
  captureSnapshot: (meta: { outfitLabel: string; lightingLabel: string }) => string | null;
}

interface LivingBridePortraitProps {
  beforeMode: boolean;
  compareMode: CompareMode;
  splitPosition: number;
  ctaHovering: boolean;
  outfit: BridalOutfitId;
  lighting: LightingMood;
  glowIntensity: number;
  breezeOn: boolean;
  glowTrailOn: boolean;
  onOutfitCycle?: (next: BridalOutfitId) => void;
  onReaction?: (label: string) => void;
}

interface FxParticle {
  kind: 'petal' | 'heart' | 'sparkle' | 'dust';
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
  poked?: boolean;
}

const OUTFIT_FRAME_MAP: Record<BridalOutfitId, BrideFrameKey> = {
  crimson: 'rest',
  pastel: 'lookPastel',
  ivory: 'lookIvory',
  emerald: 'lookEmerald',
};

const OUTFIT_ORDER: BridalOutfitId[] = ['crimson', 'pastel', 'ivory', 'emerald'];

function buildCutoutCanvas(img: HTMLImageElement, targetWidth: number) {
  const aspect = img.naturalHeight / img.naturalWidth || 4 / 3;
  const w = targetWidth;
  const h = Math.round(w * aspect);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { canvas, alphaMap: null as Uint8ClampedArray | null };

  ctx.drawImage(img, 0, 0, w, h);
  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  const samples = [
    [2, 2],
    [w - 3, 2],
    [Math.floor(w * 0.15), 2],
    [Math.floor(w * 0.85), 2],
  ];
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  for (const [sx, sy] of samples) {
    const idx = (sy * w + sx) * 4;
    bgR += data[idx];
    bgG += data[idx + 1];
    bgB += data[idx + 2];
  }
  bgR /= samples.length;
  bgG /= samples.length;
  bgB /= samples.length;

  const total = w * h;
  const dist = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const p = i * 4;
    const dr = data[p] - bgR;
    const dg = data[p + 1] - bgG;
    const db = data[p + 2] - bgB;
    dist[i] = Math.sqrt(dr * dr + dg * dg + db * db);
  }

  const outside = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  const HARD_THRESHOLD = 21;

  const enqueue = (idx: number) => {
    if (outside[idx]) return;
    if (dist[idx] <= HARD_THRESHOLD) {
      outside[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) enqueue(x);
  for (let y = 0; y < h; y++) {
    enqueue(y * w);
    enqueue(y * w + (w - 1));
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) enqueue(idx - 1);
    if (x < w - 1) enqueue(idx + 1);
    if (y > 0) enqueue(idx - w);
    if (y < h - 1) enqueue(idx + w);
  }

  for (let i = 0; i < total; i++) {
    if (outside[i]) data[i * 4 + 3] = 0;
  }

  const FEATHER_LOW = 14;
  const FEATHER_HIGH = 42;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (outside[idx]) continue;
      const touchesOutside =
        outside[idx - 1] ||
        outside[idx + 1] ||
        outside[idx - w] ||
        outside[idx + w] ||
        (x > 1 && outside[idx - 2]) ||
        (x < w - 2 && outside[idx + 2]) ||
        (y > 1 && outside[idx - 2 * w]) ||
        (y < h - 2 && outside[idx + 2 * w]);
      if (touchesOutside) {
        const d = dist[idx];
        const a = Math.max(0, Math.min(1, (d - FEATHER_LOW) / (FEATHER_HIGH - FEATHER_LOW)));
        data[idx * 4 + 3] = Math.round(a * 255);
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);

  const hitCanvas = document.createElement('canvas');
  hitCanvas.width = 128;
  hitCanvas.height = 128;
  const hitCtx = hitCanvas.getContext('2d', { willReadFrequently: true });
  let alphaMap: Uint8ClampedArray | null = null;
  if (hitCtx) {
    hitCtx.drawImage(canvas, 0, 0, 128, 128);
    alphaMap = hitCtx.getImageData(0, 0, 128, 128).data;
  }

  return { canvas, alphaMap };
}

export const LivingBridePortrait = forwardRef<LivingBrideHandle, LivingBridePortraitProps>(
  function LivingBridePortrait(
    {
      beforeMode,
      compareMode,
      splitPosition,
      ctaHovering,
      outfit,
      lighting,
      glowIntensity,
      breezeOn,
      glowTrailOn,
      onOutfitCycle,
      onReaction,
    },
    ref
  ) {
    const wrapRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const fxCanvasRef = useRef<HTMLCanvasElement | null>(null);
    const fallbackRef = useRef<HTMLImageElement | null>(null);
    const butterflyRef = useRef<SVGSVGElement | null>(null);
    const handRef = useRef<SVGSVGElement | null>(null);

    const beforeModeRef = useRef(beforeMode);
    const compareModeRef = useRef<CompareMode>(compareMode);
    const splitPosRef = useRef(splitPosition);
    const ctaHoverRef = useRef(ctaHovering);
    const outfitRef = useRef<BridalOutfitId>(outfit);
    const lightingRef = useRef<LightingMood>(lighting);
    const glowIntensityRef = useRef(glowIntensity);
    const breezeRef = useRef(breezeOn);
    const glowTrailRef = useRef(glowTrailOn);
    const onOutfitCycleRef = useRef(onOutfitCycle);
    const onReactionRef = useRef(onReaction);

    const pendingWelcome=useRef(false);
    const actionsRef = useRef<LivingBrideHandle>({
      triggerWelcome: () => {},
      triggerPetals: () => {},
      triggerKiss: () => {},
      triggerWink: () => {},
      triggerSparkle: () => {},
      triggerLaugh: () => {},
      captureSnapshot: () => null,
    });

    useImperativeHandle(ref, () => ({
      triggerWelcome: () => {if(canvasRef.current?.dataset.ready==='true')actionsRef.current.triggerWelcome();else pendingWelcome.current=true},
      triggerPetals: () => actionsRef.current.triggerPetals(),
      triggerKiss: () => actionsRef.current.triggerKiss(),
      triggerWink: () => actionsRef.current.triggerWink(),
      triggerSparkle: () => actionsRef.current.triggerSparkle(),
      triggerLaugh: () => actionsRef.current.triggerLaugh(),
      captureSnapshot: (meta) => actionsRef.current.captureSnapshot(meta),
    }));

    const prevOutfitPropRef = useRef<BridalOutfitId>(outfit);
    const outfitRippleTriggerRef = useRef<(() => void) | null>(null);

    useEffect(() => {
      beforeModeRef.current = beforeMode;
    }, [beforeMode]);

    useEffect(() => {
      compareModeRef.current = compareMode;
    }, [compareMode]);

    useEffect(() => {
      splitPosRef.current = splitPosition;
    }, [splitPosition]);

    useEffect(() => {
      ctaHoverRef.current = ctaHovering;
    }, [ctaHovering]);

    useEffect(() => {
      outfitRef.current = outfit;
      if (prevOutfitPropRef.current !== outfit) {
        prevOutfitPropRef.current = outfit;
        outfitRippleTriggerRef.current?.();
      }
    }, [outfit]);

    useEffect(() => {
      lightingRef.current = lighting;
    }, [lighting]);

    useEffect(() => {
      glowIntensityRef.current = glowIntensity;
    }, [glowIntensity]);

    useEffect(() => {
      breezeRef.current = breezeOn;
    }, [breezeOn]);

    useEffect(() => {
      glowTrailRef.current = glowTrailOn;
    }, [glowTrailOn]);

    useEffect(() => {
      onOutfitCycleRef.current = onOutfitCycle;
    }, [onOutfitCycle]);

    useEffect(() => {
      onReactionRef.current = onReaction;
    }, [onReaction]);

    useEffect(() => {
      const wrap = wrapRef.current;
      const canvas = canvasRef.current;
      const fxCanvas = fxCanvasRef.current;
      const fallback = fallbackRef.current;
      const butterfly = butterflyRef.current;
      const hand = handRef.current;
      if (!wrap || !canvas || !fxCanvas || !butterfly || !hand) return;

      const maybeGl = canvas.getContext('webgl', {
        alpha: true,
        premultipliedAlpha: true,
        antialias: true,
        preserveDrawingBuffer: true,
      });
      if (!maybeGl) return;
      const gl: WebGLRenderingContext = maybeGl;
      const fxCtx = fxCanvas.getContext('2d');

      let destroyed = false;
      let rafId = 0;

      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const TEX_W = window.innerWidth < 768 ? 540 : 768;

      // Exact Living Portrait soft-sheet wave physics
      const OVER = 1.45;
      const N = window.matchMedia('(pointer: coarse)').matches ? 40 : 72;
      const M = N + 1;
      const SPAN = OVER / N;
      const ORIGIN = 0.5 - OVER / 2;
      const WOBBLE = 2.3 * 2 * Math.PI;
      const REACH = 0.085 / SPAN;
      const C = REACH * WOBBLE;
      const GAMMA = 2 * 0.14 * WOBBLE;
      const NU = 0.2 * C;

      const VS = `
        attribute vec2 a, d;
        attribute float s;
        varying vec2 vUv;
        varying float vS;
        uniform vec2 lean;
        uniform vec4 cheekPull;
        uniform float overS;
        void main() {
          vUv = a;
          vS = s;
          float faceWeight = 1.0 - smoothstep(0.44, 1.0, length((a - vec2(0.5, 0.275)) / vec2(0.15, 0.135)));
          float cheekWeight = 1.0 - smoothstep(0.0, 1.0, length((a - cheekPull.xy) / vec2(0.062, 0.048)));
          // The source portrait ends at the hem crop. Keep that edge flush during waves.
          float waveWeight = 1.0 - smoothstep(0.69, 0.92, a.y);
          vec2 p = a + d * waveWeight + lean * faceWeight + cheekPull.zw * cheekWeight;
          gl_Position = vec4(vec2(p.x - 0.5, 0.5 - p.y) * 2.0 / overS, 0.0, 1.0);
        }
      `;

      const FS = `
        precision highp float;
        varying vec2 vUv;
        varying float vS;
        uniform sampler2D faceA, faceB, beforeTex, outfitTex;
        uniform vec2 gazeFrames;
        uniform float fade;
        uniform float beforeMix;
        uniform float splitMode;
        uniform float splitX;
        uniform vec2 cursorUv;
        uniform float cursorActive;
        uniform float lightingMode;
        uniform float glowLevel;
        uniform float shimmerPos;
        uniform float timeSec;
        void main() {
          if (vUv.x < 0.0 || vUv.y < 0.0 || vUv.x > 1.0 || vUv.y > 1.0) {
            gl_FragColor = vec4(0.0);
            return;
          }
          vec4 outfitColor = texture2D(outfitTex,vUv);
          // Keep the forehead jewelry, earrings, hair and outfit in the selected look.
          float forehead = smoothstep(0.227, 0.242, vUv.y);
          float faceHalfWidth = mix(0.108, 0.09, smoothstep(0.27, 0.31, vUv.y));
          float faceSides = 1.0 - smoothstep(faceHalfWidth - 0.014, faceHalfWidth, abs(vUv.x - 0.5));
          float jaw = 1.0 - smoothstep(0.80, 1.0, length((vUv - vec2(0.5, 0.293)) / vec2(0.125, 0.103)));
          float expressionZone = forehead * faceSides * jaw;
          vec2 eyeOffset = (vec2(abs(vUv.x - 0.5), vUv.y) - vec2(0.05, 0.25)) / vec2(0.043, 0.027);
          float eyeZone = 1.0 - smoothstep(0.65, 1.0, length(eyeOffset));
          vec4 first = mix(outfitColor, texture2D(faceA, vUv), expressionZone * mix(1.0, eyeZone, gazeFrames.x));
          vec4 second = mix(outfitColor, texture2D(faceB, vUv), expressionZone * mix(1.0, eyeZone, gazeFrames.y));
          vec4 bridal = mix(first, second, fade);
          vec4 beforeC = texture2D(beforeTex, vUv);

          vec2 delta = (vUv - cursorUv) * vec2(0.75, 1.0);
          float dist = length(delta);

          // Compare mode 0: circular cursor glow lens; Compare mode 1: vertical silk split curtain
          float revealLens = smoothstep(0.26, 0.07, dist) * cursorActive;
          float revealSplit = smoothstep(splitX - 0.008, splitX + 0.008, vUv.x);
          float revealMask = mix(revealLens, revealSplit, splitMode);

          float useBefore = beforeMix * (1.0 - revealMask);
          vec4 c = mix(bridal, beforeC, useBefore);

          if (c.a < 0.005) {
            gl_FragColor = vec4(0.0);
            return;
          }

          vec3 col = c.rgb * vS;

          // Live Bridal Radiance / Dewy Glow boost (affects bridal side)
          float bridalWeight = 1.0 - useBefore;
          float lum = dot(c.rgb / max(c.a, 0.001), vec3(0.32, 0.48, 0.20));
          float dewyHighlight = smoothstep(0.45, 0.92, lum);
          col += vec3(0.09, 0.055, 0.06) * glowLevel * (0.35 + 0.65 * dewyHighlight) * bridalWeight * c.a;
          // Warm rosy luminance lift
          col *= mix(vec3(1.0), vec3(1.035, 1.01, 1.015), glowLevel * bridalWeight);

          // Real-time studio / golden-hour / candlelight mood grading
          if (lightingMode > 0.5 && lightingMode < 1.5) {
            float sunGrad = clamp(1.1 - length((vUv - vec2(0.78, 0.18)) * vec2(0.85, 1.0)), 0.0, 1.0);
            col *= vec3(1.06, 0.985, 0.90);
            col += vec3(0.14, 0.08, 0.02) * sunGrad * c.a;
          } else if (lightingMode >= 1.5) {
            float flicker = 0.96 + 0.04 * sin(timeSec * 7.5) * cos(timeSec * 4.3);
            float centerWarm = clamp(1.05 - length((vUv - vec2(0.5, 0.44)) * vec2(0.9, 0.85)), 0.0, 1.0);
            col *= vec3(1.04, 0.90, 0.82) * (0.86 + 0.18 * centerWarm) * flicker;
            col += vec3(0.12, 0.045, 0.015) * centerWarm * c.a;
          }

          // Diagonal golden zari & kundan jewelry shimmer sweep
          if (shimmerPos > -0.6 && shimmerPos < 1.8) {
            float diag = vUv.x * 0.65 + vUv.y * 0.75;
            float band = exp(-pow((diag - shimmerPos) * 11.0, 2.0));
            float spec = smoothstep(0.38, 0.82, lum);
            col += vec3(1.0, 0.92, 0.72) * band * (0.16 + 0.44 * spec) * c.a;
          }

          // Cursor soft bridal studio rim glow
          float sheen = smoothstep(0.28, 0.0, dist) * cursorActive * 0.075;
          col += vec3(1.0, 0.94, 0.90) * sheen * c.a;

          // Subtle rose-gold ring edge when sweeping Before Reveal lens
          if (beforeMix > 0.2 && splitMode < 0.5 && cursorActive > 0.1) {
            float ring = exp(-pow((dist - 0.175) * 38.0, 2.0)) * beforeMix * cursorActive;
            col += vec3(0.95, 0.72, 0.78) * ring * 0.28 * c.a;
          }

          gl_FragColor = vec4(col, c.a);
        }
      `;

      const compileShader = (type: number, src: string) => {
        const s = gl.createShader(type);
        if (!s) return null;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
          console.error(gl.getShaderInfoLog(s));
        }
        return s;
      };

      const program = gl.createProgram();
      const vs = compileShader(gl.VERTEX_SHADER, VS);
      const fs = compileShader(gl.FRAGMENT_SHADER, FS);
      if (!program || !vs || !fs) return;
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      gl.useProgram(program);

      const U = {
        overS: gl.getUniformLocation(program, 'overS'),
        lean: gl.getUniformLocation(program, 'lean'),
        faceA: gl.getUniformLocation(program, 'faceA'),
        faceB: gl.getUniformLocation(program, 'faceB'),
        beforeTex: gl.getUniformLocation(program, 'beforeTex'),
        outfitTex: gl.getUniformLocation(program,'outfitTex'),
        gazeFrames: gl.getUniformLocation(program, 'gazeFrames'),
        cheekPull: gl.getUniformLocation(program, 'cheekPull'),
        fade: gl.getUniformLocation(program, 'fade'),
        beforeMix: gl.getUniformLocation(program, 'beforeMix'),
        splitMode: gl.getUniformLocation(program, 'splitMode'),
        splitX: gl.getUniformLocation(program, 'splitX'),
        cursorUv: gl.getUniformLocation(program, 'cursorUv'),
        cursorActive: gl.getUniformLocation(program, 'cursorActive'),
        lightingMode: gl.getUniformLocation(program, 'lightingMode'),
        glowLevel: gl.getUniformLocation(program, 'glowLevel'),
        shimmerPos: gl.getUniformLocation(program, 'shimmerPos'),
        timeSec: gl.getUniformLocation(program, 'timeSec'),
      };
      gl.uniform1f(U.overS, OVER);
      gl.uniform1i(U.faceA, 0);
      gl.uniform1i(U.faceB, 1);
      gl.uniform1i(U.beforeTex, 2);
      gl.uniform1i(U.outfitTex,3);

      // 72x72 elastic mesh
      const count = M * M;
      const ux = new Float32Array(count);
      const uy = new Float32Array(count);
      const vx = new Float32Array(count);
      const vy = new Float32Array(count);
      const rest = new Float32Array(count * 2);
      const restX = new Float32Array(count);
      const restY = new Float32Array(count);
      const dyn = new Float32Array(count * 3);
      const sx = new Float32Array(count);
      const sy = new Float32Array(count);

      for (let j = 0, k = 0; j < M; j++) {
        for (let i = 0; i < M; i++) {
          rest[k++] = ORIGIN + i * SPAN;
          rest[k++] = ORIGIN + j * SPAN;
        }
      }
      for (let k = 0; k < count; k++) {
        restX[k] = rest[k * 2];
        restY[k] = rest[k * 2 + 1];
      }

      const idx = new Uint16Array(N * N * 6);
      for (let j = 0, k = 0; j < N; j++) {
        for (let i = 0; i < N; i++) {
          const a = j * M + i;
          const b = a + 1;
          const c = a + M;
          const d = c + 1;
          idx[k++] = a;
          idx[k++] = c;
          idx[k++] = b;
          idx[k++] = b;
          idx[k++] = c;
          idx[k++] = d;
        }
      }

      const restBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, restBuf);
      gl.bufferData(gl.ARRAY_BUFFER, rest, gl.STATIC_DRAW);
      const aa = gl.getAttribLocation(program, 'a');
      gl.enableVertexAttribArray(aa);
      gl.vertexAttribPointer(aa, 2, gl.FLOAT, false, 0, 0);

      const dynBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, dynBuf);
      gl.bufferData(gl.ARRAY_BUFFER, dyn, gl.DYNAMIC_DRAW);
      const ad = gl.getAttribLocation(program, 'd');
      const as = gl.getAttribLocation(program, 's');
      gl.enableVertexAttribArray(ad);
      gl.vertexAttribPointer(ad, 2, gl.FLOAT, false, 12, 0);
      gl.enableVertexAttribArray(as);
      gl.vertexAttribPointer(as, 1, gl.FLOAT, false, 12, 8);

      const idxBuf = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.clearColor(0, 0, 0, 0);

      interface Brush {
        u: number;
        v: number;
        list: Array<[number, number, number, number]>;
        px: number;
        py: number;
      }
      let brush: Brush | null = null;
      let pullingCheek = false;
      let dragDistance = 0;
      let cheekTargetX = 0;
      let cheekTargetY = 0;
      let cheekU = 0;
      let cheekV = 0;
      let cheekX = 0;
      let cheekY = 0;
      function takeHold(u: number, v: number, radius = 0.2) {
        const list: Array<[number, number, number, number]> = [];
        for (let k = 0; k < count; k++) {
          const dx = restX[k] + ux[k] - u;
          const dy = restY[k] + uy[k] - v;
          const w = Math.exp(-(dx * dx + dy * dy) / (radius * radius));
          if (w > 0.02) list.push([k, w, ux[k], uy[k]]);
        }
        brush = { u, v, list, px: 0, py: 0 };
      }

      const GAP = SPAN * 0.34;
      const lineA = new Float32Array(M);
      const lineB = new Float32Array(M);
      const lineP = new Float32Array(M);
      function order(start: number, stride: number, field: Float32Array, base: Float32Array) {
        for (let i = 0; i < M; i++) {
          const k = start + i * stride;
          lineP[i] = base[k] + field[k];
        }
        lineA[0] = lineP[0];
        for (let i = 1; i < M; i++) lineA[i] = Math.max(lineP[i], lineA[i - 1] + GAP);
        lineB[N] = lineP[N];
        for (let i = N - 1; i >= 0; i--) lineB[i] = Math.min(lineP[i], lineB[i + 1] - GAP);
        for (let i = 0; i < M; i++) {
          const k = start + i * stride;
          field[k] = (lineA[i] + lineB[i]) / 2 - base[k];
        }
      }

      function untangle() {
        for (let pass = 0; pass < 2; pass++) {
          for (let j = 0; j < M; j++) order(j * M, 1, sx, restX);
          for (let i = 0; i < M; i++) order(i, M, sy, restY);
        }
      }

      const H = 1 / 240;
      let simLeft = 0;
      function step(dt: number) {
        const c2 = C * C;
        const wo2 = WOBBLE * WOBBLE;
        for (let j = 1; j < N; j++) {
          for (let i = 1; i < N; i++) {
            const k = j * M + i;
            const l = k - 1;
            const r = k + 1;
            const t = k - M;
            const b = k + M;
            const lx = ux[l] + ux[r] + ux[t] + ux[b] - 4 * ux[k];
            const ly = uy[l] + uy[r] + uy[t] + uy[b] - 4 * uy[k];
            const lvx = vx[l] + vx[r] + vx[t] + vx[b] - 4 * vx[k];
            const lvy = vy[l] + vy[r] + vy[t] + vy[b] - 4 * vy[k];
            vx[k] += (c2 * lx - wo2 * ux[k] - GAMMA * vx[k] + NU * lvx) * dt;
            vy[k] += (c2 * ly - wo2 * uy[k] - GAMMA * vy[k] + NU * lvy) * dt;
          }
        }
        if (brush) {
          for (const [k, w, u0, v0] of brush.list) {
            const K = 3000 * w;
            const D = 90 * w;
            vx[k] += ((u0 + brush.px * w - ux[k]) * K - vx[k] * D) * dt;
            vy[k] += ((v0 + brush.py * w - uy[k]) * K - vy[k] * D) * dt;
          }
        }
        for (let k = 0; k < count; k++) {
          ux[k] += vx[k] * dt;
          uy[k] += vy[k] * dt;
        }
      }

      function poke(u: number, v: number, dx: number, dy: number, radius = 0.085) {
        for (let k = 0; k < count; k++) {
          const ax = restX[k] - u;
          const ay = restY[k] - v;
          const w = Math.exp(-(ax * ax + ay * ay) / (radius * radius));
          vx[k] += dx * w;
          vy[k] += dy * w;
        }
      }

      // ---- 2D Particle System: Rose Petals, Kiss Hearts, Gold Sparkles, Cursor Glow Dust ----
      const particles: FxParticle[] = [];
      const PETAL_COLORS = ['#9E2B57', '#C9426C', '#E88DA6', '#F4B9C8', '#7B193C'];

      function spawnPetals(amount = 26, originU?: number, originV?: number) {
        for (let i = 0; i < amount; i++) {
          const burst = originU !== undefined && originV !== undefined;
          const angle = Math.random() * Math.PI * 2;
          const spd = burst ? 0.16 + Math.random() * 0.28 : 0;
          particles.push({
            kind: 'petal',
            x: burst ? originU! : 0.08 + Math.random() * 0.84,
            y: burst ? originV! : -0.08 - Math.random() * 0.35,
            vx: burst ? Math.cos(angle) * spd : (Math.random() - 0.5) * 0.08,
            vy: burst ? Math.sin(angle) * spd - 0.12 : 0.18 + Math.random() * 0.18,
            size: 7 + Math.random() * 8,
            rot: Math.random() * Math.PI * 2,
            vrot: (Math.random() - 0.5) * 3.8,
            alpha: 0.92,
            life: 0,
            maxLife: burst ? 2.1 + Math.random() * 1.1 : 3.2 + Math.random() * 1.6,
            color: PETAL_COLORS[(Math.random() * PETAL_COLORS.length) | 0],
          });
        }
      }

      function spawnHearts(originU = 0.5, originV = 0.32, amount = 7) {
        for (let i = 0; i < amount; i++) {
          particles.push({
            kind: 'heart',
            x: originU + (Math.random() - 0.5) * 0.07,
            y: originV + (Math.random() - 0.5) * 0.03,
            vx: (Math.random() - 0.5) * 0.14,
            vy: -(0.14 + Math.random() * 0.16),
            size: 8 + Math.random() * 8,
            rot: (Math.random() - 0.5) * 0.45,
            vrot: (Math.random() - 0.5) * 1.1,
            alpha: 0.95,
            life: 0,
            maxLife: 1.5 + Math.random() * 0.9,
            color: i % 2 === 0 ? '#B82E62' : '#E36991',
          });
        }
      }

      function spawnSparkles(originU = 0.5, originV = 0.38, amount = 18) {
        for (let i = 0; i < amount; i++) {
          particles.push({
            kind: 'sparkle',
            x: originU + (Math.random() - 0.5) * 0.42,
            y: originV + (Math.random() - 0.5) * 0.45,
            vx: (Math.random() - 0.5) * 0.05,
            vy: -(0.04 + Math.random() * 0.08),
            size: 4 + Math.random() * 7,
            rot: Math.random() * Math.PI,
            vrot: (Math.random() - 0.5) * 2.5,
            alpha: 1,
            life: 0,
            maxLife: 0.9 + Math.random() * 0.85,
            color: i % 3 === 0 ? '#FFF7D6' : '#E7BE6A',
          });
        }
      }

      function spawnDust(u: number, v: number) {
        if (particles.length > 160) return;
        for (let i = 0; i < 2; i++) {
          particles.push({
            kind: 'dust',
            x: u + (Math.random() - 0.5) * 0.025,
            y: v + (Math.random() - 0.5) * 0.025,
            vx: (Math.random() - 0.5) * 0.04,
            vy: -0.04 - Math.random() * 0.05,
            size: 3 + Math.random() * 4.5,
            rot: Math.random() * Math.PI,
            vrot: (Math.random() - 0.5) * 3,
            alpha: 0.9,
            life: 0,
            maxLife: 0.65 + Math.random() * 0.45,
            color: i === 0 ? '#E8BF6E' : '#E686A4',
          });
        }
      }

      function drawParticles(dt: number, now: number) {
        if (!fxCtx || !fxCanvas) return;
        const w = fxCanvas.width;
        const h = fxCanvas.height;
        fxCtx.clearRect(0, 0, w, h);
        if (!particles.length) return;

        const dpr = Math.min(window.devicePixelRatio || 1, window.matchMedia('(pointer: coarse)').matches ? 1.25 : 2);

        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.life += dt;
          if (p.life >= p.maxLife) {
            particles.splice(i, 1);
            continue;
          }

          if (p.kind === 'petal') {
            p.vx += Math.sin(now * 0.0028 + i) * 0.08 * dt + (breezeRef.current ? 0.25 * dt : 0);
            p.vy = Math.min(0.42, p.vy + 0.16 * dt);
          } else if (p.kind === 'heart') {
            p.vx += Math.sin(now * 0.005 + i) * 0.06 * dt;
          }
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.rot += p.vrot * dt;

          if (p.kind === 'petal' && !p.poked && p.y > 0.16 && p.y < 0.72 && Math.abs(p.x - 0.5) < 0.28) {
            p.poked = true;
            poke(p.x, p.y, p.vx * 0.08, 0.05, 0.05);
          }

          const progress = p.life / p.maxLife;
          const fadeIn = Math.min(1, progress * 6);
          const fadeOut = Math.max(0, 1 - Math.max(0, (progress - 0.6) / 0.4));
          const a = p.alpha * fadeIn * fadeOut;

          const px = p.x * w;
          const py = p.y * h;
          const sz = p.size * dpr;

          fxCtx.save();
          fxCtx.translate(px, py);
          fxCtx.rotate(p.rot);
          fxCtx.globalAlpha = a;

          if (p.kind === 'petal') {
            fxCtx.fillStyle = p.color;
            fxCtx.beginPath();
            fxCtx.ellipse(0, 0, sz, sz * 0.58, 0, 0, Math.PI * 2);
            fxCtx.fill();
            fxCtx.fillStyle = 'rgba(255,255,255,0.22)';
            fxCtx.beginPath();
            fxCtx.ellipse(-sz * 0.2, -sz * 0.12, sz * 0.45, sz * 0.22, 0, 0, Math.PI * 2);
            fxCtx.fill();
          } else if (p.kind === 'heart') {
            fxCtx.fillStyle = p.color;
            fxCtx.beginPath();
            const s = sz * 0.55;
            fxCtx.moveTo(0, s * 0.4);
            fxCtx.bezierCurveTo(-s, -s * 0.4, -s * 1.1, s * 0.7, 0, s * 1.45);
            fxCtx.bezierCurveTo(s * 1.1, s * 0.7, s, -s * 0.4, 0, s * 0.4);
            fxCtx.fill();
          } else {
            fxCtx.fillStyle = p.color;
            fxCtx.beginPath();
            for (let k = 0; k < 8; k++) {
              const r = k % 2 === 0 ? sz : sz * 0.25;
              const ang = (k * Math.PI) / 4;
              const sx2 = Math.cos(ang) * r;
              const sy2 = Math.sin(ang) * r;
              if (k === 0) fxCtx.moveTo(sx2, sy2);
              else fxCtx.lineTo(sx2, sy2);
            }
            fxCtx.closePath();
            fxCtx.fill();
          }
          fxCtx.restore();
        }
      }

      // Textures
      const tex: Partial<Record<BrideFrameKey, WebGLTexture>> = {};
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

      const loadImage = (src: string) =>
        new Promise<HTMLImageElement | null>((resolve) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve(img);
          img.onerror = () => resolve(null);
          img.src = src;
        });

      let alphaMap: Uint8ClampedArray | null = null;

      function uploadFrame(name: BrideFrameKey, img: HTMLImageElement, captureHitMap = false) {
        if (destroyed) return;
        const { canvas: cutout, alphaMap: map } = buildCutoutCanvas(img, TEX_W);
        if (captureHitMap && map) alphaMap = map;
        const t = gl.createTexture();
        if (!t) return;
        gl.activeTexture(gl.TEXTURE5);
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cutout);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        tex[name] = t;
      }

      type Zone =
        | 'tikka'
        | 'eyeL'
        | 'eyeR'
        | 'nose'
        | 'mouth'
        | 'cheek'
        | 'chin'
        | 'necklace'
        | 'dupatta'
        | 'lehenga';

      const zoneAt = (u: number, v: number): Zone => {
        if (v < 0.22 && u > 0.43 && u < 0.57) return 'tikka';
        if (v >= 0.22 && v <= 0.275 && u >= 0.415 && u <= 0.485) return 'eyeL';
        if (v >= 0.22 && v <= 0.275 && u >= 0.515 && u <= 0.585) return 'eyeR';
        if (v > 0.24 && v < 0.305 && Math.abs(u - 0.5) < 0.032) return 'nose';
        if (v >= 0.30 && v <= 0.345 && Math.abs(u - 0.5) < 0.055) return 'mouth';
        if (v > 0.345 && v <= 0.39 && Math.abs(u - 0.5) < 0.065) return 'chin';
        if (v >= 0.22 && v <= 0.36 && u >= 0.38 && u <= 0.62) return 'cheek';
        if (v > 0.39 && v <= 0.50 && u >= 0.40 && u <= 0.62) return 'necklace';
        if (v > 0.50) return 'lehenga';
        return 'dupatta';
      };

      interface ActStep {
        face: BrideFrameKey;
        fade: number;
        hold: number;
        jolt?: [number, number, number, number, number];
        lean?: [number, number];
        call?: (now: number) => void;
      }

      let handHeld = false;
      let handGrip: false | 'on' | 'pull' | 'off' = false;
      let handFrom: [number, number] = [1.25, 0.72];
      let handTo: [number, number] = [1.25, 0.72];
      let flyFrom: [number, number] = [1.25, 0.08];
      let flyTo: [number, number] = [1.25, 0.08];
      let flyPos: [number, number] = [1.25, 0.08];
      let moveT = 0;
      let moveMs = 1;
      let lookAt: (() => [number, number]) | null = null;
      let shimmerStart = -1e6;

      const triggerShimmer = (now: number) => {
        shimmerStart = now;
        spawnSparkles(0.5, 0.44, 16);
      };

      const place = (el: SVGSVGElement, u: number, v: number) => {
        el.style.left = `${u * 100}%`;
        el.style.top = `${v * 100}%`;
      };
      const moveHand = (u: number, v: number, ms: number) => (now: number) => {
        handFrom = handTo;
        handTo = [u, v];
        moveT = now;
        moveMs = ms;
      };
      const moveFly = (u: number, v: number, ms: number) => (now: number) => {
        flyFrom = flyTo;
        flyTo = [u, v];
        moveT = now;
        moveMs = ms;
      };

      const buildAct = (name: string): ActStep[] => {
        if (name === 'flirt') {
          return [
            { face: 'wink', fade: 70, hold: 560 },
            { face: 'kiss', fade: 70, hold: 720, call: () => spawnHearts(0.5, 0.32, 5) },
            { face: 'shy', fade: 70, hold: 900 },
            { face: 'laugh', fade: 70, hold: 650 },
          ];
        }
        if (name === 'petals') {
          return [
            { face: 'starry', fade: 70, hold: 900, call: () => spawnPetals(22) },
            { face: 'laugh', fade: 70, hold: 950 },
            { face: 'shy', fade: 70, hold: 650 },
          ];
        }
        if (name === 'peek') {
          return [
            { face: 'lookLeft', fade: 65, hold: 600 },
            { face: 'lookRight', fade: 65, hold: 650 },
            { face: 'pout', fade: 65, hold: 750 },
            { face: 'laugh', fade: 70, hold: 700 },
          ];
        }
        if (name === 'butterfly') {
          flyTo = [1.18, 0.12];
          butterfly.style.opacity = '1';
          lookAt = () => flyPos;
          const hop = (u: number, v: number, ms: number): ActStep => ({
            face: 'rest',
            fade: 50,
            hold: ms,
            call: moveFly(u, v, ms * 0.9),
          });
          return [
            hop(0.76, 0.18, 650),
            hop(0.26, 0.24, 680),
            hop(0.5, 0.28, 560),
            { face: 'shock', fade: 65, hold: 850, jolt: [0.5, 0.28, 0, 0.25, 0.06] },
            { face: 'laugh', fade: 65, hold: 760, call: moveFly(1.22, 0.04, 680) },
            { face: 'shy', fade: 70, hold: 650 },
          ];
        }
        handTo = [1.15, 0.65];
        hand.style.opacity = '1';
        hand.classList.remove('shut');
        const g = (
          u: number,
          v: number,
          ms: number,
          face: BrideFrameKey,
          grip: false | 'on' | 'pull' | 'off'
        ): ActStep => ({
          face,
          fade: 70,
          hold: ms,
          call: (now) => {
            moveHand(u, v, ms * 0.8)(now);
            handGrip = grip;
          },
        });
        return [
          g(0.72, 0.52, 720, 'lookRight', false),
          g(0.72, 0.52, 240, 'shock', 'on'),
          g(0.86, 0.48, 580, 'shock', 'pull'),
          g(0.81, 0.54, 240, 'pout', 'pull'),
          g(1.18, 0.35, 860, 'laugh', 'off'),
          { face: 'shy', fade: 70, hold: 680 },
        ];
      };

      const ROTATION = ['flirt', 'petals', 'butterfly', 'peek', 'tug'];

      // State
      let ready = false;
      let tStart = 0;
      let last = performance.now();
      let pu = 0.5;
      let pv = 0.3;
      let cursorInside = 0;
      let onBride = false;
      let zone: Zone | null = null;
      let zoneSince = 0;
      let lastInput = -1e9;
      let awake = false;
      let pressed = false;
      let downAt = 0;
      let downU = 0;
      let downV = 0;
      let lastTapAt = 0;
      let lastX = 0;
      let lastY = 0;
      let speed = 0;
      let shake = 0;
      let moodFace: BrideFrameKey | null = null;
      let moodUntil = 0;
      let welcomeUntil = 0;
      let act: ActStep[] | null = null;
      let actI = 0;
      let actT = 0;
      let rotation: string[] = [];
      let nextIdle = 6500;
      let faceA: BrideFrameKey = 'closed';
      let faceB: BrideFrameKey = 'closed';
      let fadeT = 0;
      let fadeMs = 1;
      let nextBlink = 0;
      let blinkUntil = 0;
      let leanX = 0;
      let leanY = 0;
      let lvX = 0;
      let lvY = 0;
      let wantLean: [number, number] = [0, 0];
      let beforeMixSmooth = beforeModeRef.current ? 1 : 0;
      let prevCtaHover = false;
      let lastShakeBurst = 0;
      let lastDustAt = 0;
      let lastScroll = window.scrollY;
      let scrollUntil = 0;

      const show = (n: BrideFrameKey, ms: number, now: number) => {
        if (!tex[n] || n === faceB) return;
        faceA = (now - fadeT) / fadeMs > 0.5 ? faceB : faceA;
        faceB = n;
        fadeT = now;
        fadeMs = Math.min(70, Math.max(1, ms));
      };

      const endAct = () => {
        act = null;
        butterfly.style.opacity = '0';
        hand.style.opacity = '0';
        lookAt = null;
        wantLean = [0, 0];
        if (handHeld) {
          handHeld = false;
          handGrip = false;
          brush = null;
        }
      };

      const advance = (now: number) => {
        actI++;
        if (!act || actI >= act.length) {
          endAct();
          return;
        }
        const stepItem = act[actI];
        actT = now;
        show(stepItem.face, stepItem.fade, now);
        if (stepItem.jolt) poke(...stepItem.jolt);
        wantLean = stepItem.lean || [0, 0];
        if (stepItem.call) stepItem.call(now);
      };

      const startAct = (name: string, now: number) => {
        endAct();
        act = buildAct(name);
        actI = -1;
        actT = now;
        advance(now);
      };

      const wake = (now: number) => {
        lastInput = now;
        if (!awake) {
          awake = true;
          nextBlink = now + 1800;
        }
        nextIdle = 12000 + Math.random() * 6000;
      };

      outfitRippleTriggerRef.current = () => {
        const now = performance.now();
        wake(now);
        poke(0.28, 0.55, -0.07, 0.025, 0.15);
        poke(0.72, 0.55, 0.07, 0.025, 0.15);
        triggerShimmer(now);
      };

      // Build branded luxury Bridal Look Card PNG from live WebGL canvas
      const captureBridalCard = (meta: { outfitLabel: string; lightingLabel: string }) => {
        if (!ready || !canvas.width || !canvas.height) return null;
        const cardW = 720;
        const cardH = 960;
        const out = document.createElement('canvas');
        out.width = cardW;
        out.height = cardH;
        const ctx = out.getContext('2d');
        if (!ctx) return null;

        // Warm blush editorial background
        ctx.fillStyle = '#FDF6F7';
        ctx.fillRect(0, 0, cardW, cardH);

        // Subtle arch backdrop
        ctx.strokeStyle = '#EAD5DC';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cardW / 2, 340, 290, Math.PI, 0, false);
        ctx.lineTo(cardW / 2 + 290, cardH - 130);
        ctx.moveTo(cardW / 2 - 290, 340);
        ctx.lineTo(cardW / 2 - 290, cardH - 130);
        ctx.stroke();

        // Crop inner portrait area out of OVER=1.45 WebGL canvas
        const cropFrac = 1 / OVER;
        const sx0 = (canvas.width * (1 - cropFrac)) / 2;
        const sy0 = (canvas.height * (1 - cropFrac)) / 2;
        const sw = canvas.width * cropFrac;
        const sh = canvas.height * cropFrac;

        const targetH = 820;
        const targetW = targetH * (3 / 4);
        const dx = (cardW - targetW) / 2;
        const dy = 24;
        ctx.drawImage(canvas, sx0, sy0, sw, sh, dx, dy, targetW, targetH);

        // Clean luxury Polaroid footer strip
        ctx.fillStyle = '#FDF6F7';
        ctx.fillRect(0, cardH - 122, cardW, 122);
        ctx.strokeStyle = '#E6CFD6';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(44, cardH - 122);
        ctx.lineTo(cardW - 44, cardH - 122);
        ctx.stroke();

        ctx.fillStyle = '#24171B';
        ctx.font = '500 30px Georgia, serif';
        ctx.fillText(`The Bridal Edit — ${meta.outfitLabel}`, 44, cardH - 70);

        ctx.fillStyle = '#8E737D';
        ctx.font = '500 15px sans-serif';
        ctx.fillText(
          `BLOSSOM FAMILY SALON · RAJKOT   |   ${meta.lightingLabel.toUpperCase()} LIGHTING`,
          44,
          cardH - 36
        );

        return out.toDataURL('image/png');
      };

      actionsRef.current = {
        triggerWelcome: () => {
          const now=performance.now();wake(now);endAct();
          welcomeUntil=now+(reduced?1400:2400);
          moodFace='laugh';moodUntil=welcomeUntil;
          show('laugh',reduced?1:220,now);
          if(!reduced){spawnPetals(10);triggerShimmer(now);poke(.5,.3,0,.12,.12)}
          wrap.dataset.welcome='smiling';
          onReactionRef.current?.('Welcome to your bridal moment');
        },
        triggerPetals: () => {
          const now = performance.now();
          wake(now);
          endAct();
          spawnPetals(30);
          moodFace = 'starry';
          moodUntil = now + 1800;
          poke(0.5, 0.25, 0, 0.22, 0.18);
          onReactionRef.current?.('Rose petal shower');
        },
        triggerKiss: () => {
          const now = performance.now();
          wake(now);
          endAct();
          moodFace = 'kiss';
          moodUntil = now + 1500;
          spawnHearts(0.5, 0.32, 9);
          poke(0.5, 0.32, 0, -0.2, 0.08);
          onReactionRef.current?.('Flying bridal kiss');
        },
        triggerWink: () => {
          const now = performance.now();
          wake(now);
          endAct();
          moodFace = 'wink';
          moodUntil = now + 1400;
          spawnSparkles(0.45, 0.25, 8);
          onReactionRef.current?.('Playful bridal wink');
        },
        triggerSparkle: () => {
          const now = performance.now();
          wake(now);
          endAct();
          triggerShimmer(now);
          moodFace = 'starry';
          moodUntil = now + 1600;
          onReactionRef.current?.('Golden zari & kundan shimmer');
        },
        triggerLaugh: () => {
          const now = performance.now();
          wake(now);
          endAct();
          moodFace = 'laugh';
          moodUntil = now + 1500;
          poke(0.5, 0.34, 0, 0.32, 0.12);
          onReactionRef.current?.('Radiant bridal laugh');
        },
        captureSnapshot: (meta) => {
          const now = performance.now();
          wake(now);
          endAct();
          spawnSparkles(0.5, 0.35, 14);
          moodFace = 'starry';
          moodUntil = now + 1200;
          return captureBridalCard(meta);
        },
      };

      const toUv = (x: number, y: number): [number, number] => {
        const r = canvas.getBoundingClientRect();
        if (!r.width || !r.height) return [0.5, 0.5];
        return [
          ((x - r.left) / r.width - 0.5) * OVER + 0.5,
          ((y - r.top) / r.height - 0.5) * OVER + 0.5,
        ];
      };

      const solid = (u: number, v: number) =>
        Boolean(
          alphaMap &&
            u >= 0 &&
            v >= 0 &&
            u < 1 &&
            v < 1 &&
            alphaMap[(((v * 128) | 0) * 128 + ((u * 128) | 0)) * 4 + 3] > 35
        );

      const onPointerMove = (e: PointerEvent) => {
        if (wrap.closest('[inert]') || !visible) return;
        const now = performance.now();
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        [pu, pv] = toUv(e.clientX, e.clientY);
        if (!pressed) speed += Math.hypot(dx, dy) * 0.004;
        wake(now);
        if (act && !pressed) endAct();

        onBride = solid(pu, pv);
        const z = onBride ? zoneAt(pu, pv) : null;
        if (z !== zone) {
          zone = z;
          zoneSince = now;
        }
        wrap.style.cursor = pressed ? 'grabbing' : onBride ? 'grab' : '';

        if (glowTrailRef.current && pu > -0.1 && pu < 1.1 && pv > -0.1 && pv < 1.1 && now - lastDustAt > 24) {
          lastDustAt = now;
          spawnDust(pu, pv);
        }

        if (pressed) {
          const dx = pu - downU;
          const dy = pv - downV;
          const distance = Math.hypot(dx, dy);
          dragDistance = Math.max(dragDistance, distance);
          if (pullingCheek) {
            const scale = 0.012 / (0.024 + distance);
            cheekTargetX = dx * scale;
            cheekTargetY = dy * scale;
          }
        }
      };

      const onPointerDown = (e: PointerEvent) => {
        if (!e.isPrimary || e.button !== 0 || wrap.closest('[inert]')) return;
        const now = performance.now();
        const [u, v] = toUv(e.clientX, e.clientY);
        if (!solid(u, v)) return;
        wake(now);
        endAct();
        pressed = true;
        downAt = now;
        downU = u;
        downV = v;
        dragDistance = 0;
        speed = 0;
        shake = 0;
        pullingCheek = zoneAt(u, v) === 'cheek';
        if (pullingCheek) {
          cheekU = u;
          cheekV = v;
          cheekX = 0;
          cheekY = 0;
          cheekTargetX = 0;
          cheekTargetY = 0;
        }
        moodFace = null;
        wrap.setPointerCapture(e.pointerId);
        e.preventDefault();
      };

      const onPointerUp = (e: PointerEvent) => {
        if (!pressed || !e.isPrimary) return;
        const now = performance.now();
        const z = zoneAt(downU, downV);
        const held = now - downAt;
        const wasCheekPull = pullingCheek;
        pullingCheek = false;
        pressed = false;
        wrap.style.cursor = onBride ? 'grab' : '';

        if (e.type === 'pointercancel') return;
        if (dragDistance >= 0.018 || held >= 380) {
          if (wasCheekPull && dragDistance >= 0.018) onReactionRef.current?.('Gentle cheek pull');
          return;
        }

        if (now - lastTapAt < 340) {
          lastTapAt = 0;
          spawnPetals(24, downU, downV);
          moodFace = 'laugh';
          moodUntil = now + 1700;
          poke(downU, downV, 0, 0.55, 0.14);
          onReactionRef.current?.('Petal burst celebration!');
          return;
        }
        lastTapAt = now;

        if (z === 'lehenga' || z === 'dupatta') {
          const currentIdx = OUTFIT_ORDER.indexOf(outfitRef.current);
          const nextOutfit = OUTFIT_ORDER[(currentIdx + 1) % OUTFIT_ORDER.length];
          const meta = BRIDAL_OUTFITS.find((o) => o.id === nextOutfit);
          outfitRef.current = nextOutfit;
          onOutfitCycleRef.current?.(nextOutfit);
          poke(downU, downV, 0.3, -0.15, 0.22);
          triggerShimmer(now);
          onReactionRef.current?.(`Couture drape: ${meta?.label ?? nextOutfit}`);
          return;
        }

        if (z === 'tikka' || z === 'necklace') {
          triggerShimmer(now);
          moodFace = 'starry';
          moodUntil = now + 1450;
          poke(downU, downV, 0, 0.28, 0.08);
          onReactionRef.current?.('Kundan jewelry shimmer');
          return;
        }

        if (z === 'eyeL' || z === 'eyeR') {
          moodFace = 'wink';
          moodUntil = now + 1300;
          spawnSparkles(downU, downV, 7);
          onReactionRef.current?.('Playful bridal wink');
        } else if (z === 'mouth') {
          moodFace = 'kiss';
          moodUntil = now + 1450;
          spawnHearts(0.5, 0.32, 8);
          onReactionRef.current?.('Flying bridal kiss');
        } else if (z === 'cheek') {
          moodFace = 'pout';
          moodUntil = now + 1400;
          onReactionRef.current?.('Cute puffed-cheek tease');
        } else if (z === 'nose') {
          moodFace = 'shy';
          moodUntil = now + 1300;
          onReactionRef.current?.('Shy bridal blush');
        } else {
          moodFace = 'laugh';
          moodUntil = now + 1400;
          onReactionRef.current?.('Radiant bridal laugh');
        }
        poke(downU, downV, 0, 0.45, 0.075);
      };

      const onPointerLeave = () => {
        zone = null;
        onBride = false;
      };

      const onScroll = () => {
        const now = performance.now();
        if (Math.abs(window.scrollY - lastScroll) > 3) {
          scrollUntil = now + 450;
          lastScroll = window.scrollY;
        }
      };

      window.addEventListener('pointermove', onPointerMove, { passive: true });
      wrap.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onPointerUp);
      document.addEventListener('pointerleave', onPointerLeave);
      window.addEventListener('scroll', onScroll, { passive: true });

      let visible = true;
      const io = new IntersectionObserver(
        (entries) => {
          visible = entries[0]?.isIntersecting ?? true;
        },
        { threshold: 0 }
      );
      io.observe(canvas);

      const syncCanvasSizes = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, window.matchMedia('(pointer: coarse)').matches ? 1.25 : 2);
        const rect = canvas.getBoundingClientRect();
        if (rect.width && rect.height) {
          canvas.width = Math.round(rect.width * dpr);
          canvas.height = Math.round(rect.height * dpr);
          gl.viewport(0, 0, canvas.width, canvas.height);
        }
        const fxRect = fxCanvas.getBoundingClientRect();
        if (fxRect.width && fxRect.height) {
          fxCanvas.width = Math.round(fxRect.width * dpr);
          fxCanvas.height = Math.round(fxRect.height * dpr);
        }
      };

      const ro = new ResizeObserver(syncCanvasSizes);
      ro.observe(canvas);
      ro.observe(fxCanvas);

      const frame = (now: number) => {
        if (destroyed) return;
        rafId = window.requestAnimationFrame(frame);
        const dt = Math.min(0.04, (now - last) / 1000);
        last = now;
        if (!ready || !visible || wrap.closest('[inert]')) return;

        const f = (r: number) => 1 - Math.exp(-dt * r);

        const targetBefore = beforeModeRef.current ? 1 : 0;
        beforeMixSmooth += (targetBefore - beforeMixSmooth) * f(8);

        const wantCursorActive = onBride || beforeModeRef.current ? 1 : 0;
        cursorInside += (wantCursorActive - cursorInside) * f(7);

        if (ctaHoverRef.current && !prevCtaHover) {
          moodFace = 'starry';
          moodUntil = now + 1e7;
          triggerShimmer(now);
        } else if (!ctaHoverRef.current && prevCtaHover) {
          moodFace = 'laugh';
          moodUntil = now + 950;
        }
        prevCtaHover = ctaHoverRef.current;

        if (breezeRef.current && !reduced) {
          const waveY = 0.28 + ((now * 0.00045) % 0.65);
          const gust = Math.sin(now * 0.0038) * 0.095 + 0.045;
          poke(0.24, waveY, gust, 0.015, 0.16);
          poke(0.76, waveY, gust * 0.9, -0.015, 0.16);
        }

        speed *= Math.exp(-dt * 6);
        shake += ((speed > 1.55 ? 1 : 0) - shake) * f(speed > 1.55 ? 1.3 : 1.0);
        if (shake > 0.55) {
          if (now - lastShakeBurst > 900) {
            lastShakeBurst = now;
            spawnPetals(8);
          }
        }

        if (act) {
          if (now - actT > act[actI].hold) advance(now);
        } else if (
          !reduced &&
          !pressed &&
          !beforeModeRef.current &&
          tStart &&
          now - Math.max(lastInput, tStart) > nextIdle
        ) {
          if (!rotation.length) rotation = [...ROTATION];
          startAct(rotation.shift()!, now);
          lastInput = now;
          nextIdle = 12000 + Math.random() * 6000;
          if (!awake) wake(now);
        }

        const mk = Math.min(1, (now - moveT) / moveMs);
        const me = mk * mk * (3 - 2 * mk);
        flyPos = [
          flyFrom[0] + (flyTo[0] - flyFrom[0]) * me + Math.sin(now * 0.02) * 0.01,
          flyFrom[1] + (flyTo[1] - flyFrom[1]) * me + Math.cos(now * 0.026) * 0.01,
        ];
        place(butterfly, flyPos[0], flyPos[1]);

        const hp: [number, number] = [
          handFrom[0] + (handTo[0] - handFrom[0]) * me,
          handFrom[1] + (handTo[1] - handFrom[1]) * me,
        ];
        place(hand, hp[0], hp[1]);
        if (handGrip === 'on' && !handHeld) {
          takeHold(hp[0], hp[1], 0.2);
          handHeld = true;
          hand.classList.add('shut');
          handGrip = 'pull';
        }
        if (handHeld && brush) {
          brush.px = hp[0] - brush.u;
          brush.py = hp[1] - brush.v;
        }
        if (handGrip === 'off' && handHeld) {
          handHeld = false;
          brush = null;
          hand.classList.remove('shut');
          handGrip = false;
        }

        const baseLookFrame = OUTFIT_FRAME_MAP[outfitRef.current];

        let desired: BrideFrameKey | null = baseLookFrame;
        if (pressed) {
          desired = null;
        } else if(now<welcomeUntil&&!pressed){
          desired='laugh';
        } else if (act) {
          desired = null;
        } else if (moodFace && now < moodUntil) {
          desired = moodFace;
        } else if (shake > 0.6) {
          desired = 'laugh';
        } else if (zone && now - zoneSince > 85) {
          if (zone === 'eyeL' || zone === 'eyeR') desired = 'wink';
          else if (zone === 'mouth') desired = 'kiss';
          else if (zone === 'tikka' && now - zoneSince < 260) desired = 'starry';
        }

        if (desired === baseLookFrame) {
          if (!awake) {
            desired = 'closed';
          } else if (now < blinkUntil) {
            desired = 'closed';
          } else if (now < scrollUntil) {
            desired = 'shy';
          } else {
            const targetX = lookAt ? lookAt()[0] - 0.5 : pu - 0.5;
            if (targetX < -0.12 && tex.lookLeft) desired = 'lookLeft';
            else if (targetX > 0.12 && tex.lookRight) desired = 'lookRight';
            else desired = baseLookFrame;

            if (now > nextBlink) {
              blinkUntil = now + 150;
              nextBlink = now + 2400 + Math.random() * 3200;
              desired = 'closed';
            }
          }
        }

        if (desired) {
          show(desired, desired === 'closed' ? 45 : 70, now);
        }

        const breezeLean = breezeRef.current ? Math.sin(now * 0.0022) * 0.004 : 0;
        cheekX += ((pullingCheek ? cheekTargetX : 0) - cheekX) * f(24);
        cheekY += ((pullingCheek ? cheekTargetY : 0) - cheekY) * f(24);
        const tx = (brush?.px ?? 0) * 0.14 + wantLean[0] + breezeLean;
        const ty = (brush?.py ?? 0) * 0.14 + wantLean[1];
        gl.uniform4f(U.cheekPull, cheekU, cheekV, cheekX, cheekY);
        lvX += ((tx - leanX) * 70 - lvX * 8) * dt;
        lvY += ((ty - leanY) * 70 - lvY * 8) * dt;
        leanX += lvX * dt;
        leanY += lvY * dt;

        simLeft += dt;
        let steps = 0;
        while (simLeft >= H && steps < 9) {
          step(H);
          simLeft -= H;
          steps++;
        }
        if (steps === 9) simLeft = 0;

        for (let j = 0; j < M; j++) {
          for (let i = 0; i < M; i++) {
            const k = j * M + i;
            const edge = i === 0 || j === 0 || i === N || j === N;
            sx[k] = edge
              ? ux[k]
              : (ux[k] * 4 + ux[k - 1] + ux[k + 1] + ux[k - M] + ux[k + M]) / 8;
            sy[k] = edge
              ? uy[k]
              : (uy[k] * 4 + uy[k - 1] + uy[k + 1] + uy[k - M] + uy[k + M]) / 8;
          }
        }
        untangle();

        for (let k = 0, o = 0; k < count; k++) {
          dyn[o++] = sx[k];
          dyn[o++] = sy[k];
          const r = k % M;
          const c = (k / M) | 0;
          let sh = 1;
          if (r > 0 && r < N && c > 0 && c < N) {
            sh = Math.max(
              0.88,
              Math.min(1.14, 1 - (sx[k + 1] - sx[k - 1] + (sy[k + M] - sy[k - M])) * 1.65)
            );
          }
          dyn[o++] = sh;
        }

        if(wrap.dataset.welcome==='smiling'&&now>=welcomeUntil)wrap.dataset.welcome='complete';
        if(wrap.dataset.expression!==faceB)wrap.dataset.expression=faceB;
        if(wrap.dataset.outfit!==outfitRef.current)wrap.dataset.outfit=outfitRef.current;
        const currentAct=act?'playing':'idle';
        if(wrap.dataset.animation!==currentAct)wrap.dataset.animation=currentAct;
        gl.bindBuffer(gl.ARRAY_BUFFER, dynBuf);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, dyn);

        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex[faceA] || tex.rest || null);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, tex[faceB] || tex.rest || null);
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, tex.before || tex.rest || null);

        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D,tex[baseLookFrame]||tex.rest||null);
        gl.uniform2f(
          U.gazeFrames,
          faceA === 'lookLeft' || faceA === 'lookRight' ? 1 : 0,
          faceB === 'lookLeft' || faceB === 'lookRight' ? 1 : 0
        );
        const lightingIdx =
          lightingRef.current === 'golden' ? 1 : lightingRef.current === 'candle' ? 2 : 0;
        const shimmerElapsed = (now - shimmerStart) / 950;
        const shimmerPos =
          shimmerElapsed >= 0 && shimmerElapsed <= 1.2 ? -0.3 + shimmerElapsed * 1.8 : -1.0;

        gl.uniform1f(U.fade, Math.min(1, (now - fadeT) / fadeMs));
        gl.uniform1f(U.beforeMix, beforeMixSmooth);
        gl.uniform1f(U.splitMode, compareModeRef.current === 'split' ? 1 : 0);
        gl.uniform1f(U.splitX, splitPosRef.current);
        gl.uniform2f(U.lean, leanX, leanY);
        gl.uniform2f(U.cursorUv, pu, pv);
        gl.uniform1f(U.cursorActive, cursorInside);
        gl.uniform1f(U.lightingMode, lightingIdx);
        gl.uniform1f(U.glowLevel, glowIntensityRef.current);
        gl.uniform1f(U.shimmerPos, shimmerPos);
        gl.uniform1f(U.timeSec, now * 0.001);
        gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
        if (fallback && !fallback.style.visibility) fallback.style.visibility = 'hidden';

        drawParticles(dt, now);
      };

      (async () => {
        const restImg = await loadImage(BRIDE_FRAMES.rest);
        if (destroyed || !restImg) return;
        uploadFrame('rest', restImg, true);
        faceA = 'rest';
        faceB = 'rest';
        syncCanvasSizes();
        ready = true;
        canvas.dataset.ready='true';
        if(pendingWelcome.current){pendingWelcome.current=false;actionsRef.current.triggerWelcome()}
        tStart = performance.now();
        rafId = window.requestAnimationFrame(frame);

        const otherKeys: BrideFrameKey[] = [
          'laugh',
          'closed',
          'before',
          'lookPastel',
          'lookIvory',
          'lookEmerald',
          'lookLeft',
          'lookRight',
          'wink',
          'shock',
          'kiss',
          'shy',
          'pout',
          'starry',
        ];
        await Promise.all(
          otherKeys.map(async (key) => {
            const img = await loadImage(BRIDE_FRAMES[key]);
            if (img && !destroyed) uploadFrame(key, img);
          })
        );
      })();

      return () => {
        destroyed = true;
        delete canvas.dataset.ready;
        if (fallback) fallback.style.visibility = '';
        window.cancelAnimationFrame(rafId);
        window.removeEventListener('pointermove', onPointerMove);
        wrap.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);
        document.removeEventListener('pointerleave', onPointerLeave);
        window.removeEventListener('scroll', onScroll);
        io.disconnect();
        ro.disconnect();
      };
    }, []);

    return (
      <div ref={wrapRef} className="bride-portrait-wrap w-full">
        <div className="bride-portrait-inner">
          <img
            ref={fallbackRef}
            src={BRIDE_FRAMES.rest}
            alt="Indian Bride in Embroidered Bridal Lehenga"
            width={768}
            height={1024}
            fetchPriority="high"
            referrerPolicy="no-referrer"
          />
          <canvas ref={canvasRef} className="bride-gl-canvas" aria-hidden="true" />
          <canvas
            ref={fxCanvasRef}
            className="absolute inset-0 w-full h-full pointer-events-none z-20"
            aria-hidden="true"
          />
          <div className="bride-props-layer" aria-hidden="true">
            <svg ref={butterflyRef} className="bride-prop-butterfly" viewBox="0 0 32 32">
              <path
                className="wing"
                d="M15 16C11.5 9.5 4.2 8.2 2 13.2c2.4 4.8 9.8 5.2 13 2.8z"
              />
              <path
                className="wing r"
                d="M17 16c3.5-6.5 10.8-7.8 13-2.8-2.4 4.8-9.8 5.2-13 2.8z"
              />
              <ellipse cx="16" cy="18.5" rx="2.3" ry="5.2" />
              <circle cx="16" cy="12" r="2.2" />
            </svg>
            <svg ref={handRef} className="bride-prop-hand" viewBox="0 0 32 32">
              <path
                className="open"
                d="M10.500 16.500V8.200a1.800 1.800 0 0 1 3.600 0V14v-8a1.800 1.800 0 0 1 3.600 0V14 7a1.800 1.800 0 0 1 3.600 0v8-5a1.800 1.800 0 0 1 3.600 0v10.500c0 5-3.400 8.500-8.400 8.500-3.600 0-5.700-1.600-7.600-4.600l-3.500-5.600c-.6-1 .1-2.200 1.200-2.400 1-.2 1.900.2 2.600 1z"
              />
              <path
                className="grab"
                d="M10.500 17v-3.300a1.800 1.800 0 0 1 3.600 0V14v-1.800a1.800 1.800 0 0 1 3.600 0V14v-1.300a1.800 1.800 0 0 1 3.600 0V14v-.3a1.800 1.800 0 0 1 3.600 0v6.800c0 5-3.400 8.500-8.400 8.500-3.600 0-5.700-1.600-7.600-4.600l-2.300-3.700c-.6-1 .1-2.200 1.200-2.400 1-.2 1.900.2 2.700 1z"
              />
            </svg>
          </div>
        </div>
      </div>
    );
  }
);
