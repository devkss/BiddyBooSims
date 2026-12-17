import * as THREE from 'three';
import type { DeskMonitorScreenHandle, MonitorScreenMode } from '../models/pcPedestalDesk';
import { markSharedTexture } from '../resourceManager';

export type TvChannelKind = 'sports' | 'news' | 'films' | 'tv_series' | 'comedy';
export type SofaGameKind = 'game_racing' | 'game_fps' | 'game_poker';
export type TvScreenMode = 'off' | TvChannelKind | SofaGameKind;
export type ArcadeScreenMode = 'attract' | 'playing' | 'highscore' | 'gameover';

export const ALL_TV_CHANNELS: readonly TvChannelKind[] = [
  'sports',
  'news',
  'films',
  'tv_series',
  'comedy',
];

export const ALL_SOFA_GAMES: readonly SofaGameKind[] = [
  'game_racing',
  'game_fps',
  'game_poker',
];

export const TV_MODE_LABELS: Record<TvScreenMode, string> = {
  off: 'Standby (Off)',
  sports: '⚽ Sports Channel',
  news: '🗞️ News Channel',
  films: '🎬 Films Channel',
  tv_series: '📺 TV Series',
  comedy: '😂 Comedy Channel',
  game_racing: '🏎️ Car Racing (Console)',
  game_fps: '🎯 Call of Duty FPS (Console)',
  game_poker: '🃏 Poker Night (Console)',
};

const TV_W = 256;
const TV_H = 144;
const ARCADE_W = 192;
const ARCADE_H = 128;

/**
 * Draws the Living Room Wall TV frame (`256×144`) for all 5 TV channels,
 * all 3 sofa console video games (with 1P / 2P HUD support), and Standby/Off.
 */
