import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import indexHtmlRaw from '../index.html?raw';
import manifestRaw from '../public/manifest.json?raw';
import iconSvgRaw from '../public/icon.svg?raw';
import { DollhouseScene } from '../src/render/DollhouseScene';
import {
  clampMenuRect,
  classifyViewportLayout,
  getMobileGpuProfile,
} from '../src/ui/MobileViewportController';

function stubMockCanvasDocument() {
  const noop = () => {};
  const grad = { addColorStop: noop };
  const base: Record<string, unknown> = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    shadowColor: '',
    shadowBlur: 0,
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    measureText: () => ({ width: 40 }),
  };
  const ctx = new Proxy(base, {
    get(target, prop: string) {
      return prop in target ? target[prop] : noop;
    },
  });
  vi.stubGlobal('document', {
    createElement: () => ({
      width: 256,
      height: 256,
      getContext: () => ctx,
    }),
  });
  vi.stubGlobal(
    'Image',
    class MockImage {
      crossOrigin = '';
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_v: string) {}
    }
  );
}

describe('V2.45 — Mobile & Tablet Landscape Edition (Zero Desktop Impact)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('1. keeps Desktop mouse browsers 100% in desktop mode across all window aspect ratios', () => {
    expect(
      classifyViewportLayout({ width: 1920, height: 1080, isCoarseTouchPrimary: false })
    ).toBe('desktop');
    expect(
      classifyViewportLayout({ width: 1280, height: 720, isCoarseTouchPrimary: false })
    ).toBe('desktop');
    // Narrow or upright desktop window must NEVER trigger the mobile portrait gate!
    expect(
      classifyViewportLayout({ width: 500, height: 900, isCoarseTouchPrimary: false })
    ).toBe('desktop');
    expect(
      classifyViewportLayout({ width: 844, height: 390, isCoarseTouchPrimary: false })
    ).toBe('desktop');
  });

  it('2. blocks Portrait on phones & tablets and selects Phone Side-Rails vs Tablet Landscape accurately', () => {
    // Portrait phone & tablet -> blocked with Rotate to Landscape gate
    expect(
      classifyViewportLayout({ width: 390, height: 844, isCoarseTouchPrimary: true })
    ).toBe('portrait-blocked');
    expect(
      classifyViewportLayout({ width: 430, height: 932, isCoarseTouchPrimary: true })
    ).toBe('portrait-blocked');
    expect(
      classifyViewportLayout({ width: 768, height: 1024, isCoarseTouchPrimary: true })
    ).toBe('portrait-blocked');

    // Phone landscape (height <= 540px) -> Left/Right Side-Rails with zero bottom bar
    expect(
      classifyViewportLayout({ width: 667, height: 375, isCoarseTouchPrimary: true })
    ).toBe('phone-landscape');
    expect(
      classifyViewportLayout({ width: 844, height: 390, isCoarseTouchPrimary: true })
    ).toBe('phone-landscape');
    expect(
      classifyViewportLayout({ width: 932, height: 430, isCoarseTouchPrimary: true })
    ).toBe('phone-landscape');

    // Tablet landscape (height > 540px) -> Compact single-row chrome
    expect(
      classifyViewportLayout({ width: 1024, height: 768, isCoarseTouchPrimary: true })
    ).toBe('tablet-landscape');
    expect(
      classifyViewportLayout({ width: 1180, height: 820, isCoarseTouchPrimary: true })
    ).toBe('tablet-landscape');

    // Query overrides for QA
    expect(
      classifyViewportLayout({
        width: 844,
        height: 390,
        isCoarseTouchPrimary: false,
        queryOverride: 'mobile',
      })
    ).toBe('phone-landscape');
    expect(
      classifyViewportLayout({
        width: 844,
        height: 390,
        isCoarseTouchPrimary: true,
        queryOverride: 'desktop',
      })
    ).toBe('desktop');
  });

  it('3. tunes GPU pixelRatio & shadow map strictly for Phones while keeping Desktop & Tablet at full 2x / 2048px', () => {
    expect(getMobileGpuProfile('desktop', false)).toEqual({
      maxPixelRatio: 2,
      shadowMapSize: 2048,
    });
    expect(getMobileGpuProfile('tablet-landscape', false)).toEqual({
      maxPixelRatio: 2,
      shadowMapSize: 2048,
    });
    expect(getMobileGpuProfile('phone-landscape', true)).toEqual({
      maxPixelRatio: 1.5,
      shadowMapSize: 1024,
    });
    expect(getMobileGpuProfile('portrait-blocked', true)).toEqual({
      maxPixelRatio: 1.5,
      shadowMapSize: 1024,
    });

    stubMockCanvasDocument();
    const desktopScene = new DollhouseScene();
    const phoneScene = new DollhouseScene({ shadowMapSize: 1024 });

    const findSun = (s: DollhouseScene): THREE.DirectionalLight | undefined =>
      s.scene.children.find((c): c is THREE.DirectionalLight => c instanceof THREE.DirectionalLight);

    expect(findSun(desktopScene)?.shadow.mapSize.width).toBe(2048);
    expect(findSun(desktopScene)?.shadow.mapSize.height).toBe(2048);
    expect(findSun(phoneScene)?.shadow.mapSize.width).toBe(1024);
    expect(findSun(phoneScene)?.shadow.mapSize.height).toBe(1024);
  });

  it('4. clamps tall multi-action context menus strictly inside 844x390 Phone Landscape safe bounds', () => {
    // Tap near bottom-right corner on an 844x390 phone with a 260x240 menu (e.g. Mjolnir 5 Set Scenes!)
    const pos = clampMenuRect({
      anchorX: 790,
      anchorY: 340,
      menuWidth: 260,
      menuHeight: 240,
      viewportWidth: 844,
      viewportHeight: 390,
      padLeft: 58,
      padRight: 58,
      padTop: 48,
      padBottom: 14,
    });

    expect(pos.left).toBeGreaterThanOrEqual(58);
    expect(pos.left + 260).toBeLessThanOrEqual(844 - 58);
    expect(pos.top).toBeGreaterThanOrEqual(48);
    expect(pos.top + 240).toBeLessThanOrEqual(390 - 14);

    // Tap near top-left edge also stays strictly clear of left rail & top bar
    const posTL = clampMenuRect({
      anchorX: 20,
      anchorY: 10,
      menuWidth: 220,
      menuHeight: 150,
      viewportWidth: 844,
      viewportHeight: 390,
      padLeft: 58,
      padRight: 58,
      padTop: 48,
      padBottom: 14,
    });
    expect(posTL.left).toBeGreaterThanOrEqual(58);
    expect(posTL.top).toBeGreaterThanOrEqual(48);
  });

  it('5. ships standalone landscape PWA manifest, SVG icon, safe-area viewport & tucked Admin drawer markup', () => {
    const manifest = JSON.parse(manifestRaw);
    expect(manifest.display).toBe('standalone');
    expect(manifest.orientation).toBe('landscape');
    expect(Array.isArray(manifest.icons)).toBe(true);
    expect(manifest.icons.length).toBeGreaterThan(0);
    expect(iconSvgRaw).toContain('<svg');

    expect(indexHtmlRaw).toContain('viewport-fit=cover');
    expect(indexHtmlRaw).toContain('apple-mobile-web-app-capable');
    expect(indexHtmlRaw).toContain('manifest.json');
    expect(indexHtmlRaw).toContain('id="portrait-gate"');
    expect(indexHtmlRaw).toContain('id="mobile-right-rail"');
    expect(indexHtmlRaw).toContain('id="btn-mobile-fullscreen"');
    expect(indexHtmlRaw).toContain('id="btn-mobile-admin"');
    expect(indexHtmlRaw).toContain('id="btn-mobile-wall-cycle"');
    expect(indexHtmlRaw).toContain('id="btn-mobile-cinema"');
  });
});
