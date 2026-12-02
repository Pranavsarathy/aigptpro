import React, { useEffect, useRef } from 'react';
import { WebGLZoomRenderer } from '../dive/webglZoom';
import { DiveController } from '../dive/diveController';

const EndlessDiveBackdrop = () => {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let rafId = null;
    let disposed = false;

    let renderer;
    try {
      renderer = new WebGLZoomRenderer(canvas);
    } catch (err) {
      console.warn('WebGL 2 backdrop unavailable:', err);
      return;
    }

    const dive = new DiveController(canvas, {
      isInputBlocked: () => {
        const tag = document.activeElement?.tagName;
        return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      }
    });

    const handleResize = () => renderer.resize();
    window.addEventListener('resize', handleResize);

    renderer.preload().then(() => {
      if (disposed) return;
      let lastNow = performance.now();
      let avgDtMs = 16.6;
      const startNow = lastNow;

      const tick = (now) => {
        if (disposed) return;
        const dtMs = now - lastNow;
        lastNow = now;
        if (dtMs > 1 && dtMs < 100) {
          avgDtMs = avgDtMs * 0.9 + dtMs * 0.1;
        }
        const is60Hz = avgDtMs > 12.5;
        const state = dive.step(dtMs / 1000);
        renderer.render(
          state.T,
          state.dir,
          state.absSpeed,
          (now - startNow) / 1000,
          state.reducedMotion,
          is60Hz
        );
        rafId = requestAnimationFrame(tick);
      };

      rafId = requestAnimationFrame(tick);
    }).catch((err) => {
      console.warn('Backdrop preload warning:', err);
    });

    return () => {
      disposed = true;
      window.removeEventListener('resize', handleResize);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <>
      <canvas
        ref={canvasRef}
        style={{
          position: 'fixed',
          inset: 0,
          width: '100%',
          height: '100%',
          zIndex: 0,
          pointerEvents: 'none',
          background: '#0d1420'
        }}
      />
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 1,
          pointerEvents: 'none',
          background: 'radial-gradient(circle at center, rgba(8,14,26,0.38) 0%, rgba(8,14,26,0.72) 100%)'
        }}
      />
    </>
  );
};

export default EndlessDiveBackdrop;
