import type { WallCutawayMode } from '../render/WallCutaway';

export type ViewportLayoutMode =
  | 'desktop'
  | 'portrait-blocked'
  | 'phone-landscape'
  | 'tablet-landscape';

export interface ViewportDetectionInput {
  width: number;
  height: number;
  /** Physical/layout short side so soft keyboards on iPad & Android don't morph Tablet into Phone rails */
  screenShortSide?: number;
  /** True when device orientation is genuinely Portrait (prevents a Portrait soft keyboard from dismissing the gate) */
  isPortraitOrientation?: boolean;
  isCoarseTouchPrimary: boolean;
  /** Optional explicit override via `?mobile=1` / `?mobile=phone` / `?mobile=tablet` for QA previewing */
  queryOverride?: 'auto' | 'mobile' | 'desktop';
}

export interface SafeMenuPadsInput {
  viewportWidth: number;
  viewportHeight: number;
  isTouch: boolean;
  isPhoneRail: boolean;
  leftRailRight?: number;
  rightRailLeft?: number;
  topBarBottom?: number;
  replayBarTop?: number;
}

export interface MobileGpuProfile {
  maxPixelRatio: number;
  shadowMapSize: 1024 | 2048;
}

export interface MenuRectClampInput {
  anchorX: number;
  anchorY: number;
  menuWidth: number;
  menuHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  padTop?: number;
  padBottom?: number;
  padLeft?: number;
  padRight?: number;
}

/**
 * Classifies the active viewport into Desktop (100% untouched), Portrait-Blocked (touch device held
 * upright), Phone Landscape (short touch viewport <= 540px tall -> Left/Right Side-Rails), or
 * Tablet Landscape (taller touch viewport > 540px -> compact single-row HUD).
 */
export function classifyViewportLayout(input: ViewportDetectionInput): ViewportLayoutMode {
  const modeOverride = input.queryOverride ?? 'auto';
  if (modeOverride === 'desktop') return 'desktop';

  const isMobileTouch = modeOverride === 'mobile' || input.isCoarseTouchPrimary;
  if (!isMobileTouch) return 'desktop';

  const w = Math.max(1, input.width);
  const h = Math.max(1, input.height);
  if (input.isPortraitOrientation === true || (input.isPortraitOrientation === undefined && w < h)) {
    return 'portrait-blocked';
  }

  const effectiveShortSide =
    input.screenShortSide && input.screenShortSide > 0
      ? Math.max(h, Math.min(input.screenShortSide, w))
      : h;
  return effectiveShortSide <= 540 ? 'phone-landscape' : 'tablet-landscape';
}

/**
 * Computes safe edge paddings for floating context menus by measuring live rail/bar geometry
 * (preventing overlap with Dynamic Island / notched iPhone side rails or an open mobile Replay Bar).
 */
export function computeSafeMenuPads(input: SafeMenuPadsInput): {
  padLeft: number;
  padRight: number;
  padTop: number;
  padBottom: number;
} {
  let padLeft = input.isPhoneRail ? 58 : 12;
  let padRight = input.isPhoneRail ? 58 : 12;
  let padTop = input.isTouch ? 48 : 70;
  let padBottom = input.isTouch ? 14 : 18;

  if (input.isPhoneRail) {
    if (input.leftRailRight && input.leftRailRight > 0 && input.leftRailRight < input.viewportWidth * 0.4) {
      padLeft = Math.max(padLeft, Math.ceil(input.leftRailRight + 6));
    }
    if (input.rightRailLeft && input.rightRailLeft > input.viewportWidth * 0.6) {
      padRight = Math.max(padRight, Math.ceil(input.viewportWidth - input.rightRailLeft + 6));
    }
  }
  if (input.topBarBottom && input.topBarBottom > 0 && input.topBarBottom < input.viewportHeight * 0.35) {
    padTop = Math.max(padTop, Math.ceil(input.topBarBottom + 6));
  }
  if (input.replayBarTop && input.replayBarTop > input.viewportHeight * 0.5 && input.replayBarTop < input.viewportHeight) {
    padBottom = Math.max(padBottom, Math.ceil(input.viewportHeight - input.replayBarTop + 6));
  }
  return { padLeft, padRight, padTop, padBottom };
}

