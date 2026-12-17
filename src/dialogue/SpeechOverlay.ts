import * as THREE from 'three';
import type {
  ReplayBubbleSnapshot,
  ReplaySleepBubbleSnapshot,
} from '../sim/ReplayRecorder';
import type { DialogueBeat, GeneratedConversation } from './types';

interface ActiveBubble {
  speakerId: string;
  speakerName: string;
  accentColor: string;
  text: string;
  el: HTMLDivElement;
  remainingSec: number;
  lastX?: number;
  lastY?: number;
  lastVisible?: boolean;
}

interface ActiveSleepBubble {
  speakerId: string;
  kind: 'sleep' | 'dream';
  text: string;
  el: HTMLDivElement;
  lastX?: number;
  lastY?: number;
  lastVisible?: boolean;
}

export interface HeadPositionProvider {
  getHeadWorldPos(speakerId: string): THREE.Vector3 | null;
  onSpeakerTalk?(speakerId: string, durationSec: number): void;
}

export interface BubbleLayoutItem {
  id: string;
  /** Desired bottom-center horizontal X in viewport px */
  x: number;
  /** Desired bottom-center vertical Y (bottom edge of bubble, CSS translate(-50%, -100%)) in viewport px */
  y: number;
  w: number;
  h: number;
  /** Lower priority number anchors first (0 = speech bubble, 1 = sleep/dream badge) */
  priority?: number;
}

export interface BubbleSafeBounds {
  minX: number;
  maxX: number;
  /** Minimum allowed TOP edge of a bubble (y - h >= minTop) */
  minTop: number;
  /** Maximum allowed BOTTOM edge of a bubble (y <= maxBottom) */
  maxBottom: number;
}

export interface ResolvedBubblePos {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Pure multi-pass bottom-center AABB overlap solver for projected 3D speech & sleep bubbles.
 * Matches CSS `transform: translate(-50%, -100%)` exactly (`left = x - w/2`, `right = x + w/2`,
 * `top = y - h`, `bottom = y`) and resolves dense Living Room clusters vertically first,
 * falling back to horizontal side-stepping if a cluster reaches the top HUD safe-area ceiling.
 */
export function resolveSpeechBubbleRects(
  items: readonly BubbleLayoutItem[],
  bounds: BubbleSafeBounds,
  pad = 10
): ResolvedBubblePos[] {
  if (items.length === 0) return [];

  const clampRect = (r: { x: number; y: number; w: number; h: number }): void => {
    const halfW = r.w * 0.5;
    const minCenterX = bounds.minX + halfW;
    const maxCenterX = Math.max(minCenterX, bounds.maxX - halfW);
    r.x = Math.max(minCenterX, Math.min(maxCenterX, r.x));

    const minY = bounds.minTop + r.h;
    const maxY = Math.max(minY, bounds.maxBottom);
    r.y = Math.max(minY, Math.min(maxY, r.y));
  };

  interface WorkingRect extends ResolvedBubblePos {
    origIndex: number;
    priority: number;
  }

  const rects: WorkingRect[] = items.map((item, origIndex) => {
    const r: WorkingRect = {
      id: item.id,
      x: item.x,
      y: item.y,
      w: Math.max(24, item.w),
      h: Math.max(18, item.h),
      origIndex,
      priority: item.priority ?? 0,
    };
    clampRect(r);
    return r;
  });

  // Sort so higher-priority & foreground (lower-on-screen / larger y) bubbles anchor first
  rects.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    if (Math.abs(b.y - a.y) > 1) return b.y - a.y;
    return a.x - b.x;
  });

  const maxPasses = 8;
  for (let pass = 0; pass < maxPasses; pass++) {
    let moved = false;

    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) {
        const anchor = rects[i];
        const mover = rects[j];

        const dx = mover.x - anchor.x;
        const reqX = (anchor.w + mover.w) * 0.5 + pad;
        const overlapX = reqX - Math.abs(dx);
        if (overlapX <= 0) continue;

        const topA = anchor.y - anchor.h;
        const topB = mover.y - mover.h;
        const overlapY = Math.min(anchor.y, mover.y) - Math.max(topA, topB) + pad;
        if (overlapY <= 0) continue;

        // Overlap detected! Prefer lifting `mover` cleanly above `anchor` if ceiling allows.
        const candidateUpY = topA - pad;
        if (candidateUpY - mover.h >= bounds.minTop) {
          mover.y = candidateUpY;
        } else {
          // Ceiling-clamped: try placing `mover` horizontally beside `anchor`
          const dir = dx < -0.5 ? -1 : dx > 0.5 ? 1 : j % 2 === 0 ? 1 : -1;
          const minCenterX = bounds.minX + mover.w * 0.5;
          const maxCenterX = Math.max(minCenterX, bounds.maxX - mover.w * 0.5);
          const sideX = anchor.x + dir * reqX;
          const oppX = anchor.x - dir * reqX;

          if (sideX >= minCenterX && sideX <= maxCenterX) {
            mover.x = sideX;
          } else if (oppX >= minCenterX && oppX <= maxCenterX) {
            mover.x = oppX;
          } else if (anchor.y + mover.h + pad <= bounds.maxBottom) {
            // Try placing `mover` cleanly below `anchor` if room exists
            mover.y = anchor.y + mover.h + pad;
          } else {
            // Last resort: push both apart horizontally inside safe bounds
            mover.x += dir * overlapX * 0.55;
            anchor.x -= dir * overlapX * 0.45;
          }
        }

        clampRect(anchor);
        clampRect(mover);
        moved = true;
      }
    }

    if (!moved) break;
  }

  const out: ResolvedBubblePos[] = new Array(items.length);
  for (const r of rects) {
    out[r.origIndex] = { id: r.id, x: r.x, y: r.y, w: r.w, h: r.h };
  }
  return out;
}

