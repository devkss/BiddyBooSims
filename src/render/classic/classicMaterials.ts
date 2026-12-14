import * as THREE from 'three';
import { markSharedTexture } from '../resourceManager';

export function stdMat(color: number, roughness = 0.72, metalness = 0.04): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

let cachedSparkleTex: THREE.CanvasTexture | null = null;

/**
 * Generates a delicate 4-point star glint sprite texture used for Queen Rani's
 * tiara sparkle and Raja & Billie's subtle angel halo shimmer.
 */
export function getSparkleTexture(): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  if (cachedSparkleTex) return cachedSparkleTex;

  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return undefined;
  const mid = size / 2;

  // Soft warm golden-white core glow
  const core = ctx.createRadialGradient(mid, mid, 0, mid, mid, mid * 0.65);
  core.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  core.addColorStop(0.28, 'rgba(255, 248, 210, 0.85)');
  core.addColorStop(0.65, 'rgba(253, 224, 71, 0.22)');
  core.addColorStop(1, 'rgba(253, 224, 71, 0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);

  // Crisp 4-point diamond star rays
  ctx.save();
  ctx.translate(mid, mid);
  for (let i = 0; i < 2; i++) {
    ctx.rotate(i * (Math.PI / 2));
    const ray = ctx.createLinearGradient(-mid, 0, mid, 0);
    ray.addColorStop(0, 'rgba(255,255,255,0)');
    ray.addColorStop(0.42, 'rgba(255,252,235,0.7)');
    ray.addColorStop(0.5, 'rgba(255,255,255,1)');
    ray.addColorStop(0.58, 'rgba(255,252,235,0.7)');
    ray.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = ray;
    ctx.beginPath();
    ctx.moveTo(-mid + 2, 0);
    ctx.quadraticCurveTo(0, -3.2, mid - 2, 0);
    ctx.quadraticCurveTo(0, 3.2, -mid + 2, 0);
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSparkleTex = markSharedTexture(tex);
  return tex;
}