/**
 * Returns conservative GPU caps strictly for phone-sized touch screens while leaving Desktop and
 * Tablet at full native quality (2x DPR, 2048px shadows).
 */
export function getMobileGpuProfile(
  layout: ViewportLayoutMode,
  isSmallTouchScreen: boolean
): MobileGpuProfile {
  if (layout === 'phone-landscape' || (layout === 'portrait-blocked' && isSmallTouchScreen)) {
    return { maxPixelRatio: 1.5, shadowMapSize: 1024 };
  }
  return { maxPixelRatio: 2, shadowMapSize: 2048 };
}

/**
 * Clamps a floating context menu (Object / Action Menu) cleanly inside the active viewport so
 * multi-action menus (e.g. Coffee Table, Mjölnir Set Scenes) never clip off short phone screens.
 */
export function clampMenuRect(input: MenuRectClampInput): { left: number; top: number } {
  const padLeft = input.padLeft ?? 12;
  const padRight = input.padRight ?? 12;
  const padTop = input.padTop ?? 56;
  const padBottom = input.padBottom ?? 16;

  const maxLeft = Math.max(padLeft, input.viewportWidth - input.menuWidth - padRight);
  const maxTop = Math.max(padTop, input.viewportHeight - input.menuHeight - padBottom);

  const preferredLeft =
    input.anchorX + 10 + input.menuWidth <= input.viewportWidth - padRight
      ? input.anchorX + 10
      : input.anchorX - input.menuWidth - 10;

  const left = Math.min(maxLeft, Math.max(padLeft, preferredLeft));
  const top = Math.min(maxTop, Math.max(padTop, input.anchorY - 12));
  return { left: Math.round(left), top: Math.round(top) };
}

export interface MobileViewportHandlers {
  onSparkChat: () => void;
  onCycleWallMode: () => WallCutawayMode;
  onOpenAdmin: () => void;
  onViewportChanged: (layout: ViewportLayoutMode, gpu: MobileGpuProfile) => void;
  onReplayDrawerToggled?: (open: boolean) => void;
  onToast?: (msg: string) => void;
}

const WALL_LABELS: Record<WallCutawayMode, string> = {
  auto: '🧱 Auto',
  down: '🧱 Down',
  up: '🧱 Up',
};

/**
 * Coordinates mobile & tablet landscape ergonomics without affecting desktop layout or gameplay:
 * - Strict Portrait-Only blocker gate (`mobile-portrait-gate`) that pauses sim/render while upright
 * - Phone Landscape Left/Right Side-Rails (`mobile-phone-landscape`) & Tablet Landscape slim chrome (`mobile-tablet-landscape`)
 * - Collapsible `⚙️` Controls Drawer (reusing `.sim-controls`), collapsible `⏪` Replay Bar, `👁️` Pure Cinema Mode
 * - Fullscreen + optional landscape orientation lock + `visualViewport` resize synchronization
 */
export class MobileViewportController {
  private readonly root = document.documentElement;
  private readonly chatBtn = document.getElementById('btn-mobile-chat') as HTMLButtonElement | null;
  private readonly replayBtn = document.getElementById('btn-mobile-replay') as HTMLButtonElement | null;
  private readonly replayDot = document.getElementById('mobile-replay-dot') as HTMLSpanElement | null;
  private readonly controlsBtn = document.getElementById('btn-mobile-controls') as HTMLButtonElement | null;
  private readonly controlsCloseBtn = document.getElementById(
    'btn-mobile-controls-close'
  ) as HTMLButtonElement | null;
  private readonly cinemaBtn = document.getElementById('btn-mobile-cinema') as HTMLButtonElement | null;
  private readonly cinemaRestoreBtn = document.getElementById(
    'btn-mobile-cinema-restore'
  ) as HTMLButtonElement | null;
  private readonly wallCycleBtn = document.getElementById(
    'btn-mobile-wall-cycle'
  ) as HTMLButtonElement | null;
  private readonly fullscreenBtn = document.getElementById(
    'btn-mobile-fullscreen'
  ) as HTMLButtonElement | null;
  private readonly mobileAdminBtn = document.getElementById(
    'btn-mobile-admin'
  ) as HTMLButtonElement | null;

