import type { ReactNode } from 'react';

export interface BlossomCurtainRevealProps {
  /**
   * Existing hero section content to reveal underneath the curtain.
   * Rendered completely untouched and becomes fully interactive once opened.
   */
  children: ReactNode;
  /**
   * Path to a Blender-exported GLB curtain asset with a baked center-opening animation.
   * Default: '/assets/models/blossom-curtain.glb'.
   * When present, the component loads and scrubs the GLB timeline via GSAP ScrollTrigger.
   * When absent, it seamlessly renders the opaque dual-panel reference-asset curtain.
   */
  modelUrl?: string;
  /**
   * Path to the blush-pink BLOSSOM curtain studio reference texture.
   * Default: '/curtain/blossom-silk-reference.webp'.
   */
  referenceTextureUrl?: string;
  /**
   * Optional clip name inside the GLB animations array (defaults to 'CurtainOpen' or clip 0).
   */
  animationName?: string;
  /**
   * Total vertical scroll distance mapped to 0% -> 100% curtain opening.
   * Default: '175vh'.
   */
  scrollDistance?: string | number;
  /**
   * Optional callback invoked whenever normalized scroll progress (0..1) changes.
   */
  onProgressChange?: (progress: number) => void;
  /** Fired once each time the curtain fully reveals the hero. */
  onReveal?: () => void;
  /**
   * Show a minimal scroll prompt at the bottom while closed (progress < 3.5%).
   * Default: true.
   */
  showScrollCue?: boolean;
  /**
   * Optional className applied to the outer pinned container.
   */
  className?: string;
}

export interface CurtainMotionState {
  /** Raw GSAP ScrollTrigger progress in [0, 1] */
  targetProgress: number;
  /** Exponentially damped progress rendered in WebGL in [0, 1] */
  smoothProgress: number;
  /** Signed scroll velocity for subtle cloth inertia */
  scrollVelocity: number;
  /** True once curtain has completely cleared off-screen */
  isFullyOpen: boolean;
}

export interface WebGLCapabilitiesInfo {
  supported: boolean;
  isSoftwareGl: boolean;
  maxAnisotropy: number;
  maxTextureSize: number;
}