/**
 * Projects live multi-beat speech bubbles from 3D character head sockets into
 * crisp HTML bubbles, with multi-pass bottom-center AABB overlap avoidance
 * and dynamic HUD safe-area clamping.
 */
export class SpeechOverlay {
  private host: HTMLElement;
  private activeBubbles = new Map<string, ActiveBubble>();
  private sleepBubbles = new Map<string, ActiveSleepBubble>();
  private replayMode = false;
  private replayBubbles = new Map<string, ActiveBubble>();
  private replaySleepBubbles = new Map<string, ActiveSleepBubble>();
  private queue: DialogueBeat[] = [];
  private nextBeatTimer = 0;
  private readonly projVec = new THREE.Vector3();
  private cachedBounds: BubbleSafeBounds = {
    minX: 12,
    maxX: 1268,
    minTop: 76,
    maxBottom: 596,
  };
  private boundsRefreshTimer = 0;
  private lastViewportW = 0;
  private lastViewportH = 0;
  /** Optional listener invoked whenever a live speech bubble appears (feeds the 60s clickable chat log!) */
  onBubbleShown?: (
    speakerId: string,
    speakerName: string,
    accentColor: string,
    text: string
  ) => void;

  constructor(host: HTMLElement) {
    this.host = host;
  }

  /** Toggles compact cinema bubble sizing during Set Scenes */
  setCutsceneTranslucent(active: boolean): void {
    this.host.classList.toggle('scene-translucent', active);
  }

  playConversation(conv: GeneratedConversation): void {
    this.queue = [...conv.beats];
    this.nextBeatTimer = 0;
  }

  showSingleBubble(
    speakerId: string,
    speakerName: string,
    accentColor: string,
    text: string,
    durationSec = 3.0
  ): void {
    const existing = this.activeBubbles.get(speakerId);
    if (existing) {
      existing.el.remove();
      this.activeBubbles.delete(speakerId);
    }

    const el = document.createElement('div');
    el.className = 'speech-bubble';
    el.dataset.speaker = speakerId;
    el.style.borderColor = accentColor;
    el.style.setProperty('--bubble-accent', accentColor);

    const header = document.createElement('span');
    header.className = 'speech-speaker';
    header.textContent = speakerName;

    const body = document.createElement('span');
    body.textContent = text;

    el.append(header, body);
    this.host.appendChild(el);

    requestAnimationFrame(() => el.classList.add('visible'));

    this.activeBubbles.set(speakerId, {
      speakerId,
      speakerName,
      accentColor,
      text,
      el,
      remainingSec: durationSec,
      lastVisible: this.replayMode ? false : undefined,
    });
    if (!this.replayMode) {
      this.onBubbleShown?.(speakerId, speakerName, accentColor, text);
    } else {
      el.style.display = 'none';
    }
  }

