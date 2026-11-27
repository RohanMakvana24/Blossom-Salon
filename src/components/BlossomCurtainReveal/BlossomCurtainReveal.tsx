import { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import './curtain.css';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ChevronDown } from 'lucide-react';
import { CurtainFallback } from './CurtainFallback';
import { CurtainGLBScene } from './CurtainGLBScene';
import { CurtainReferenceScene } from './CurtainReferenceScene';
import type { BlossomCurtainRevealProps, CurtainMotionState } from './types';
import { detectWebGLCapabilities, usePrefersReducedMotion } from './webglUtils';

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });

const DEFAULT_MODEL_URL = '/assets/models/blossom-curtain.glb';
const DEFAULT_REFERENCE_TEXTURE_URL = '/curtain/blossom-silk-reference.webp';

type AssetMode = 'probing' | 'glb' | 'reference';

/**
 * Reusable `<BlossomCurtainReveal>` component (Asset-Based Architecture).
 *
 * Wraps your existing hero section untouched. Automatically loads a Blender-exported
 * `.glb` velvet curtain with baked center-opening animation (`modelUrl`) when present,
 * scrubbing its `THREE.AnimationMixer` timeline 1:1 with GSAP ScrollTrigger.
 *
 * When the `.glb` asset has not yet been exported, seamlessly renders the opaque
 * dual-panel studio reference curtain (`referenceTextureUrl`) on the same ScrollTrigger
 * timeline — with zero sine-wave distortion, zero transparency, and zero overexposure.
 */