  private readonly handlers: MobileViewportHandlers;
  private readonly coarseQuery: MediaQueryList | null;
  private readonly portraitQuery: MediaQueryList | null;
  private readonly queryOverride: 'auto' | 'mobile' | 'desktop';

  private layoutMode: ViewportLayoutMode = 'desktop';
  private controlsOpen = false;
  private replayOpen = false;
  private cinemaMode = false;
  private isInReplayPlayback = false;
  private resizeRafId: number | null = null;
  private orientationTimerId: number | null = null;
  private readonly abortController = new AbortController();
  private readonly onCoarseChange = () => this.scheduleRefresh();

  constructor(handlers: MobileViewportHandlers) {
    this.handlers = handlers;
    this.coarseQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(hover: none) and (pointer: coarse)')
        : null;
    this.portraitQuery =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(orientation: portrait)')
        : null;
    this.queryOverride = this.readQueryOverride();

    this.bindEvents();
    this.updateFullscreenButtonSupport();
    this.refreshLayout(false);
  }

  private readQueryOverride(): 'auto' | 'mobile' | 'desktop' {
    try {
      const params = new URLSearchParams(window.location.search);
      const val = params.get('mobile');
      if (val === '1' || val === 'true' || val === 'phone' || val === 'tablet') {
        return 'mobile';
      }
      if (val === '0' || val === 'false' || val === 'desktop') {
        return 'desktop';
      }
    } catch {
      // Ignore invalid location in tests
    }
    return 'auto';
  }

  get layout(): ViewportLayoutMode {
    return this.layoutMode;
  }

  get isTouchLayout(): boolean {
    return this.layoutMode !== 'desktop';
  }

  get isPhoneLandscape(): boolean {
    return this.layoutMode === 'phone-landscape';
  }

  get isPortraitBlocked(): boolean {
    return this.layoutMode === 'portrait-blocked';
  }

  get isControlsDrawerOpen(): boolean {
    return this.controlsOpen;
  }

  get isReplayDrawerOpen(): boolean {
    return this.replayOpen;
  }

  get isCinemaMode(): boolean {
    return this.cinemaMode;
  }

  getGpuProfile(): MobileGpuProfile {
    const shortSide = this.getStableShortSide(window.innerWidth || 1024, window.innerHeight || 768);
    return getMobileGpuProfile(this.layoutMode, shortSide <= 540);
  }

  private getStableShortSide(vw: number, vh: number): number {
    // On real touch devices (iOS & Android layout-resizing keyboards), screen.width/height stays
    // stable while the soft keyboard opens; under desktop ?mobile=1 QA override, follow window size.
    if (this.queryOverride === 'auto' && typeof window !== 'undefined' && window.screen?.width && window.screen?.height) {
      return Math.min(window.screen.width, window.screen.height);
    }
    return Math.min(window.innerWidth || vw, window.innerHeight || vh);
  }

  setWallModeLabel(mode: WallCutawayMode): void {
    if (this.wallCycleBtn) {
      this.wallCycleBtn.textContent = WALL_LABELS[mode];
    }
  }

  setReplayActiveBadge(active: boolean): void {
    if (this.isInReplayPlayback === active) return;
    this.isInReplayPlayback = active;
    this.replayDot?.classList.toggle('hidden', !active);
    this.replayBtn?.classList.toggle('replay-live-alert', active);
    if (active && this.isTouchLayout && !this.replayOpen) {
      this.setReplayOpen(true);
    }
  }

  setControlsOpen(open: boolean): void {
    const next = this.isTouchLayout ? open : false;
    if (this.controlsOpen === next) return;
    this.controlsOpen = next;
    this.root.classList.toggle('mobile-controls-open', next);
    this.controlsBtn?.classList.toggle('active', next);
    if (next && this.cinemaMode) {
      this.setCinemaMode(false);
    }
  }

