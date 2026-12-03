import * as THREE from 'three';
import type { DialogueBeat, GeneratedConversation } from './types';

interface ActiveBubble {
  speakerId: string;
  el: HTMLDivElement;
  remainingSec: number;
}

interface ActiveSleepBubble {
  speakerId: string;
  kind: 'sleep' | 'dream';
  text: string;
  el: HTMLDivElement;
}

export interface HeadPositionProvider {
  getHeadWorldPos(speakerId: string): THREE.Vector3 | null;
  onSpeakerTalk?(speakerId: string, durationSec: number): void;
}

/**
 * Projects live multi-beat speech bubbles from 3D character head sockets into
 * crisp HTML bubbles, with automatic overlap avoidance when speakers stand close.
 */
export class SpeechOverlay {
  private host: HTMLElement;
  private activeBubbles = new Map<string, ActiveBubble>();
  private sleepBubbles = new Map<string, ActiveSleepBubble>();
  private queue: DialogueBeat[] = [];
  private nextBeatTimer = 0;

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
      el,
      remainingSec: durationSec,
    });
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

    // 2. Expire finished bubbles & project remaining bubbles to 2D screen space
    const placedRects: Array<{ x: number; y: number; w: number; h: number }> = [];
    const proj = new THREE.Vector3();

    for (const [id, bubble] of [...this.activeBubbles.entries()]) {
      bubble.remainingSec -= dt;
      if (bubble.remainingSec <= 0) {
        bubble.el.classList.remove('visible');
        setTimeout(() => bubble.el.remove(), 220);
        this.activeBubbles.delete(id);
        continue;
      }

      const worldPos = provider.getHeadWorldPos(id);
      if (!worldPos) {
        bubble.el.style.display = 'none';
        continue;
      }

      proj.copy(worldPos).project(camera);
      if (proj.z > 1) {
        bubble.el.style.display = 'none';
        continue;
      }

      bubble.el.style.display = 'block';
      let sx = (proj.x * 0.5 + 0.5) * viewportWidth;
      let sy = (-proj.y * 0.5 + 0.5) * viewportHeight - 14;

      const bw = bubble.el.offsetWidth || 180;
      const bh = bubble.el.offsetHeight || 50;

      // Clamp cleanly inside screen bounds
      sx = Math.max(bw / 2 + 12, Math.min(viewportWidth - bw / 2 - 12, sx));
      sy = Math.max(bh + 76, Math.min(viewportHeight - 90, sy));

      // Collision-free vertical nudge if overlapping another live bubble
      for (const rect of placedRects) {
        const overlapX = Math.abs(sx - rect.x) < (bw + rect.w) * 0.5 + 8;
        const overlapY = Math.abs(sy - rect.y) < (bh + rect.h) * 0.5 + 8;
        if (overlapX && overlapY) {
          sy = Math.max(bh + 76, rect.y - rect.h - 10);
        }
      }

      placedRects.push({ x: sx, y: sy, w: bw, h: bh });
      bubble.el.style.left = `${sx.toFixed(1)}px`;
      bubble.el.style.top = `${sy.toFixed(1)}px`;
    }

    // 3. Project lightweight floating sleeping/snoring emojis & nighttime personality dream bubbles
    for (const [id, sb] of this.sleepBubbles.entries()) {
      // Dialogue speech bubble takes priority if the character just spoke
      if (this.activeBubbles.has(id)) {
        sb.el.style.display = 'none';
        continue;
      }

      const worldPos = provider.getHeadWorldPos(id);
      if (!worldPos) {
        sb.el.style.display = 'none';
        continue;
      }

      proj.copy(worldPos).project(camera);
      if (proj.z > 1) {
        sb.el.style.display = 'none';
        continue;
      }

      sb.el.style.display = 'block';
      let sx = (proj.x * 0.5 + 0.5) * viewportWidth;
      let sy = (-proj.y * 0.5 + 0.5) * viewportHeight - 12;
      const bw = sb.el.offsetWidth || (sb.kind === 'dream' ? 112 : 64);
      const bh = sb.el.offsetHeight || 32;

      sx = Math.max(bw / 2 + 10, Math.min(viewportWidth - bw / 2 - 10, sx));
      sy = Math.max(bh + 72, Math.min(viewportHeight - 86, sy));

      for (const rect of placedRects) {
        const overlapX = Math.abs(sx - rect.x) < (bw + rect.w) * 0.5 + 6;
        const overlapY = Math.abs(sy - rect.y) < (bh + rect.h) * 0.5 + 6;
        if (overlapX && overlapY) {
          sy = Math.max(bh + 72, rect.y - rect.h - 8);
        }
      }

      placedRects.push({ x: sx, y: sy, w: bw, h: bh });
      sb.el.style.left = `${sx.toFixed(1)}px`;
      sb.el.style.top = `${sy.toFixed(1)}px`;
    }
  }
}
