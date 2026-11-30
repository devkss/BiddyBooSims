import * as THREE from 'three';
import type { DialogueBeat, GeneratedConversation } from './types';

interface ActiveBubble {
  speakerId: string;
  el: HTMLDivElement;
  remainingSec: number;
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
  private queue: DialogueBeat[] = [];
  private nextBeatTimer = 0;

  constructor(host: HTMLElement) {
    this.host = host;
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
  }
}