  setReplayOpen(open: boolean): void {
    const next = this.isTouchLayout ? open : false;
    if (this.replayOpen === next) return;
    this.replayOpen = next;
    this.root.classList.toggle('mobile-replay-open', next);
    this.replayBtn?.classList.toggle('active', next);
    if (next && this.cinemaMode) {
      this.setCinemaMode(false);
    }
    this.handlers.onReplayDrawerToggled?.(next);
  }

  setCinemaMode(active: boolean): void {
    const next = this.isTouchLayout ? active : false;
    if (this.cinemaMode === next) return;
    this.cinemaMode = next;
    this.root.classList.toggle('mobile-cinema-mode', next);
    this.cinemaBtn?.classList.toggle('active', next);
    if (next) {
      this.setControlsOpen(false);
      this.setReplayOpen(false);
    }
  }

  dismissFloatingDrawers(): void {
    if (this.controlsOpen) {
      this.setControlsOpen(false);
    }
  }

  private getViewportSize(): { width: number; height: number } {
    const vv = window.visualViewport;
    if (vv && vv.width > 0 && vv.height > 0) {
      return { width: vv.width, height: vv.height };
    }
    return { width: window.innerWidth, height: window.innerHeight };
  }

  refreshLayout(notify = true): void {
    const { width, height } = this.getViewportSize();
    const layoutShortSide = this.getStableShortSide(width, height);
    const isCoarseTouchPrimary = Boolean(this.coarseQuery?.matches);
    const isPortraitOrientation =
      this.queryOverride === 'auto' && this.portraitQuery
        ? this.portraitQuery.matches
        : (window.innerWidth || width) < (window.innerHeight || height);
    const next = classifyViewportLayout({
      width,
      height,
      screenShortSide: layoutShortSide,
      isPortraitOrientation,
      isCoarseTouchPrimary,
      queryOverride: this.queryOverride,
    });

    this.layoutMode = next;

    this.root.classList.toggle('mobile-touch', next !== 'desktop');
    this.root.classList.toggle('mobile-phone-landscape', next === 'phone-landscape');
    this.root.classList.toggle('mobile-tablet-landscape', next === 'tablet-landscape');
    this.root.classList.toggle('mobile-portrait-gate', next === 'portrait-blocked');

    if (next === 'desktop' || next === 'portrait-blocked') {
      this.controlsOpen = false;
      this.cinemaMode = false;
      this.root.classList.remove('mobile-controls-open', 'mobile-cinema-mode');
      this.controlsBtn?.classList.remove('active');
      this.cinemaBtn?.classList.remove('active');
      if (next === 'desktop') {
        this.replayOpen = false;
        this.root.classList.remove('mobile-replay-open');
        this.replayBtn?.classList.remove('active');
      }
    }

    if (notify) {
      this.handlers.onViewportChanged(next, this.getGpuProfile());
    }
  }

  private scheduleRefresh(): void {
    if (this.resizeRafId !== null) return;
    this.resizeRafId = window.requestAnimationFrame(() => {
      this.resizeRafId = null;
      this.refreshLayout(true);
    });
  }

  private isFullscreenSupported(): boolean {
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    return Boolean(el.requestFullscreen || el.webkitRequestFullscreen);
  }

  private isCurrentlyFullscreen(): boolean {
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    return Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
  }

  private updateFullscreenButtonSupport(): void {
    if (!this.fullscreenBtn) return;
    if (!this.isFullscreenSupported()) {
      this.fullscreenBtn.style.display = 'none';
      return;
    }
    const active = this.isCurrentlyFullscreen();
    this.fullscreenBtn.classList.toggle('active', active);
    this.fullscreenBtn.textContent = active ? '🗗 Exit Full' : '⛶ Fullscreen';
  }

