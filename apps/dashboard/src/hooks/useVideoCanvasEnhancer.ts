import { useRef, useEffect, useState, useCallback } from 'react';
import { createCasRenderer, CasRenderer } from '../utils/casShader';

export function shouldActivateEnhancer(
  zoom: number,
  isEnabled: boolean,
  isContextLost: boolean
): boolean {
  return zoom > 1 && isEnabled && !isContextLost;
}

export interface VideoEnhancerOptions {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  zoom: number;
  pan: { x: number; y: number };
  isEnabled?: boolean;
  sharpness?: number;
}

export function useVideoCanvasEnhancer({
  videoRef,
  zoom,
  pan,
  isEnabled = true,
  sharpness = 0.6,
}: VideoEnhancerOptions) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<CasRenderer | null>(null);
  const [isContextLost, setIsContextLost] = useState<boolean>(false);
  const frameCallbackIdRef = useRef<number | null>(null);
  const animFrameIdRef = useRef<number | null>(null);

  const isActive = shouldActivateEnhancer(zoom, isEnabled, isContextLost);

  const cancelPendingCallbacks = useCallback(() => {
    if (frameCallbackIdRef.current !== null && videoRef.current) {
      const video = videoRef.current as HTMLVideoElement & {
        cancelVideoFrameCallback?: (id: number) => void;
      };
      if (typeof video.cancelVideoFrameCallback === 'function') {
        video.cancelVideoFrameCallback(frameCallbackIdRef.current);
      }
      frameCallbackIdRef.current = null;
    }
    if (animFrameIdRef.current !== null) {
      cancelAnimationFrame(animFrameIdRef.current);
      animFrameIdRef.current = null;
    }
  }, [videoRef]);

  // Initialize WebGL CAS Renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl =
      canvas.getContext('webgl2', { alpha: false, desynchronized: true }) ||
      canvas.getContext('webgl', { alpha: false, desynchronized: true });

    if (!gl) {
      console.warn('[useVideoCanvasEnhancer] WebGL not supported, falling back to CSS scale');
      return;
    }

    const renderer = createCasRenderer(gl);
    if (!renderer) {
      console.warn('[useVideoCanvasEnhancer] Failed to compile CAS shader');
      return;
    }

    rendererRef.current = renderer;

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      console.warn('[useVideoCanvasEnhancer] WebGL context lost');
      setIsContextLost(true);
      if (rendererRef.current) {
        rendererRef.current.destroy();
        rendererRef.current = null;
      }
    };

    const handleContextRestored = () => {
      console.info('[useVideoCanvasEnhancer] WebGL context restored');
      const restoredGl =
        canvas.getContext('webgl2', { alpha: false, desynchronized: true }) ||
        canvas.getContext('webgl', { alpha: false, desynchronized: true });
      if (restoredGl) {
        rendererRef.current = createCasRenderer(restoredGl);
      }
      setIsContextLost(false);
    };

    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    return () => {
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      if (rendererRef.current) {
        rendererRef.current.destroy();
        rendererRef.current = null;
      }
    };
  }, []);

  // Frame processing loop when isActive is true
  useEffect(() => {
    if (!isActive) {
      cancelPendingCallbacks();
      return;
    }

    let isRunning = true;

    const scheduleNext = () => {
      if (!isRunning || document.hidden) return;

      cancelPendingCallbacks();

      const video = videoRef.current as HTMLVideoElement & {
        requestVideoFrameCallback?: (callback: () => void) => number;
      };

      if (typeof video?.requestVideoFrameCallback === 'function') {
        frameCallbackIdRef.current = video.requestVideoFrameCallback(renderFrame);
      } else {
        animFrameIdRef.current = requestAnimationFrame(renderFrame);
      }
    };

    const renderFrame = () => {
      if (!isRunning || document.hidden) return;

      const video = videoRef.current;
      const canvas = canvasRef.current;
      const renderer = rendererRef.current;

      if (video && canvas && renderer && video.readyState >= 2) {
        if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
          canvas.width = video.videoWidth || 1920;
          canvas.height = video.videoHeight || 1080;
        }
        renderer.render(video, zoom, pan, sharpness);
      }

      scheduleNext();
    };

    // Pause / resume on tab visibility changes to prevent battery / GPU drain
    const handleVisibilityChange = () => {
      if (document.hidden) {
        cancelPendingCallbacks();
      } else if (isRunning) {
        scheduleNext();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    scheduleNext();

    return () => {
      isRunning = false;
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      cancelPendingCallbacks();
    };
  }, [isActive, zoom, pan, sharpness, videoRef, cancelPendingCallbacks]);

  return {
    canvasRef,
    isEnhancedActive: isActive,
  };
}