  /** Returns the most recently shown live speaker ID (used by V2.59 room look-at glances). */
  getPrimaryActiveSpeakerId(): string | null {
    let last: string | null = null;
    for (const id of this.activeBubbles.keys()) {
      last = id;
    }
    return last;
  }

  /** Captures all currently visible live speech bubbles for the 60s DVR replay buffer. */
  getActiveBubbleSnapshots(): ReplayBubbleSnapshot[] {
    const out: ReplayBubbleSnapshot[] = [];
    for (const b of this.activeBubbles.values()) {
      out.push({
        speakerId: b.speakerId,
        speakerName: b.speakerName,
        accentColor: b.accentColor,
        text: b.text,
      });
    }
    return out;
  }

  /** Captures all currently visible live sleeping/dreaming badges for the 60s DVR replay buffer. */
  getSleepBubbleSnapshots(): ReplaySleepBubbleSnapshot[] {
    const out: ReplaySleepBubbleSnapshot[] = [];
    for (const s of this.sleepBubbles.values()) {
      out.push({
        speakerId: s.speakerId,
        kind: s.kind,
        text: s.text,
      });
    }
    return out;
  }

  /** Freezes & hides live bubbles without deleting them so Instant Replay can render scrubbed bubbles cleanly. */
  enterReplayMode(): void {
    if (this.replayMode) return;
    this.replayMode = true;
    for (const b of this.activeBubbles.values()) {
      b.el.style.display = 'none';
      b.lastVisible = false;
    }
    for (const s of this.sleepBubbles.values()) {
      s.el.style.display = 'none';
      s.lastVisible = false;
    }
  }

  /** Displays the exact speech & sleep/dream bubbles captured in a replayed frame (flicker-free DOM diffing!). */
  applyReplaySnapshot(
    bubbles: readonly ReplayBubbleSnapshot[],
    sleepBubbles: readonly ReplaySleepBubbleSnapshot[]
  ): void {
    if (!this.replayMode) this.enterReplayMode();

    const nextIds = new Set<string>();
    for (const b of bubbles) {
      nextIds.add(b.speakerId);
      const existing = this.replayBubbles.get(b.speakerId);
      if (
        existing &&
        existing.text === b.text &&
        existing.speakerName === b.speakerName &&
        existing.accentColor === b.accentColor
      ) {
        continue;
      }
      if (existing) {
        existing.el.remove();
        this.replayBubbles.delete(b.speakerId);
      }

      const el = document.createElement('div');
      el.className = 'speech-bubble visible';
      el.dataset.speaker = b.speakerId;
      el.style.borderColor = b.accentColor;
      el.style.setProperty('--bubble-accent', b.accentColor);

      const header = document.createElement('span');
      header.className = 'speech-speaker';
      header.textContent = b.speakerName;

      const body = document.createElement('span');
      body.textContent = b.text;

      el.append(header, body);
      this.host.appendChild(el);
      this.replayBubbles.set(b.speakerId, {
        speakerId: b.speakerId,
        speakerName: b.speakerName,
        accentColor: b.accentColor,
        text: b.text,
        el,
        remainingSec: 1,
      });
    }
    for (const [id, old] of [...this.replayBubbles.entries()]) {
      if (!nextIds.has(id)) {
        old.el.remove();
        this.replayBubbles.delete(id);
      }
    }

    const nextSleepIds = new Set<string>();
    for (const s of sleepBubbles) {
      nextSleepIds.add(s.speakerId);
      const existing = this.replaySleepBubbles.get(s.speakerId);
      if (existing && existing.kind === s.kind && existing.text === s.text) {
        continue;
      }
      if (existing) {
        existing.kind = s.kind;
        existing.text = s.text;
        existing.el.classList.toggle('is-dream', s.kind === 'dream');
        existing.el.textContent = s.text;
        continue;
      }
      const el = document.createElement('div');
      el.className = s.kind === 'dream' ? 'sleep-bubble is-dream visible' : 'sleep-bubble visible';
      el.dataset.speaker = s.speakerId;
      el.textContent = s.text;
      this.host.appendChild(el);
      this.replaySleepBubbles.set(s.speakerId, {
        speakerId: s.speakerId,
        kind: s.kind,
        text: s.text,
        el,
      });
    }
    for (const [id, old] of [...this.replaySleepBubbles.entries()]) {
      if (!nextSleepIds.has(id)) {
        old.el.remove();
        this.replaySleepBubbles.delete(id);
      }
    }
  }