export function renderTvScreenFrame(
  ctx: CanvasRenderingContext2D,
  mode: TvScreenMode,
  elapsed: number,
  twoPlayer = false
): void {
  const w = TV_W;
  const h = TV_H;

  if (mode === 'off') {
    ctx.fillStyle = '#0c0f15';
    ctx.fillRect(0, 0, w, h);
    // Subtle matte glass reflection diagonal sheen
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w * 0.42, 0);
    ctx.lineTo(w * 0.16, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
    // Tiny red standby LED bottom-right
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(w - 10, h - 7, 4, 3);
    return;
  }

  if (mode === 'sports') {
    // Lush striped football pitch (Man Utd vs rivals!)
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) {
      if (i % 2 === 0) {
        ctx.fillStyle = '#16a34a';
        ctx.fillRect(i * (w / 8), 24, w / 8, h - 24);
      }
    }
    // Stadium crowd upper tier
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, w, 24);
    for (let x = 4; x < w; x += 6) {
      ctx.fillStyle = x % 12 === 0 ? '#ef4444' : x % 18 === 0 ? '#f8fafc' : '#64748b';
      ctx.fillRect(x, 8 + ((x * 7) % 10), 3, 5);
    }
    // White pitch markings
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(10, 32, w - 20, h - 42);
    ctx.beginPath();
    ctx.moveTo(w / 2, 32);
    ctx.lineTo(w / 2, h - 10);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(w / 2, (32 + h - 10) / 2, 18, 0, Math.PI * 2);
    ctx.stroke();
    // Moving football & players (red Man Utd vs blue away)
    const ballX = w * 0.5 + Math.sin(elapsed * 1.9) * 84;
    const ballY = 82 + Math.cos(elapsed * 2.7) * 34;
    for (let p = 0; p < 5; p++) {
      const rx = 44 + p * 36 + Math.sin(elapsed * 2.1 + p * 1.3) * 14;
      const ry = 50 + ((p * 23) % 62) + Math.cos(elapsed * 1.7 + p) * 10;
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(rx - 3, ry - 4, 6, 8);
      const bx = 56 + p * 36 + Math.cos(elapsed * 1.8 + p * 1.7) * 16;
      const by = 48 + (((p + 2) * 29) % 64) + Math.sin(elapsed * 2.0 + p) * 10;
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(bx - 3, by - 4, 6, 8);
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ballX, ballY, 3.6, 0, Math.PI * 2);
    ctx.fill();
    // Scorebug banner
    ctx.fillStyle = 'rgba(15,23,42,0.88)';
    ctx.fillRect(8, 28, 108, 18);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(8, 28, 4, 18);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText('MUN 2-1 LIV  LIVE', 16, 40);
    // Occasional GOAL!! banner flash
    if (elapsed % 9.5 > 8.1) {
      ctx.fillStyle = 'rgba(220, 38, 38, 0.92)';
      ctx.fillRect(w * 0.25, h * 0.42, w * 0.5, 28);
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GOAL!!', w * 0.5, h * 0.42 + 20);
      ctx.textAlign = 'left';
    }
    return;
  }

  if (mode === 'news') {
    // News studio deep crimson/navy backdrop
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#0f172a');
    bg.addColorStop(1, '#450a0a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    // Animated studio globe wireframe rings
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.lineWidth = 1.2;
    const gx = 54;
    const gy = 62;
    ctx.beginPath();
    ctx.arc(gx, gy, 28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(gx, gy, 14 + Math.sin(elapsed * 1.4) * 10, 28, 0, 0, Math.PI * 2);
    ctx.stroke();
    // News anchor desk & silhouette
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(102, 88, 134, 30);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(102, 88, 134, 3);
    // Anchor suit & head (subtle talking nod)
    const nod = Math.sin(elapsed * 5.2) * 1.5;
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.roundRect(142, 60, 44, 30, 8);
    ctx.fill();
    ctx.fillStyle = '#f1c29b';
    ctx.beginPath();
    ctx.arc(164, 48 + nod, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(154, 36 + nod, 20, 7);
    // LIVE NEWS badge
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(10, 10, 82, 16);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText('NEWS 24 LIVE', 15, 22);
    // Scrolling bottom ticker
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, h - 22, w, 22);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 10px sans-serif';
    const headline =
      'BREAKING: UK RAIN FORECAST CONTINUES  •  AI TECH BOOM  •  MAN UTD TRANSFER LATEST  •  ';
    const scrollX = -((elapsed * 42) % 390);
    ctx.fillText(headline + headline, scrollX, h - 8);
    return;
  }

  if (mode === 'films') {
    // Cinematic widescreen action thriller with letterboxing
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, w, h);
    const sky = ctx.createLinearGradient(0, 16, 0, h - 16);
    sky.addColorStop(0, '#0f172a');
    sky.addColorStop(0.55, '#1e3a5f');
    sky.addColorStop(1, '#b45309');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 16, w, h - 32);
    // Dramatic city skyline silhouettes
    ctx.fillStyle = '#0b1120';
    const bld = [22, 46, 30, 62, 38, 54, 28, 66, 40, 32, 50];
    for (let i = 0; i < bld.length; i++) {
      const bx = i * 24;
      ctx.fillRect(bx, h - 16 - bld[i], 20, bld[i]);
    }
    // Sweeping helicopter searchlight beam!
    const sweepX = w * 0.5 + Math.sin(elapsed * 1.1) * 90;
    ctx.fillStyle = 'rgba(253, 224, 71, 0.24)';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 22);
    ctx.lineTo(sweepX - 24, h - 16);
    ctx.lineTo(sweepX + 24, h - 16);
    ctx.closePath();
    ctx.fill();
    // Moving car headlights along bottom boulevard
    const carX = ((elapsed * 58) % (w + 40)) - 20;
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(carX, h - 24, 10, 4);
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(w - carX, h - 24, 8, 4);
    // Cinema badge
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(w - 76, 20, 68, 14);
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 9px sans-serif';
    ctx.fillText('CINEMA HD', w - 70, 30);
    return;
  }

  if (mode === 'tv_series') {
    // Cozy warm-toned drama/sitcom boxset interior scene
    const room = ctx.createLinearGradient(0, 0, 0, h);
    room.addColorStop(0, '#312e81');
    room.addColorStop(0.65, '#4c1d95');
    room.addColorStop(1, '#1e1b4b');
    ctx.fillStyle = room;
    ctx.fillRect(0, 0, w, h);
    // Warm glowing window & cafe lamps
    ctx.fillStyle = '#fde68a';
    ctx.fillRect(24, 22, 48, 42);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(22, 41, 52, 3);
    ctx.fillRect(46, 22, 3, 42);
    // Two characters chatting in shot/reverse-shot rhythm
    const talkLeft = Math.floor(elapsed / 2.2) % 2 === 0;
    const drawActor = (cx: number, coat: string, speaking: boolean) => {
      const bob = speaking ? Math.sin(elapsed * 8.5) * 2.2 : 0;
      ctx.fillStyle = coat;
      ctx.beginPath();
      ctx.roundRect(cx - 18, 76 + bob, 36, 56, 10);
      ctx.fill();
      ctx.fillStyle = '#f5cba7';
      ctx.beginPath();
      ctx.arc(cx, 60 + bob, 13, 0, Math.PI * 2);
      ctx.fill();
      if (speaking) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillRect(cx - 12, 30, 24, 10);
      }
    };
    drawActor(96, '#be185d', talkLeft);
    drawActor(174, '#0369a1', !talkLeft);
    ctx.fillStyle = 'rgba(15,23,42,0.82)';
    ctx.fillRect(8, 8, 92, 16);
    ctx.fillStyle = '#c4b5fd';
    ctx.font = 'bold 9px sans-serif';
    ctx.fillText('SERIES • EP 04', 14, 19);
    return;
  }

  if (mode === 'comedy') {
    // Vibrant stand-up comedy club stage + brick curtain + bouncing HAHA!
    ctx.fillStyle = '#3b0764';
    ctx.fillRect(0, 0, w, h);
    // Brick club backdrop stripes
    ctx.fillStyle = '#581c87';
    for (let y = 18; y < h - 22; y += 14) {
      ctx.fillRect(0, y, w, 2);
    }
    // Bright golden stage spotlight cone
    const sway = Math.sin(elapsed * 2.6) * 18;
    ctx.fillStyle = 'rgba(250, 204, 21, 0.24)';
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2 - 54 + sway, h);
    ctx.lineTo(w / 2 + 54 + sway, h);
    ctx.closePath();
    ctx.fill();
    // Comedian silhouette + mic stand
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(w / 2 - 2, 64, 3, 60);
    ctx.beginPath();
    ctx.arc(w / 2 + 12 + sway * 0.2, 54, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(w / 2 + 4 + sway * 0.2, 64, 18, 48);
    // Floating HAHA! laugh bursts
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 13px sans-serif';
    const lift = (elapsed * 16) % 24;
    ctx.fillText('HA!', 26, 56 - lift * 0.5);
    ctx.fillText('HAHA!', 184, 72 - lift * 0.6);
    ctx.fillStyle = '#f472b6';
    ctx.fillText('COMEDY LIVE', 10, 18);
    return;
  }

  if (mode === 'game_racing') {
    // Classic pseudo-3D Turbo GT Car Racing with curving road & kerbs!
    const sky = ctx.createLinearGradient(0, 0, 0, 56);
    sky.addColorStop(0, '#0284c7');
    sky.addColorStop(1, '#7dd3fc');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, 58);
    // Grass verge
    ctx.fillStyle = '#15803d';
    ctx.fillRect(0, 56, w, h - 56);
    // Perspective curving highway strips
    const curve = Math.sin(elapsed * 1.4) * 34;
    const rows = 18;
    for (let r = 0; r < rows; r++) {
      const u0 = r / rows;
      const u1 = (r + 1) / rows;
      const y0 = 56 + u0 * (h - 56);
      const y1 = 56 + u1 * (h - 56);
      const halfW = 14 + u1 * 102;
      const cx = w / 2 + curve * Math.pow(1 - u1, 1.8);
      const stripe = (Math.floor(elapsed * 12) + r) % 2 === 0;
      // Red/white kerbs
      ctx.fillStyle = stripe ? '#ef4444' : '#f8fafc';
      ctx.fillRect(cx - halfW - 8, y0, (halfW + 8) * 2, y1 - y0 + 1);
      // Dark asphalt
      ctx.fillStyle = stripe ? '#334155' : '#1e293b';
      ctx.fillRect(cx - halfW, y0, halfW * 2, y1 - y0 + 1);
      // Dashed center line
      if (stripe) {
        ctx.fillStyle = '#facc15';
        ctx.fillRect(cx - 2, y0, 4, y1 - y0 + 1);
      }
    }
    // Player sports car (bright crimson rear bumper + glowing taillights!)
    const steerX = w / 2 + Math.sin(elapsed * 2.2) * 24;
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.roundRect(steerX - 24, h - 32, 48, 22, 5);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(steerX - 16, h - 38, 32, 10);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(steerX - 21, h - 22, 8, 5);
    ctx.fillRect(steerX + 13, h - 22, 8, 5);
    // Racing HUD
    ctx.fillStyle = 'rgba(15,23,42,0.84)';
    ctx.fillRect(6, 6, 92, 18);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 10px monospace';
    const mph = 152 + Math.round(Math.sin(elapsed * 2.4) * 28);
    ctx.fillText(`${mph} MPH  POS 1/8`, 10, 18);
    if (twoPlayer) {
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(w - 52, 6, 46, 16);
      ctx.fillStyle = '#0f172a';
      ctx.fillText('2P VS', w - 45, 17);
    }
    return;
  }

  if (mode === 'game_fps') {
    // Call of Duty-style tactical FPS HUD (radar, crosshair, muzzle burst, ammo)
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, w, h);
    // Urban desert dusk horizon + cover silhouettes
    const grad = ctx.createLinearGradient(0, 0, 0, h * 0.65);
    grad.addColorStop(0, '#1e293b');
    grad.addColorStop(1, '#78350f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h * 0.65);
    ctx.fillStyle = '#292524';
    ctx.fillRect(0, h * 0.62, w, h * 0.38);
    // Tactical crates & moving target silhouette
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(28, 56, 36, 46);
    ctx.fillRect(192, 52, 42, 52);
    const aimX = w / 2 + Math.sin(elapsed * 2.9) * 38;
    const aimY = h * 0.48 + Math.cos(elapsed * 2.1) * 16;
    // Glowing tactical crosshair + hit-marker burst
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(aimX, aimY, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(aimX - 18, aimY);
    ctx.lineTo(aimX + 18, aimY);
    ctx.moveTo(aimX, aimY - 18);
    ctx.lineTo(aimX, aimY + 18);
    ctx.stroke();
    // Periodic muzzle flash bottom-right
    const firing = (elapsed * 3.2) % 1 < 0.25;
    if (firing) {
      ctx.fillStyle = 'rgba(251, 191, 36, 0.85)';
      ctx.beginPath();
      ctx.arc(w - 58, h - 24, 16, 0, Math.PI * 2);
      ctx.fill();
    }
    // Minimap radar top-left
    ctx.fillStyle = 'rgba(6, 78, 59, 0.82)';
    ctx.fillRect(8, 8, 38, 38);
    ctx.strokeStyle = '#34d399';
    ctx.strokeRect(8, 8, 38, 38);
    ctx.fillStyle = '#f87171';
    ctx.fillRect(22 + Math.sin(elapsed * 2) * 8, 22, 4, 4);
    // Weapon / Ammo HUD
    ctx.fillStyle = 'rgba(15,23,42,0.85)';
    ctx.fillRect(w - 86, h - 22, 80, 16);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 10px monospace';
    const ammo = 30 - (Math.floor(elapsed * 4) % 24);
    ctx.fillText(`OPS  ${String(ammo).padStart(2, '0')}/120`, w - 82, h - 10);
    if (twoPlayer) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(w - 56, 8, 48, 16);
      ctx.fillStyle = '#0f172a';
      ctx.fillText('2P CO-OP', w - 53, 19);
    }
    return;
  }

  // mode === 'game_poker' — Royal Hold'em Poker table!
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, w, h);
  // Rich mahogany rail + emerald baize felt oval
  ctx.fillStyle = '#78350f';
  ctx.beginPath();
  ctx.ellipse(w / 2, h / 2 + 4, 114, 58, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#047857';
  ctx.beginPath();
  ctx.ellipse(w / 2, h / 2 + 4, 102, 48, 0, 0, Math.PI * 2);
  ctx.fill();
  // Animated 5-card community flop / turn / river reveal!
  const cards = ['A♠', 'K♠', 'Q♠', 'J♠', '10'];
  const shown = 3 + (Math.floor(elapsed / 1.8) % 3);
  for (let i = 0; i < 5; i++) {
    const cx = 56 + i * 30;
    const cy = 54;
    if (i < shown) {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(cx, cy, 24, 34);
      ctx.strokeStyle = '#cbd5e1';
      ctx.strokeRect(cx, cy, 24, 34);
      ctx.fillStyle = i % 2 === 0 ? '#0f172a' : '#dc2626';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(cards[i], cx + 3, cy + 21);
    } else {
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(cx, cy, 24, 34);
      ctx.strokeStyle = '#93c5fd';
      ctx.strokeRect(cx + 2, cy + 2, 20, 30);
    }
  }
  // Chip stacks
  for (const [cx, col] of [
    [66, '#ef4444'],
    [80, '#3b82f6'],
    [180, '#facc15'],
  ] as const) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(cx, 102, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(15,23,42,0.88)';
  ctx.fillRect(10, 8, 118, 16);
  ctx.fillStyle = '#fde047';
  ctx.font = 'bold 10px monospace';
  ctx.fillText(twoPlayer ? 'HOLDEM 2P  POT £2400' : 'HOLDEM  POT £2,400', 14, 19);
}

/**
 * Draws the Living Room 2-Player Arcade Machine CRT frame (`192×128`)
 * for attract mode, active Space Invaders gameplay, High Score celebration, and Game Over!
 */
export function renderArcadeScreenFrame(
  ctx: CanvasRenderingContext2D,
  mode: ArcadeScreenMode,
  elapsed: number
): void {
  const w = ARCADE_W;
  const h = ARCADE_H;

  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, 0, w, h);

  // Subtle retro starfield
  ctx.fillStyle = '#64748b';
  for (let i = 0; i < 16; i++) {
    const sx = (i * 37 + 11) % w;
    const sy = ((i * 29 + elapsed * (18 + (i % 3) * 12)) % h);
    ctx.fillRect(sx, sy, 2, 2);
  }

  if (mode === 'highscore') {
    const pulse = Math.floor(elapsed * 5) % 2 === 0;
    ctx.fillStyle = pulse ? '#facc15' : '#38bdf8';
    ctx.font = 'bold 16px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('★ NEW HIGH ★', w / 2, 48);
    ctx.fillStyle = '#f472b6';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('99,850', w / 2, 78);
    ctx.fillStyle = '#4ade80';
    ctx.font = 'bold 11px monospace';
    ctx.fillText('KANDY #1!', w / 2, 104);
    ctx.textAlign = 'left';
    return;
  }

  if (mode === 'gameover') {
    ctx.fillStyle = '#ef4444';
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('GAME OVER', w / 2, 58);
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 10px monospace';
    ctx.fillText('INSERT COIN', w / 2, 86);
    ctx.textAlign = 'left';
    return;
  }

  // Pixel alien wave rows
  const driftX = Math.sin(elapsed * 2.2) * 18;
  const alienColors = ['#f43f5e', '#facc15', '#38bdf8'];
  for (let row = 0; row < 3; row++) {
    ctx.fillStyle = alienColors[row];
    for (let col = 0; col < 6; col++) {
      const ax = 28 + col * 24 + driftX;
      const ay = 26 + row * 18 + (Math.floor(elapsed * 4 + col) % 2) * 2;
      ctx.fillRect(ax - 5, ay - 3, 10, 6);
      ctx.fillRect(ax - 7, ay, 14, 3);
    }
  }

  // Player laser ship(s) + laser bolts
  const shipX = w / 2 + Math.sin(elapsed * (mode === 'playing' ? 4.4 : 1.8)) * 56;
  ctx.fillStyle = '#4ade80';
  ctx.fillRect(shipX - 9, h - 18, 18, 6);
  ctx.fillRect(shipX - 3, h - 23, 6, 5);

  if (mode === 'playing') {
    const boltY = h - 24 - ((elapsed * 140) % 86);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(shipX - 1, boltY, 3, 10);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 10px monospace';
    const score = 12400 + Math.floor(elapsed * 150);
    ctx.fillText(`1UP ${score}`, 8, 13);
  } else {
    // Attract mode blinking prompt
    if (Math.floor(elapsed * 2.2) % 2 === 0) {
      ctx.fillStyle = '#fde047';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('PRESS 1P / 2P', w / 2, h - 34);
      ctx.textAlign = 'left';
    }
    ctx.fillStyle = '#93c5fd';
    ctx.font = 'bold 9px monospace';
    ctx.fillText('HI-SCORE 88400', 8, 13);
  }
}

