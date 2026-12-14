export interface WebGlContextGuardCallbacks {
  onLost?: () => void;
  onRestored?: () => void;
}

export interface WebGlContextGuardHandle {
  isContextLost(): boolean;
  detach(): void;
}

/**
 * Attaches `webglcontextlost` and `webglcontextrestored` lifecycle handlers to a
 * WebGL canvas so mobile background eviction or GPU driver resets pause rendering
 * cleanly (`event.preventDefault()`) and resume automatically when the context returns.
 */
export function attachWebGlContextGuard(
  canvas: Pick<HTMLCanvasElement, 'addEventListener' | 'removeEventListener'>,
  callbacks: WebGlContextGuardCallbacks = {}
): WebGlContextGuardHandle {
  let lost = false;

  const handleLost = (event: Event): void => {
    event.preventDefault();
    if (lost) return;
    lost = true;
    callbacks.onLost?.();
  };

  const handleRestored = (): void => {
    if (!lost) return;
    lost = false;
    callbacks.onRestored?.();
  };

  canvas.addEventListener('webglcontextlost', handleLost, false);
  canvas.addEventListener('webglcontextrestored', handleRestored, false);

  return {
    isContextLost: () => lost,
    detach: () => {
      canvas.removeEventListener('webglcontextlost', handleLost, false);
      canvas.removeEventListener('webglcontextrestored', handleRestored, false);
    },
  };
}
