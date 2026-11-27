import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { CurtainMotionState, WebGLCapabilitiesInfo } from './types';

interface CurtainReferenceSceneProps {
  referenceTextureUrl: string;
  motionRef: React.MutableRefObject<CurtainMotionState>;
  capabilities: WebGLCapabilitiesInfo;
  reducedMotion: boolean;
  isHidden: boolean;
  onSettledHiddenChange?: (hidden: boolean) => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

interface ReferencePanelsRigProps {
  referenceTextureUrl: string;
  motionRef: React.MutableRefObject<CurtainMotionState>;
  capabilities: WebGLCapabilitiesInfo;
  reducedMotion: boolean;
  isHidden: boolean;
  onSettledHiddenChange?: (hidden: boolean) => void;
}

/**
 * Real-Time Deformable Silk Cloth Vertex Shader
 *
 * Combines TWO independent, simultaneous animation systems without conflict:
 * A. Continuous Idle Airflow (driven strictly by uTime):
 *    - Top edge firmly anchored like a real hanging curtain (v = 1.0 -> near-zero motion)
 *    - Middle fabric gently sways (~0.8–1.2% viewport width) while keeping BLOSSOM crisp & readable
 *    - Bottom hem moves freely (~1.5–2.1% viewport width) with secondary flutter
 *    - 4 asynchronous multi-frequency traveling waves (0.21 Hz, 0.38 Hz, 0.49 Hz, 0.56 Hz)
 *      so individual folds respond differently to airflow instead of moving in sync
 *    - Continuous across the center seam (globalU = 0.5) so both panels sway seamlessly as one when closed
 *
 * B. Scroll-Controlled Reveal (driven strictly by GSAP ScrollTrigger uProgress / uVelocity):
 *    - Separates both panels cleanly from center (x = 0), splitting BLOSSOM with the cloth
 *    - Physically gathers fabric toward opposite edges with top-leads-bottom drape lag & inertia
 *
 * Computes exact finite-difference deformed 3D normals so highlights and shadows react
 * dynamically to every breeze ripple and fold curvature change in real time.
 */
const referenceVertexShader = /* glsl */ `
  uniform float uProgress;
  uniform float uVelocity;
  uniform float uTime;
  uniform float uSide;           // -1.0 = left panel, +1.0 = right panel
  uniform vec2 uViewportSize;
  uniform float uReducedMotion;

  varying float vGlobalU;
  varying float vVerticalV;
  varying float vPanelS;
  varying float vGather;
  varying float vInnerCurve;
  varying vec3 vDeformedNormal;
  varying vec3 vWorldPos;
  varying float vWaveCurvature;

  const float PI = 3.14159265359;

  vec3 evaluateClothPosition(
    float s,
    float v,
    out float gatherOut,
    out float innerCurveOut,
    out float curvatureOut
  ) {
    float p = clamp(uProgress, 0.0, 1.0);
    float motionScale = mix(1.0, 0.0, uReducedMotion);
    float t = uTime;

    // Slight overscan past viewport borders so swaying folds never expose edge gaps
    float halfW = uViewportSize.x * 0.535;
    float fullH = uViewportSize.y * 1.05;

    // Continuous global coordinate across both panels (left: 0..0.5, right: 0.5..1.0)
    float globalU = (uSide < 0.0) ? (0.5 * s) : (1.0 - 0.5 * s);

    // -------------------------------------------------------------------------
    // System B: Scroll-Controlled Opening & Gathering (GSAP ScrollTrigger)
    // -------------------------------------------------------------------------
    float openLinear = clamp(p / 0.95, 0.0, 1.0);
    float openCurve = mix(openLinear, pow(openLinear, 1.08), 0.35);

    float drapeEnvelope = sin(openLinear * PI);
    float hang = 1.0 - v; // 0.0 at pinned top track -> 1.0 at free bottom hem
    float lowerWeight = pow(hang, 1.38);
    float innerWeight = pow(s, 1.15);

    float drapeLag = drapeEnvelope * lowerWeight * innerWeight * 0.17;
    float velDrag = clamp(uVelocity, -0.85, 0.85) * lowerWeight * innerWeight * 0.05 * motionScale;

    float localOpen = clamp(openCurve - drapeLag + velDrag, 0.0, 1.0);
    gatherOut = localOpen;
    innerCurveOut = drapeEnvelope * smoothstep(0.68, 1.0, s);

    // Light-tight center seal strictly when closed (p ~ 0)
    float seamSeal = (1.0 - smoothstep(0.0, 0.006, p)) * 0.003 * halfW;

    // Outer anchor shifts outward as inner edge sweeps past viewport border
    float outerX = uSide * (halfW + localOpen * uViewportSize.x * 0.22);
    float innerX = uSide * (-seamSeal + localOpen * uViewportSize.x * 0.57);

    // Physical non-linear horizontal gathering when opening
    float gatheredS = mix(s, pow(s, 0.86), localOpen * 0.78);
    float baseX = mix(outerX, innerX, gatheredS);
    float baseY = (v - 0.5) * fullH;

    // -------------------------------------------------------------------------
    // System A: Continuous Living Silk Airflow (Independent of Scroll)
    // -------------------------------------------------------------------------
    // Top edge anchored firmly; middle sways smoothly; bottom edge moves with greatest freedom
    float hangFreedom = pow(hang, 1.28);
    float bottomFreedom = pow(smoothstep(0.46, 0.0, v), 1.40);

    // Soften only high-frequency micro-shear right over BLOSSOM so letters stay crisp & intact
    // while smoothly riding the broad silk waves
    float logoFocus =
      exp(-pow((globalU - 0.50) / 0.22, 2.0)) *
      exp(-pow((v - 0.52) / 0.14, 2.0));
    float fineShearProtect = mix(1.0, 0.42, logoFocus);

    // As cloth compresses tightly near 85-100%, gently damp lateral sway proportionally
    float gatherSwayScale = mix(1.0, 0.55, localOpen);

    // Wave 1: Primary slow salon breeze (~0.21 Hz, traveling left -> right)
    float ph1 = globalU * 5.6 - t * 1.32 + v * 1.35;
    float w1 = sin(ph1);
    float w1Cos = cos(ph1);

    // Wave 2: Asynchronous cross-draft (~0.38 Hz, oblique counter-traveling)
    float ph2 = globalU * 10.4 + v * 2.9 + t * 2.38;
    float w2 = sin(ph2);
    float w2Cos = cos(ph2);

    // Wave 3: Individual fold breathing & tension shift (~0.49 Hz)
    float ph3 = globalU * 18.2 - t * 3.08 + v * 2.4 + sin(globalU * 6.5) * 1.1;
    float w3 = sin(ph3);
    float w3Cos = cos(ph3);

    // Wave 4: Secondary lower-hem flutter (~0.56 Hz)
    float ph4 = globalU * 14.5 - t * 3.52 + cos(globalU * 8.0 + t * 1.1) * 0.6;
    float w4 = sin(ph4);

    // Horizontal fold-by-fold swaying:
    // Mid-section (~v=0.5): ~0.9–1.3% of viewport width; Bottom (~v=0.0): ~1.6–2.2% of viewport width
    float swayX = (
      w1 * 0.0115 +
      w2 * 0.0062 +
      w3 * 0.0032 * fineShearProtect
    ) * uViewportSize.x * hangFreedom * gatherSwayScale;

    swayX += w4 * 0.0058 * uViewportSize.x * bottomFreedom * gatherSwayScale;

    // Volumetric Z-billowing across traveling air currents
    float zScale = min(uViewportSize.x * 0.11, 0.95);
    float billowZ = (
      w1Cos * 0.25 +
      w2Cos * 0.145 +
      w3Cos * 0.082 * (0.65 + 0.35 * fineShearProtect)
    ) * zScale * hangFreedom;

    billowZ += sin(globalU * 20.0 + t * 3.25) * 0.095 * zScale * bottomFreedom;

    // Scroll-induced dynamic billowing when panels sweep rapidly through the air
    float scrollBillowZ =
      sin(s * 9.0 - p * 8.5) * 0.085 * abs(uVelocity) * hangFreedom * zScale +
      sin(s * PI * 0.5) * drapeEnvelope * 0.26 * zScale;

    // Subtle physical vertical lift/tension response as fabric billows outward
    float tensionY =
      (w1 * 0.0032 + w2 * 0.0018) * fullH * hangFreedom -
      abs(billowZ) * 0.018 * hangFreedom;

    float x = baseX + swayX * motionScale;
    float y = baseY + tensionY * motionScale;
    float z = billowZ * motionScale + scrollBillowZ;

    // Export smooth wave curvature signal for subtle tension shading in fragment shader
    curvatureOut = (w1Cos * 0.55 + w2Cos * 0.35 + w3Cos * 0.20) * hangFreedom * motionScale;

    return vec3(x, y, z);
  }

  void main() {
    float s = (uSide < 0.0) ? uv.x : (1.0 - uv.x);
    float v = uv.y;

    float gather = 0.0;
    float innerCurve = 0.0;
    float curvature = 0.0;
    vec3 pos = evaluateClothPosition(s, v, gather, innerCurve, curvature);

    // Exact finite-difference surface normal for real-time dynamic silk lighting & highlights
    float epsS = 0.008;
    float epsV = 0.010;
    float dG, dI, dC;
    vec3 posS1 = evaluateClothPosition(min(1.0, s + epsS), v, dG, dI, dC);
    vec3 posS0 = evaluateClothPosition(max(0.0, s - epsS), v, dG, dI, dC);
    vec3 posV1 = evaluateClothPosition(s, min(1.0, v + epsV), dG, dI, dC);
    vec3 posV0 = evaluateClothPosition(s, max(0.0, v - epsV), dG, dI, dC);

    vec3 dS = posS1 - posS0;
    vec3 dV = posV1 - posV0;
    // Flip cross sign by -uSide so BOTH left and right panels face +Z cleanly
    vec3 localNormal = normalize(cross(dS, dV) * (-uSide));

    vec4 worldPosition = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPosition.xyz;
    vDeformedNormal = normalize(mat3(modelMatrix) * localNormal);

    vGlobalU = (uSide < 0.0) ? (0.5 * s) : (1.0 - 0.5 * s);
    vVerticalV = v;
    vPanelS = s;
    vGather = gather;
    vInnerCurve = innerCurve;
    vWaveCurvature = curvature;

    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

/**
 * Real-Time Silk Lighting & Studio Reference Fragment Shader
 *
 * - Preserves the exact blush-pink velvet/silk colors, folds, and BLOSSOM logo 1:1
 * - Zero overexposure, zero bloom, zero mesh/grid pattern, 100% solid opaque
 * - Computes differential studio lighting & traveling silk sheen directly from the live
 *   deformed vertex normal (vDeformedNormal), so highlights glide across fold crests and
 *   shadows naturally deepen/brighten as the cloth moves!
 */
const referenceFragmentShader = /* glsl */ `
  uniform sampler2D uReferenceMap;
  uniform sampler2D uLogoMap;
  uniform vec2 uViewportSize;
  uniform float uImageAspect;   // Cropped curtain aspect (~1.899)
  uniform float uCropBottomV;   // Bottom crop above floor reflection (0.065)