  private async toggleFullscreen(): Promise<void> {
    if (!this.isFullscreenSupported()) {
      this.handlers.onToast?.('💡 Tip: Add BiddyBooSims to your Home Screen for full-screen play!');
      return;
    }
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    const doc = document as Document & {
      webkitExitFullscreen?: () => Promise<void> | void;
    };

    try {
      if (this.isCurrentlyFullscreen()) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      } else {
        if (el.requestFullscreen) await el.requestFullscreen();
        else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
        // Best-effort landscape orientation lock on Android/tablet browsers
        try {
          const orientation = screen.orientation as ScreenOrientation & {
            lock?: (o: string) => Promise<void>;
          };
          await orientation?.lock?.('landscape');
        } catch {
          // iOS Safari and some browsers disallow programmatic lock; rotate gate handles it cleanly
        }
      }
    } catch {
      this.handlers.onToast?.('💡 Tip: Use Add to Home Screen for full-screen landscape play!');
    }
    this.updateFullscreenButtonSupport();
    this.scheduleRefresh();
  }

  private bindEvents(): void {
    const signal = this.abortController.signal;

    this.chatBtn?.addEventListener(
      'click',
      () => {
        this.dismissFloatingDrawers();
        this.handlers.onSparkChat();
      },
      { signal }
    );

    this.replayBtn?.addEventListener(
      'click',
      () => {
        this.setControlsOpen(false);
        this.setReplayOpen(!this.replayOpen);
      },
      { signal }
    );

    this.controlsBtn?.addEventListener(
      'click',
      () => {
        this.setControlsOpen(!this.controlsOpen);
      },
      { signal }
    );

    this.controlsCloseBtn?.addEventListener(
      'click',
      () => {
        this.setControlsOpen(false);
      },
      { signal }
    );

    this.cinemaBtn?.addEventListener(
      'click',
      () => {
        this.setCinemaMode(!this.cinemaMode);
      },
      { signal }
    );

    this.cinemaRestoreBtn?.addEventListener(
      'click',
      () => {
        this.setCinemaMode(false);
      },
      { signal }
    );

    this.wallCycleBtn?.addEventListener(
      'click',
      () => {
        const nextMode = this.handlers.onCycleWallMode();
        this.setWallModeLabel(nextMode);
      },
      { signal }
    );

    this.fullscreenBtn?.addEventListener(
      'click',
      () => {
        void this.toggleFullscreen();
      },
      { signal }
    );

    this.mobileAdminBtn?.addEventListener(
      'click',
      () => {
        this.setControlsOpen(false);
        this.handlers.onOpenAdmin();
      },
      { signal }
    );

    window.addEventListener('resize', () => this.scheduleRefresh(), { signal });
    window.addEventListener(
      'orientationchange',
      () => {
        this.scheduleRefresh();
        if (this.orientationTimerId !== null) {
          window.clearTimeout(this.orientationTimerId);
        }
        // Mobile browsers sometimes settle visualViewport height ~150ms after orientationchange
        this.orientationTimerId = window.setTimeout(() => {
          this.orientationTimerId = null;
          this.refreshLayout(true);
        }, 180);
      },
      { signal }
    );
    window.visualViewport?.addEventListener('resize', () => this.scheduleRefresh(), { signal });
    this.coarseQuery?.addEventListener?.('change', this.onCoarseChange);
    document.addEventListener(
      'fullscreenchange',
      () => {
        this.updateFullscreenButtonSupport();
        this.scheduleRefresh();
      },
      { signal }
    );
    document.addEventListener(
      'webkitfullscreenchange',
      () => {
        this.updateFullscreenButtonSupport();
        this.scheduleRefresh();
      },
      { signal }
    );
  }

  /** Detaches all DOM/window listeners and cancels any pending resize rAF/timers. */
  dispose(): void {
    this.abortController.abort();
    this.coarseQuery?.removeEventListener?.('change', this.onCoarseChange);
    if (this.resizeRafId !== null) {
      window.cancelAnimationFrame(this.resizeRafId);
      this.resizeRafId = null;
    }
    if (this.orientationTimerId !== null) {
      window.clearTimeout(this.orientationTimerId);
      this.orientationTimerId = null;
    }
  }
}