  /** Clears replay bubbles and seamlessly restores the paused live bubbles! */
  exitReplayMode(): void {
    if (!this.replayMode) return;
    this.replayMode = false;
    for (const b of this.replayBubbles.values()) {
      b.el.remove();
    }
    this.replayBubbles.clear();
    for (const s of this.replaySleepBubbles.values()) {
      s.el.remove();
    }
    this.replaySleepBubbles.clear();
  }

  /**
   * Shows, updates, or clears a lightweight floating sleeping/snoring emoji or
   * upstairs nighttime personality dream bubble without interfering with dialogue bubbles!
   */
  setSleepBubble(
    speakerId: string,
    kind: 'sleep' | 'dream' | null,
    text = ''
  ): void {
    const existing = this.sleepBubbles.get(speakerId);
    if (!kind || !text) {
      if (existing) {
        existing.el.classList.remove('visible');
        setTimeout(() => existing.el.remove(), 220);
        this.sleepBubbles.delete(speakerId);
      }
      return;
    }

    if (existing && existing.kind === kind && existing.text === text) {
      return;
    }

    if (existing) {
      existing.kind = kind;
      existing.text = text;
      existing.el.classList.toggle('is-dream', kind === 'dream');
      existing.el.textContent = text;
      return;
    }

    const el = document.createElement('div');
    el.className = kind === 'dream' ? 'sleep-bubble is-dream' : 'sleep-bubble';
    el.dataset.speaker = speakerId;
    el.textContent = text;
    this.host.appendChild(el);
    requestAnimationFrame(() => el.classList.add('visible'));

    this.sleepBubbles.set(speakerId, {
      speakerId,
      kind,
      text,
      el,
    });
  }

  update(
    dt: number,
    camera: THREE.Camera,
    viewportWidth: number,
    viewportHeight: number,
    provider: HeadPositionProvider
  ): void {
    // In Replay Mode, keep live queue & timers frozen while smoothly projecting scrubbed replay bubbles!
    if (this.replayMode) {
      this.refreshSafeBounds(dt, viewportWidth, viewportHeight);
      this.projectBubbles(
        this.replayBubbles,
        this.replaySleepBubbles,
        camera,
        viewportWidth,
        viewportHeight,
        provider
      );
      return;
    }

    // 1. Advance multi-beat conversation queue sequentially
    if (this.queue.length > 0) {
      this.nextBeatTimer -= dt;
      if (this.nextBeatTimer <= 0) {
        const beat = this.queue.shift()!;
        this.showSingleBubble(
          beat.speakerId,
          `${beat.speakerEmoji} ${beat.speakerName}`,
          beat.accentColor,
          beat.text,
          beat.durationSec
        );
        provider.onSpeakerTalk?.(beat.speakerId, beat.durationSec);
        this.nextBeatTimer = beat.durationSec * 0.85;
      }
    }

    // 2. Expire finished live bubbles
    for (const [id, bubble] of [...this.activeBubbles.entries()]) {
      bubble.remainingSec -= dt;
      if (bubble.remainingSec <= 0) {
        bubble.el.classList.remove('visible');
        setTimeout(() => bubble.el.remove(), 220);
        this.activeBubbles.delete(id);
      }
    }

    // 3. Refresh cached HUD safe-area bounds (on resize or ~4 Hz) & project bubbles
    this.refreshSafeBounds(dt, viewportWidth, viewportHeight);
    this.projectBubbles(
      this.activeBubbles,
      this.sleepBubbles,
      camera,
      viewportWidth,
      viewportHeight,
      provider
    );
  }