  varying float vGlobalU;
  varying float vVerticalV;
  varying float vPanelS;
  varying float vGather;
  varying float vInnerCurve;
  varying vec3 vDeformedNormal;
  varying vec3 vWorldPos;
  varying float vWaveCurvature;

  void main() {
    float viewAspect = max(uViewportSize.x / max(uViewportSize.y, 0.001), 0.35);

    // Exact aspect-preserving cover UV crop centered on u=0.5 (seam & BLOSSOM logo)
    float scaleU = 1.0;
    float scaleV = 1.0;

    if (viewAspect > uImageAspect) {
      scaleV = uImageAspect / viewAspect;
    } else {
      scaleU = max(viewAspect / uImageAspect, 0.48);
    }

    // Account for the tiny 3.5% outer horizontal overscan so BLOSSOM stays at exact native scale
    float overscanU = (vGlobalU - 0.5) * 1.06 + 0.5;
    float mappedU = (overscanU - 0.5) * scaleU + 0.5;
    float croppedV = (vVerticalV - 0.5) * scaleV + 0.5;
    float mappedV = uCropBottomV + clamp(croppedV, 0.0, 1.0) * (1.0 - uCropBottomV);

    vec2 sampleUv = vec2(clamp(mappedU, 0.001, 0.999), clamp(mappedV, uCropBottomV, 0.999));

    // Exact studio photograph color (preserves original blush-pink silk & BLOSSOM fidelity)
    vec3 baseColor = texture2D(uReferenceMap, sampleUv).rgb;
    // Replace the demo artwork with the actual vector wordmark on the same cloth UVs.
    float oldArtworkMask = smoothstep(0.285,0.315,sampleUv.x)*(1.0-smoothstep(0.69,0.72,sampleUv.x))*smoothstep(0.40,0.435,sampleUv.y)*(1.0-smoothstep(0.59,0.62,sampleUv.y));
    vec3 cleanSilk = texture2D(uReferenceMap, vec2(sampleUv.x, min(0.97,sampleUv.y+0.24))).rgb;
    baseColor = mix(baseColor,cleanSilk,oldArtworkMask);
    float logoWidth = viewAspect < 0.85 ? 0.78 : 0.42;
    float logoHeight = logoWidth * viewAspect / 4.6;
    vec2 logoUv = vec2((vGlobalU-0.5)/logoWidth+0.5,(vVerticalV-0.52)/logoHeight+0.5);
    float insideLogo = step(0.0,logoUv.x)*step(logoUv.x,1.0)*step(0.0,logoUv.y)*step(logoUv.y,1.0);
    vec4 logo = texture2D(uLogoMap,clamp(logoUv,0.001,0.999));
    vec4 shadowLogo = texture2D(uLogoMap,clamp(logoUv+vec2(-0.003,0.012),0.001,0.999));
    baseColor *= 1.0-shadowLogo.a*insideLogo*0.13;
    baseColor = mix(baseColor,logo.rgb,logo.a*insideLogo);
    float luma = dot(baseColor, vec3(0.299, 0.587, 0.114));

    // Mask isolates luminous silk folds from the deep plum BLOSSOM embroidery
    // so specular sheen glides naturally over silk without washing out the dark letters
    float silkHighlightMask = smoothstep(0.22, 0.72, luma);

    // -------------------------------------------------------------------------
    // Real-Time Dynamic Lighting Response Driven by Deformed Cloth Normals
    // -------------------------------------------------------------------------
    vec3 N = normalize(vDeformedNormal);
    if (!gl_FrontFacing) N = -N;
    vec3 Nrest = vec3(0.0, 0.0, 1.0);
    vec3 V = normalize(cameraPosition - vWorldPos);

    // Soft studio key light (upper-left) & subtle warm rose fill (right) matching the reference photo
    vec3 Lkey = normalize(vec3(-0.52, 0.44, 0.73));
    vec3 Lrim = normalize(vec3( 0.58, 0.26, 0.77));

    // Differential diffuse shift relative to flat rest state (mean = 0 -> zero overexposure!)
    float keyDelta = dot(N, Lkey) - dot(Nrest, Lkey);
    float rimDelta = dot(N, Lrim) - dot(Nrest, Lrim);
    float lightingShift = keyDelta * 0.44 + rimDelta * 0.16;

    // Dynamic traveling silk specular sheen across crests as folds tilt toward the key light
    vec3 Hkey = normalize(Lkey + V);
    float liveSpec = pow(max(dot(N, Hkey), 0.0), 16.0);
    float restSpec = pow(max(dot(Nrest, Hkey), 0.0), 16.0);
    float specDelta = liveSpec - restSpec;

    // Apply natural shadow deepening & luminous highlight shift along moving cloth curvature
    vec3 color = baseColor;
    // Deepen shadows with a subtle warm dusty-rose tint when folds curve away from light
    vec3 shadowTint = mix(vec3(0.95, 0.87, 0.91), vec3(1.0), smoothstep(-0.22, 0.18, lightingShift));
    color *= shadowTint * (1.0 + lightingShift * (0.26 + 0.22 * silkHighlightMask));

    // Subtle fabric tension curvature shading (convex billowing catches light, concave softens)
    color *= 1.0 + vWaveCurvature * 0.045 * (0.4 + 0.6 * silkHighlightMask);

    // Pearlescent champagne-blush silk sheen shift as waves glide across the folds
    vec3 silkSheenTint = vec3(1.00, 0.94, 0.96);
    color += silkSheenTint * max(specDelta, 0.0) * 0.24 * silkHighlightMask;
    color -= vec3(0.04, 0.055, 0.048) * max(-specDelta, 0.0) * 0.22 * silkHighlightMask;

    // -------------------------------------------------------------------------
    // Gathering Shadow Contrast & Inner Parting Fold Polish (During Scroll)
    // -------------------------------------------------------------------------
    float gatherCreviceShade = mix(1.0, 0.84 + 0.19 * smoothstep(0.32, 0.85, luma), vGather * 0.68);
    color *= gatherCreviceShade;

    float edgeHighlight = smoothstep(0.91, 0.985, vPanelS) * (1.0 - smoothstep(0.985, 1.0, vPanelS));
    float edgeRollShadow = smoothstep(0.975, 1.0, vPanelS) * vInnerCurve;
    color += vec3(0.055, 0.038, 0.045) * edgeHighlight * vInnerCurve;
    color *= 1.0 - edgeRollShadow * 0.18;

    // 100% solid opaque silk fabric (zero transparency!)
    gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
  }
`;

function SoftwareGlPacer({ active }: { active: boolean }) {
  const { gl, invalidate } = useThree();

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    let timerId = 0;

    const context = gl.getContext() as WebGL2RenderingContext | WebGLRenderingContext;
    const isWebGL2 =
      typeof WebGL2RenderingContext !== 'undefined' &&
      context instanceof WebGL2RenderingContext;

    const scheduleNext = () => {
      if (cancelled) return;
      if (isWebGL2) {
        const sync = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
        context.flush();
        const poll = () => {
          if (cancelled) {
            if (sync) context.deleteSync(sync);
            return;
          }
          const status = sync
            ? context.getSyncParameter(sync, context.SYNC_STATUS)
            : context.SIGNALED;
          if (status === context.UNSIGNALED) {
            timerId = window.setTimeout(poll, 8);
          } else {
            if (sync) context.deleteSync(sync);
            timerId = window.setTimeout(() => {
              if (!cancelled) {
                invalidate();
                scheduleNext();
              }
            }, 80);
          }
        };
        timerId = window.setTimeout(poll, 8);
      } else {
        timerId = window.setTimeout(() => {
          if (!cancelled) {
            invalidate();
            scheduleNext();
          }
        }, 90);
      }
    };

    invalidate();
    scheduleNext();

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [active, gl, invalidate]);

  return null;
}

const CROP_BOTTOM_V = 0.065;

function ReferencePanelsRig({
  referenceTextureUrl,
  motionRef,
  capabilities,
  reducedMotion,
  isHidden,
  onSettledHiddenChange,
}: ReferencePanelsRigProps) {
  const { viewport, gl } = useThree();
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  const [logoTexture,setLogoTexture] = useState<THREE.Texture|null>(null);
  useEffect(()=>{let alive=true;let logo:THREE.Texture|undefined;new THREE.TextureLoader().load('/curtain/blossom-logo.svg',loaded=>{if(!alive){loaded.dispose();return}loaded.colorSpace=THREE.NoColorSpace;logo=loaded;setLogoTexture(loaded)});return()=>{alive=false;logo?.dispose()}},[]);
  const imageAspectRef = useRef(1671 / (941 * (1 - CROP_BOTTOM_V)));
  const settledHiddenRef = useRef(false);

  // Load studio reference curtain photograph cleanly with maximum anisotropic clarity
  useEffect(() => {
    let active = true;
    const loader = new THREE.TextureLoader();
    loader.load(referenceTextureUrl, (loaded) => {
      if (!active) {
        loaded.dispose();
        return;
      }
      loaded.colorSpace = THREE.NoColorSpace;
      loaded.wrapS = THREE.ClampToEdgeWrapping;
      loaded.wrapT = THREE.ClampToEdgeWrapping;
      loaded.minFilter = THREE.LinearMipmapLinearFilter;
      loaded.magFilter = THREE.LinearFilter;
      loaded.anisotropy = Math.min(gl.capabilities.getMaxAnisotropy(), capabilities.maxAnisotropy);
      loaded.needsUpdate = true;

      const img = loaded.image as HTMLImageElement | undefined;
      if (img && img.naturalWidth > 0 && img.naturalHeight > 0) {
        imageAspectRef.current = img.naturalWidth / (img.naturalHeight * (1 - CROP_BOTTOM_V));
      }

      setTexture(loaded);
    });

    return () => {
      active = false;
      setTexture((prev) => {
        prev?.dispose();
        return null;
      });
    };
  }, [referenceTextureUrl, gl, capabilities.maxAnisotropy]);

  // High-resolution deformable cloth grid (smooth curved waves & normals on desktop & mobile)
  const geometry = useMemo(() => {
    const isCompact = typeof window !== 'undefined' && window.innerWidth < 768;
    const segX = capabilities.isSoftwareGl ? 64 : isCompact ? 40 : 96;
    const segY = capabilities.isSoftwareGl ? 48 : isCompact ? 32 : 68;
    return new THREE.PlaneGeometry(1, 1, segX, segY);
  }, [capabilities.isSoftwareGl]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  const { leftMaterial, rightMaterial } = useMemo(() => {
    const makeMat = (side: number) =>
      new THREE.ShaderMaterial({
        vertexShader: referenceVertexShader,
        fragmentShader: referenceFragmentShader,
        transparent: false,
        depthWrite: true,
        depthTest: true,
        side: THREE.DoubleSide,
        uniforms: {
          uReferenceMap: { value: null },
          uLogoMap: { value: null },
          uProgress: { value: 0 },
          uVelocity: { value: 0 },
          uTime: { value: 0 },
          uSide: { value: side },
          uViewportSize: { value: new THREE.Vector2(viewport.width, viewport.height) },
          uImageAspect: { value: imageAspectRef.current },
          uCropBottomV: { value: CROP_BOTTOM_V },
          uReducedMotion: { value: reducedMotion ? 1.0 : 0.0 },
        },
      });

    return {
      leftMaterial: makeMat(-1.0),
      rightMaterial: makeMat(1.0),
    };
    // Construct materials once; uniforms sync in effects & useFrame
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    leftMaterial.uniforms.uLogoMap.value = logoTexture;
    rightMaterial.uniforms.uLogoMap.value = logoTexture;
    leftMaterial.uniforms.uReferenceMap.value = texture;
    rightMaterial.uniforms.uReferenceMap.value = texture;
    leftMaterial.uniforms.uImageAspect.value = imageAspectRef.current;
    rightMaterial.uniforms.uImageAspect.value = imageAspectRef.current;
  }, [leftMaterial, rightMaterial, texture, logoTexture]);

  useEffect(() => {
    const flag = reducedMotion ? 1.0 : 0.0;
    leftMaterial.uniforms.uReducedMotion.value = flag;
    rightMaterial.uniforms.uReducedMotion.value = flag;
  }, [leftMaterial, rightMaterial, reducedMotion]);

  useEffect(() => {
    return () => {
      leftMaterial.dispose();
      rightMaterial.dispose();
    };
  }, [leftMaterial, rightMaterial]);

  // Continuous wall-clock elapsed time (completely independent of scroll progress)
  const elapsedRef = useRef(0);
  const smoothedVelRef = useRef(0);

  useFrame((_, rawDelta) => {
    const motion = motionRef.current;

    if (isHidden) {
      if (motion.targetProgress < 0.995 && settledHiddenRef.current) {
        settledHiddenRef.current = false;
        onSettledHiddenChange?.(false);
      }
      return;
    }

    const dt = Math.min(rawDelta, 0.05);
    elapsedRef.current += Math.min(rawDelta, 0.12);

    const prevSmooth = motion.smoothProgress;
    const dampLambda = reducedMotion ? 18 : 11.0;
    motion.smoothProgress = THREE.MathUtils.damp(
      motion.smoothProgress,
      motion.targetProgress,
      dampLambda,
      dt,
    );

    if (Math.abs(motion.smoothProgress - motion.targetProgress) < 0.0005) {
      motion.smoothProgress = motion.targetProgress;
    }

    const instantVel = dt > 0.0001 ? (motion.smoothProgress - prevSmooth) / dt : 0;
    smoothedVelRef.current = THREE.MathUtils.damp(
      smoothedVelRef.current,
      THREE.MathUtils.clamp(instantVel * 0.45, -1.0, 1.0),
      6.0,
      dt,
    );
    motion.scrollVelocity = smoothedVelRef.current;

    const nowSettledHidden = motion.targetProgress >= 0.995 && motion.smoothProgress >= 0.994;
    if (nowSettledHidden !== settledHiddenRef.current) {
      settledHiddenRef.current = nowSettledHidden;
      onSettledHiddenChange?.(nowSettledHidden);
    }

    const timeVal = elapsedRef.current;
    const progVal = motion.smoothProgress;
    const velVal = smoothedVelRef.current;

    leftMaterial.uniforms.uProgress.value = progVal;
    leftMaterial.uniforms.uVelocity.value = velVal;
    leftMaterial.uniforms.uTime.value = timeVal;
    leftMaterial.uniforms.uViewportSize.value.set(viewport.width, viewport.height);

    rightMaterial.uniforms.uProgress.value = progVal;
    rightMaterial.uniforms.uVelocity.value = velVal;
    rightMaterial.uniforms.uTime.value = timeVal;
    rightMaterial.uniforms.uViewportSize.value.set(viewport.width, viewport.height);
  });

  if (!texture || !logoTexture) {
    return (
      <mesh frustumCulled={false}>
        <planeGeometry args={[viewport.width * 1.1, viewport.height * 1.1]} />
        <meshBasicMaterial color="#efc2d1" toneMapped={false} />
      </mesh>
    );
  }

  return (
    <group>
      <mesh geometry={geometry} material={leftMaterial} frustumCulled={false} renderOrder={1} />
      <mesh geometry={geometry} material={rightMaterial} frustumCulled={false} renderOrder={2} />
    </group>
  );
}

export function CurtainReferenceScene({
  referenceTextureUrl,
  motionRef,
  capabilities,
  reducedMotion,
  isHidden,
  onSettledHiddenChange,
  onContextLost,
  onContextRestored,
}: CurtainReferenceSceneProps) {
  const dpr: number | [number, number] = capabilities.isSoftwareGl ? 1 : window.matchMedia('(pointer: coarse)').matches ? [1, 1.25] : [1, 2];

  return (
    <Canvas
      className="h-full w-full block"
      dpr={dpr}
      frameloop={isHidden ? 'never' : capabilities.isSoftwareGl ? 'demand' : 'always'}
      camera={{ position: [0, 0, 6.0], fov: 35, near: 0.1, far: 30 }}
      gl={{
        alpha: true,
        antialias: !capabilities.isSoftwareGl,
        powerPreference: 'high-performance',
        toneMapping: THREE.NoToneMapping,
      }}
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0);
        gl.outputColorSpace = THREE.SRGBColorSpace;
        const canvas = gl.domElement;
        const handleLost = (event: Event) => {
          event.preventDefault();
          onContextLost?.();
        };
        const handleRestored = () => {
          onContextRestored?.();
        };
        canvas.addEventListener('webglcontextlost', handleLost, false);
        canvas.addEventListener('webglcontextrestored', handleRestored, false);
      }}
    >
      {capabilities.isSoftwareGl && <SoftwareGlPacer active={!isHidden} />}
      <ReferencePanelsRig
        referenceTextureUrl={referenceTextureUrl}
        motionRef={motionRef}
        capabilities={capabilities}
        reducedMotion={reducedMotion}
        isHidden={isHidden}
        onSettledHiddenChange={onSettledHiddenChange}
      />
    </Canvas>
  );
}
