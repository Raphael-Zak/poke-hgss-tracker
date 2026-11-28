'use client';

import { useEffect } from 'react';

const SOFTWARE_RENDERERS = [
  'swiftshader',
  'llvmpipe',
  'softpipe',
  'microsoft basic render driver',
  'mesa offscreen',
  'software',
];

function detectLowGpu(): boolean {
  if (typeof document === 'undefined') return false;

  let gl: WebGLRenderingContext | null = null;
  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('webgl', {
      failIfMajorPerformanceCaveat: true,
    });
    if (!ctx || !(ctx instanceof WebGLRenderingContext)) {
      return true;
    }
    gl = ctx;

    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    if (debugInfo) {
      const renderer = String(
        gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) ?? ''
      ).toLowerCase();
      if (SOFTWARE_RENDERERS.some((token) => renderer.includes(token))) {
        return true;
      }
    }

    return false;
  } catch {
    return true;
  } finally {
    if (gl) {
      try {
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      } catch {
        // Ignore les erreurs de libération du contexte WebGL
      }
    }
  }
}

export function GpuModeDetector() {
  useEffect(() => {
    if (detectLowGpu()) {
      document.documentElement.dataset.lowGpu = 'true';
    } else {
      delete document.documentElement.dataset.lowGpu;
    }
  }, []);

  return null;
}