/**
 * Unified 6 Hz Animated Screen Controller (`V2.60`, strictly ZERO PointLights).
 * Drives the Living Room Wall TV, 2-Player Arcade CRT, and Pedestal PC Monitor
 * from one throttled update loop and pauses cleanly when SIM Studio is soft-paused.
 */
export class AnimatedScreenController {
  targetFps = 6;

  private tvCanvas: HTMLCanvasElement | null = null;
  private tvCtx: CanvasRenderingContext2D | null = null;
  private tvTex: THREE.CanvasTexture | null = null;
  private tvMesh: THREE.Mesh | null = null;
  private tvMode: TvScreenMode = 'sports';
  private tvTwoPlayer = false;
  private tvElapsed = 0;
  private tvAccum = 0;
  private tvDirty = true;

  private arcadeCanvas: HTMLCanvasElement | null = null;
  private arcadeCtx: CanvasRenderingContext2D | null = null;
  private arcadeTex: THREE.CanvasTexture | null = null;
  private arcadeMesh: THREE.Mesh | null = null;
  private arcadeMode: ArcadeScreenMode = 'attract';
  private arcadeElapsed = 0;
  private arcadeAccum = 0;
  private arcadeDirty = true;

  private pcHandle: DeskMonitorScreenHandle | null = null;

