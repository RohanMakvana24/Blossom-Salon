import { useEffect, useState } from 'react';
import type { WebGLCapabilitiesInfo } from './types';

let cachedCapabilities: WebGLCapabilitiesInfo | null = null;

/**
 * Probes WebGL2/WebGL1 support and detects software renderers (SwiftShader, llvmpipe, WARP)
 * strictly from the GPU renderer string so rendering cost adapts gracefully without
 * altering scene content or layout.
 */
export function detectWebGLCapabilities(): WebGLCapabilitiesInfo {
  if (cachedCapabilities) {
    return cachedCapabilities;
  }

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return {
      supported: false,
      isSoftwareGl: false,
      maxAnisotropy: 1,
      maxTextureSize: 1024,
    };
  }

  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) as
        | WebGL2RenderingContext
        | null) ??
      (canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }) as
        | WebGLRenderingContext
        | null);

    if (!gl) {
      cachedCapabilities = {
        supported: false,
        isSoftwareGl: false,
        maxAnisotropy: 1,
        maxTextureSize: 1024,
      };
      return cachedCapabilities;
    }

    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererParam = debugInfo ? debugInfo.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const rendererName = String(gl.getParameter(rendererParam) || '');
    const isSoftwareGl =
      /SwiftShader|llvmpipe|softpipe|Software|Basic Render|Microsoft Basic/i.test(rendererName);

    const anisoExt =
      gl.getExtension('EXT_texture_filter_anisotropic') ||
      gl.getExtension('MOZ_EXT_texture_filter_anisotropic') ||
      gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');

    const maxAnisotropy = anisoExt
      ? Math.min(Number(gl.getParameter(anisoExt.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) || 4, 8)
      : 1;

    const maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 2048;

    gl.getExtension('WEBGL_lose_context')?.loseContext();

    cachedCapabilities = {
      supported: true,
      isSoftwareGl,
      maxAnisotropy,
      maxTextureSize,
    };
    return cachedCapabilities;
  } catch {
    cachedCapabilities = {
      supported: false,
      isSoftwareGl: false,
      maxAnisotropy: 1,
      maxTextureSize: 1024,
    };
    return cachedCapabilities;
  }
}

/**
 * Tracks the user's `prefers-reduced-motion: reduce` media query reactively.
 */
export function usePrefersReducedMotion(): boolean {
  const [prefersReduced, setPrefersReduced] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event: MediaQueryListEvent) => setPrefersReduced(event.matches);
    setPrefersReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return prefersReduced;
}