export function BlossomCurtainReveal({
  children,
  modelUrl = DEFAULT_MODEL_URL,
  referenceTextureUrl = DEFAULT_REFERENCE_TEXTURE_URL,
  animationName = 'CurtainOpen',
  scrollDistance = '175vh',
  onProgressChange,
  onReveal,
  showScrollCue = true,
  className = '',
}: BlossomCurtainRevealProps) {
  const scrollTriggerRef = useRef<ScrollTrigger|null>(null);
  const pinContainerRef = useRef<HTMLDivElement | null>(null);
  const onProgressRef = useRef(onProgressChange);
  onProgressRef.current = onProgressChange;

  const capabilities = useMemo(() => detectWebGLCapabilities(), []);
  const prefersReducedMotion = usePrefersReducedMotion();
  const revealCallback=useRef(onReveal);revealCallback.current=onReveal;
  const announcedReveal=useRef(false);
  const [contextLost, setContextLost] = useState(false);
  const [assetMode, setAssetMode] = useState<AssetMode>('probing');

  // Mutable motion state consumed inside Three.js useFrame (zero React re-renders per frame)
  const motionRef = useRef<CurtainMotionState>({
    targetProgress: 0,
    smoothProgress: 0,
    scrollVelocity: 0,
    isFullyOpen: false,
  });

  // Discrete React state for pointer-events handoff, scroll cue, and non-WebGL fallback
  const [isInteractiveThrough, setIsInteractiveThrough] = useState(false);
  const [isCurtainHidden, setIsCurtainHidden] = useState(false);
  const [cueVisible, setCueVisible] = useState(true);
  const [fallbackProgress, setFallbackProgress] = useState(0);

  useEffect(()=>{
    if(isCurtainHidden&&!announcedReveal.current){announcedReveal.current=true;revealCallback.current?.()}
    if(!isCurtainHidden&&motionRef.current.targetProgress<.7)announcedReveal.current=false;
  },[isCurtainHidden]);

  const useWebGL = capabilities.supported && !contextLost;

  // Probe whether a real binary GLB file exists at `modelUrl` (guarding against SPA HTML fallbacks)
  useEffect(() => {
    if (!modelUrl) {
      setAssetMode('reference');
      return;
    }

    let cancelled = false;
    fetch(modelUrl, { method: 'HEAD' })
      .then((res) => {
        if (cancelled) return;
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        const isBinaryGlb =
          res.ok && !ct.includes('text/html') && !ct.includes('text/plain');
        setAssetMode(isBinaryGlb ? 'glb' : 'reference');
      })
      .catch(() => {
        if (!cancelled) setAssetMode('reference');
      });

    return () => {
      cancelled = true;
    };
  }, [modelUrl]);

  useEffect(() => {
    const container = pinContainerRef.current;
    if (!container) return;

    // Browser chrome changes mobile height during a swipe. Keep the pin timeline stable.
    let layoutWidth = window.innerWidth;
    let layoutHeight = window.innerHeight;
    const resolveScrollEnd = () => {
      if (typeof scrollDistance === 'number') {
        return `+=${scrollDistance}`;
      }
      const trimmed = scrollDistance.trim();
      if (trimmed.endsWith('vh')) {
        const vh = parseFloat(trimmed);
        return `+=${Math.round((Number.isFinite(vh) ? vh : 175) * 0.01 * layoutHeight)}`;
      }
      if (trimmed.endsWith('px')) {
        const px = parseFloat(trimmed);
        return `+=${Math.round(Number.isFinite(px) ? px : layoutHeight * 1.75)}`;
      }
      return `+=${Math.round(layoutHeight * 1.75)}`;
    };

    const ctx = gsap.context(() => {
      scrollTriggerRef.current = ScrollTrigger.create({
        trigger: container,
        start: 'top top',
        onRefresh: (self) => { container.dataset.curtainScrollEnd=String(self.end); onProgressRef.current?.(self.progress); window.dispatchEvent(new Event('curtain-layout')); },
        end: resolveScrollEnd,
        pin: true,
        pinSpacing: true,
        scrub: true,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        onUpdate: (self) => {
          const p = self.progress;
          motionRef.current.targetProgress = p;
          motionRef.current.isFullyOpen = p >= 0.995;

          onProgressRef.current?.(p);

          // Pass clicks directly through to the existing hero once open wide (85%+)
          const canClickHero = p >= 0.85;
          setIsInteractiveThrough((prev) => (prev === canClickHero ? prev : canClickHero));

          // Wake WebGL scene immediately when scrolling backward from 100%
          if (p < 0.995) {
            setIsCurtainHidden((prev) => (prev ? false : prev));
          } else if (!useWebGL) {
            setIsCurtainHidden(true);
          }

          // Hide scroll cue immediately once scrolling begins
          const showCue = p < 0.035;
          setCueVisible((prev) => (prev === showCue ? prev : showCue));

          if (!useWebGL) {
            setFallbackProgress(p);
          }
        },
      });
    }, pinContainerRef);

    let resizeTimer: ReturnType<typeof setTimeout>;
    const handleResize = () => {
      const compact = window.matchMedia('(pointer: coarse)').matches;
      if (compact && Math.abs(window.innerWidth - layoutWidth) < 2) return;
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        layoutWidth = window.innerWidth;
        layoutHeight = window.innerHeight;
        ScrollTrigger.refresh();
      }, 180);
    };
    window.addEventListener('resize', handleResize, { passive: true });

    return () => {
      clearTimeout(resizeTimer);
      window.removeEventListener('resize', handleResize);
      ctx.revert();
      delete container.dataset.curtainScrollEnd;
      window.dispatchEvent(new Event('curtain-layout'));
    };
  }, [scrollDistance, useWebGL]);

  return (
    <div
      data-curtain-state={isCurtainHidden ? "open" : "closed"}
      ref={pinContainerRef}
      className={`relative w-full min-h-screen overflow-x-clip ${className}`}
    >
      {/* Existing Hero Section — preserved completely unchanged */}
      <div className="relative z-0 w-full min-h-screen" inert={!isInteractiveThrough || undefined}>{children}</div>

      {/* Asset-Based Opaque Curtain Reveal Overlay */}
      <div
        className={`curtain-overlay absolute inset-0 h-screen w-full transition-opacity duration-200 ${
          isInteractiveThrough ? 'pointer-events-none' : 'pointer-events-auto'
        } ${isCurtainHidden ? 'invisible opacity-0' : 'visible opacity-100'}`}
        style={{ touchAction: 'pan-y', zIndex:800, height:'100lvh', background:isCurtainHidden ? 'transparent' : undefined }}
      >
        <CurtainFallback referenceTextureUrl={referenceTextureUrl} progress={motionRef.current.targetProgress} reducedMotion={prefersReducedMotion}/>
        {!useWebGL ? (
          <CurtainFallback
            referenceTextureUrl={referenceTextureUrl}
            progress={fallbackProgress}
            reducedMotion={prefersReducedMotion}
          />
        ) : assetMode === 'glb' ? (
          <CurtainGLBScene
            modelUrl={modelUrl}
            animationName={animationName}
            motionRef={motionRef}
            capabilities={capabilities}
            reducedMotion={prefersReducedMotion}
            isHidden={isCurtainHidden}
            onSettledHiddenChange={setIsCurtainHidden}
            onLoadError={() => setAssetMode('reference')}
            onContextLost={() => setContextLost(true)}
            onContextRestored={() => setContextLost(false)}
          />
        ) : (
          <CurtainReferenceScene
            referenceTextureUrl={referenceTextureUrl}
            motionRef={motionRef}
            capabilities={capabilities}
            reducedMotion={prefersReducedMotion}
            isHidden={isCurtainHidden}
            onSettledHiddenChange={setIsCurtainHidden}
            onContextLost={() => setContextLost(true)}
            onContextRestored={() => setContextLost(false)}
          />
        )}
        {/* Minimal scroll cue — fades out immediately on first scroll */}
        {showScrollCue && (
          <div
            className={`pointer-events-none absolute inset-x-0 bottom-8 z-40 flex flex-col items-center gap-1.5 transition-opacity duration-300 ${
              cueVisible && !isCurtainHidden ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <span className="text-xs font-medium tracking-[0.14em] text-[#4e1c31]/80">
              Scroll to reveal
            </span>
            <ChevronDown
              className="curtain-scroll-chevron h-4 w-4 text-[#4e1c31]/75"
              strokeWidth={1.5}
              aria-hidden="true"
            />
          </div>
        )}
      </div>
    </div>
  );
}