  get currentTvMode(): TvScreenMode {
    return this.tvMode;
  }

  get isTvTwoPlayer(): boolean {
    return this.tvTwoPlayer;
  }

  get currentArcadeMode(): ArcadeScreenMode {
    return this.arcadeMode;
  }

  /** Attaches the Wall-Mounted Living Room TV screen plane (`LivingRoomTV_Screen`). */
  attachWallTvScreen(mesh: THREE.Mesh | null): void {
    if (this.tvMesh === mesh && (!mesh || this.tvTex)) return;
    this.tvMesh = mesh;
    if (!mesh || typeof document === 'undefined') return;
    if (!this.tvCanvas) {
      const c = document.createElement('canvas');
      c.width = TV_W;
      c.height = TV_H;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      this.tvCanvas = c;
      this.tvCtx = ctx;
      const tex = markSharedTexture(new THREE.CanvasTexture(c));
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      this.tvTex = tex;
    }
    const mat = mesh.material;
    if (mat instanceof THREE.MeshStandardMaterial && this.tvTex) {
      mat.map = this.tvTex;
      mat.emissiveMap = this.tvTex;
      mat.emissive.setHex(0xffffff);
      mat.needsUpdate = true;
    }
    this.tvDirty = true;
    this.flushTv();
  }

  /** Attaches the 2-Player Arcade Machine CRT live plane (`Arcade_LiveCrtScreen`). */
  attachArcadeScreen(mesh: THREE.Mesh | null): void {
    if (this.arcadeMesh === mesh && (!mesh || this.arcadeTex)) return;
    this.arcadeMesh = mesh;
    if (!mesh || typeof document === 'undefined') return;
    if (!this.arcadeCanvas) {
      const c = document.createElement('canvas');
      c.width = ARCADE_W;
      c.height = ARCADE_H;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      this.arcadeCanvas = c;
      this.arcadeCtx = ctx;
      const tex = markSharedTexture(new THREE.CanvasTexture(c));
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      this.arcadeTex = tex;
    }
    mesh.visible = true;
    const mat = mesh.material;
    if (mat instanceof THREE.MeshStandardMaterial && this.arcadeTex) {
      mat.map = this.arcadeTex;
      mat.emissiveMap = this.arcadeTex;
      mat.emissive.setHex(0xffffff);
      mat.emissiveIntensity = 0.62;
      mat.needsUpdate = true;
    }
    this.arcadeDirty = true;
    this.flushArcade();
  }