  private refreshSafeBounds(dt: number, viewportWidth: number, viewportHeight: number): void {
    this.boundsRefreshTimer -= Math.max(0, dt);
    const resized =
      viewportWidth !== this.lastViewportW || viewportHeight !== this.lastViewportH;
    if (!resized && this.boundsRefreshTimer > 0) return;

    this.lastViewportW = viewportWidth;
    this.lastViewportH = viewportHeight;
    this.boundsRefreshTimer = 0.25;

    const isTouchLayout =
      typeof document !== 'undefined' &&
      document.documentElement.classList.contains('mobile-touch');
    const isPhoneRail =
      typeof document !== 'undefined' &&
      document.documentElement.classList.contains('mobile-phone-landscape');
    const isCinemaMode =
      typeof document !== 'undefined' &&
      document.documentElement.classList.contains('mobile-cinema-mode');

    let minX = 12;
    let maxX = viewportWidth - 12;
    let minTop = isTouchLayout ? (isCinemaMode ? 12 : 46) : 76;
    let maxBottom = isTouchLayout ? viewportHeight - 14 : viewportHeight - 124;

    if (typeof document !== 'undefined') {
      if (!isCinemaMode) {
        const topSelectors = ['.hud-top', '#scene-banner', '#build-banner'];
        for (const sel of topSelectors) {
          const el = document.querySelector<HTMLElement>(sel);
          if (!el || el.classList.contains('hidden')) continue;
          const rect = el.getBoundingClientRect();
          if (rect.height > 0 && rect.bottom > 0 && rect.width > 0) {
            minTop = Math.max(minTop, rect.bottom + 8);
          }
        }

        if (isPhoneRail) {
          // On Phone Landscape, cast avatars sit on the left rail & quick tools on the right rail (zero bottom bar!)
          const castDock = document.querySelector<HTMLElement>('.cast-dock');
          if (castDock) {
            const rect = castDock.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0 && rect.right < viewportWidth * 0.4) {
              minX = Math.max(minX, rect.right + 8);
            }
          }
          const rightRail = document.getElementById('mobile-right-rail');
          if (rightRail) {
            const rect = rightRail.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0 && rect.left > viewportWidth * 0.6) {
              maxX = Math.min(maxX, rect.left - 8);
            }
          }
          // Only reserve bottom space on Phone Landscape when the collapsible Replay Bar is open!
          const replayBar = document.getElementById('replay-bar');
          if (replayBar && !replayBar.classList.contains('hidden')) {
            const rect = replayBar.getBoundingClientRect();
            if (rect.height > 0 && rect.top < viewportHeight && rect.top > 0) {
              maxBottom = Math.min(maxBottom, rect.top - 10);
            }
          }
        } else {
          const bottomSelectors = ['.hud-bottom', '#replay-bar'];
          for (const sel of bottomSelectors) {
            const el = document.querySelector<HTMLElement>(sel);
            if (!el || el.classList.contains('hidden')) continue;
            const rect = el.getBoundingClientRect();
            if (rect.height > 0 && rect.top < viewportHeight) {
              maxBottom = Math.min(maxBottom, rect.top - 12);
            }
          }
        }

        const catalog = document.getElementById('catalog-drawer');
        if (catalog && !catalog.classList.contains('hidden')) {
          const rect = catalog.getBoundingClientRect();
          if (rect.width > 0 && rect.left < viewportWidth) {
            maxX = Math.min(maxX, rect.left - 12);
          }
        }
      }
    }

    // Guarantee non-inverted safe area even on very short/narrow windows
    maxX = Math.max(minX + 160, maxX);
    maxBottom = Math.max(minTop + 72, maxBottom);
    this.cachedBounds = { minX, maxX, minTop, maxBottom };
  }

  private projectBubbles(
    bubbleMap: Map<string, ActiveBubble>,
    sleepMap: Map<string, ActiveSleepBubble>,
    camera: THREE.Camera,
    viewportWidth: number,
    viewportHeight: number,
    provider: HeadPositionProvider
  ): void {
    interface ProjectedEntry {
      entry: ActiveBubble | ActiveSleepBubble;
      id: string;
      sx: number;
      sy: number;
      fallbackW: number;
      fallbackH: number;
      priority: number;
    }

    const visible: ProjectedEntry[] = [];
    const proj = this.projVec;

    // Pass 1: Project 3D head sockets and toggle display visibility
    for (const [id, bubble] of bubbleMap.entries()) {
      const worldPos = provider.getHeadWorldPos(id);
      if (!worldPos) {
        if (bubble.lastVisible !== false) {
          bubble.el.style.display = 'none';
          bubble.lastVisible = false;
        }
        continue;
      }

      proj.copy(worldPos).project(camera);
      if (proj.z > 1) {
        if (bubble.lastVisible !== false) {
          bubble.el.style.display = 'none';
          bubble.lastVisible = false;
        }
        continue;
      }

      if (bubble.lastVisible !== true) {
        bubble.el.style.display = 'block';
        bubble.lastVisible = true;
      }
      visible.push({
        entry: bubble,
        id: `speech:${id}`,
        sx: (proj.x * 0.5 + 0.5) * viewportWidth,
        sy: (-proj.y * 0.5 + 0.5) * viewportHeight - 14,
        fallbackW: 180,
        fallbackH: 50,
        priority: 0,
      });
    }

    for (const [id, sb] of sleepMap.entries()) {
      if (bubbleMap.has(id)) {
        if (sb.lastVisible !== false) {
          sb.el.style.display = 'none';
          sb.lastVisible = false;
        }
        continue;
      }

      const worldPos = provider.getHeadWorldPos(id);
      if (!worldPos) {
        if (sb.lastVisible !== false) {
          sb.el.style.display = 'none';
          sb.lastVisible = false;
        }
        continue;
      }

      proj.copy(worldPos).project(camera);
      if (proj.z > 1) {
        if (sb.lastVisible !== false) {
          sb.el.style.display = 'none';
          sb.lastVisible = false;
        }
        continue;
      }

      if (sb.lastVisible !== true) {
        sb.el.style.display = 'block';
        sb.lastVisible = true;
      }
      visible.push({
        entry: sb,
        id: `sleep:${id}`,
        sx: (proj.x * 0.5 + 0.5) * viewportWidth,
        sy: (-proj.y * 0.5 + 0.5) * viewportHeight - 12,
        fallbackW: sb.kind === 'dream' ? 112 : 64,
        fallbackH: 32,
        priority: 1,
      });
    }

    if (visible.length === 0) return;

    // Pass 2: Batch all DOM size reads BEFORE any style writes (zero layout thrashing!)
    const layoutItems: BubbleLayoutItem[] = visible.map((v) => ({
      id: v.id,
      x: v.sx,
      y: v.sy,
      w: v.entry.el.offsetWidth || v.fallbackW,
      h: v.entry.el.offsetHeight || v.fallbackH,
      priority: v.priority,
    }));

    // Pass 3: Solve exact bottom-center AABB non-overlap inside dynamic HUD safe-area bounds
    const resolved = resolveSpeechBubbleRects(layoutItems, this.cachedBounds, 10);

    // Pass 4: Batch all style writes (only mutating DOM when position changed >= 0.5 px)
    for (let i = 0; i < visible.length; i++) {
      const target = visible[i].entry;
      const pos = resolved[i];
      const rx = Math.round(pos.x * 2) * 0.5;
      const ry = Math.round(pos.y * 2) * 0.5;
      if (target.lastX !== rx) {
        target.el.style.left = `${rx.toFixed(1)}px`;
        target.lastX = rx;
      }
      if (target.lastY !== ry) {
        target.el.style.top = `${ry.toFixed(1)}px`;
        target.lastY = ry;
      }
    }
  }
}