  /** Attaches or updates the live Pedestal PC Desk Monitor handle. */
  attachPcMonitor(handle: DeskMonitorScreenHandle | null): void {
    this.pcHandle = handle;
    if (handle) {
      handle.targetFps = this.targetFps;
    }
  }

  setTvMode(mode: TvScreenMode, twoPlayer = false): void {
    if (this.tvMode === mode && this.tvTwoPlayer === twoPlayer && !this.tvDirty) return;
    this.tvMode = mode;
    this.tvTwoPlayer = twoPlayer;
    this.tvDirty = true;
    this.flushTv();
  }

  setArcadeMode(mode: ArcadeScreenMode): void {
    if (this.arcadeMode === mode && !this.arcadeDirty) return;
    this.arcadeMode = mode;
    this.arcadeDirty = true;
    this.flushArcade();
  }

  setPcMode(mode: MonitorScreenMode): void {
    if (!this.pcHandle) return;
    if (this.pcHandle.mode !== mode) {
      this.pcHandle.setMode(mode);
    }
  }

  /** Advances all 3 screens at `targetFps` (6 Hz default). Pass `dt = 0` when soft-paused. */
  update(dt: number): { tvUpdated: boolean; arcadeUpdated: boolean; pcUpdated: boolean } {
    const safeDt = Math.max(0, dt);
    const minStep = 1 / Math.max(1, this.targetFps);
    let tvUpdated = false;
    let arcadeUpdated = false;
    let pcUpdated = false;

    if (this.tvCtx && this.tvTex) {
      if (this.tvDirty) {
        this.flushTv();
        tvUpdated = true;
      } else if (safeDt > 0 && this.tvMode !== 'off') {
        this.tvElapsed += safeDt;
        this.tvAccum += safeDt;
        if (this.tvAccum >= minStep) {
          this.tvAccum %= minStep;
          this.flushTv();
          tvUpdated = true;
        }
      }
    }

    if (this.arcadeCtx && this.arcadeTex) {
      if (this.arcadeDirty) {
        this.flushArcade();
        arcadeUpdated = true;
      } else if (safeDt > 0) {
        this.arcadeElapsed += safeDt;
        this.arcadeAccum += safeDt;
        if (this.arcadeAccum >= minStep) {
          this.arcadeAccum %= minStep;
          this.flushArcade();
          arcadeUpdated = true;
        }
      }
    }

    if (this.pcHandle) {
      this.pcHandle.targetFps = this.targetFps;
      pcUpdated = safeDt > 0 ? this.pcHandle.update(safeDt) : false;
    }

    return { tvUpdated, arcadeUpdated, pcUpdated };
  }

  private flushTv(): void {
    this.tvDirty = false;
    if (!this.tvCtx || !this.tvTex) return;
    renderTvScreenFrame(this.tvCtx, this.tvMode, this.tvElapsed, this.tvTwoPlayer);
    this.tvTex.needsUpdate = true;
    if (this.tvMesh?.material instanceof THREE.MeshStandardMaterial) {
      this.tvMesh.material.emissiveIntensity = this.tvMode === 'off' ? 0.04 : 0.62;
    }
  }

  private flushArcade(): void {
    this.arcadeDirty = false;
    if (!this.arcadeCtx || !this.arcadeTex) return;
    renderArcadeScreenFrame(this.arcadeCtx, this.arcadeMode, this.arcadeElapsed);
    this.arcadeTex.needsUpdate = true;
  }

  dispose(): void {
    this.tvTex?.dispose();
    this.arcadeTex?.dispose();
    this.tvTex = null;
    this.arcadeTex = null;
    this.tvCanvas = null;
    this.tvCtx = null;
    this.arcadeCanvas = null;
    this.arcadeCtx = null;
    this.tvMesh = null;
    this.arcadeMesh = null;
    this.pcHandle = null;
  }
}
