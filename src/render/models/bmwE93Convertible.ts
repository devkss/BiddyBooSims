import * as THREE from 'three';
import type { TimeOfDay } from '../../dialogue/types';
import { markSharedTexture } from '../resourceManager';

export type ConvertibleRoofTarget = 'up' | 'down';

export interface BmwE93RoofState {
  target: ConvertibleRoofTarget;
  /** 0 = roof fully UP & windows closed, 1 = roof fully stowed DOWN in boot */
  progress: number;
  isMoving: boolean;
}

let plateFrontTexCache: THREE.CanvasTexture | null = null;
let plateRearTexCache: THREE.CanvasTexture | null = null;
let roundelTexCache: THREE.CanvasTexture | null = null;
let alloy225mTexCache: THREE.CanvasTexture | null = null;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Generates crisp UK front (white) or rear (yellow) registration plate (`YC09 XUF`) with left blue band.
 */
function createUkPlateTexture(isRear: boolean): THREE.CanvasTexture {
  if (isRear && plateRearTexCache) return plateRearTexCache;
  if (!isRear && plateFrontTexCache) return plateFrontTexCache;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = isRear ? '#f6d136' : '#f4f6f8';
  ctx.fillRect(0, 0, 256, 64);

  // Left UK/EU blue strip
  ctx.fillStyle = '#1845a8';
  ctx.fillRect(0, 0, 28, 64);
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(14, 21, 7, 0, Math.PI * 2);
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 12px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GB', 14, 48);

  // Crisp UK plate border & bold plate characters
  ctx.strokeStyle = '#1f2937';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, 252, 60);

  ctx.fillStyle = '#111827';
  ctx.font = '900 37px "Arial Narrow", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('YC09 XUF', 142, 34);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  markSharedTexture(tex);
  if (isRear) plateRearTexCache = tex;
  else plateFrontTexCache = tex;
  return tex;
}

/**
 * Generates classic BMW blue-and-white roundel badge with black outer ring & chrome rim.
 */
function createBmwRoundelTexture(): THREE.CanvasTexture {
  if (roundelTexCache) return roundelTexCache;
  const SIZE = 128;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const c = SIZE / 2;

  ctx.clearRect(0, 0, SIZE, SIZE);
  // Outer chrome rim
  ctx.fillStyle = '#d7dee6';
  ctx.beginPath();
  ctx.arc(c, c, 60, 0, Math.PI * 2);
  ctx.fill();

  // Glossy black BMW lettering ring
  ctx.fillStyle = '#14171c';
  ctx.beginPath();
  ctx.arc(c, c, 54, 0, Math.PI * 2);
  ctx.fill();

  // Inner blue & white Bavarian quadrants
  const innerR = 36;
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(c, c, innerR, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1d75c8';
  ctx.beginPath();
  ctx.moveTo(c, c);
  ctx.arc(c, c, innerR, Math.PI, Math.PI * 1.5);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(c, c);
  ctx.arc(c, c, innerR, 0, Math.PI * 0.5);
  ctx.closePath();
  ctx.fill();

  // Crisp inner chrome crosshair & ring
  ctx.strokeStyle = '#d7dee6';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(c, c, innerR, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  markSharedTexture(tex);
  roundelTexCache = tex;
  return tex;
}

/**
 * Generates iconic 19" gunmetal metallic BMW M-Sport Style 225M 10-twin-spoke alloy wheel face
 * matching the user's real 2009 BMW 335i E93 photos (with brake disc backing & BMW center cap!).
 */
function createAlloy225mTexture(): THREE.CanvasTexture {
  if (alloy225mTexCache) return alloy225mTexCache;
  const SIZE = 256;
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d')!;
  const c = SIZE / 2;

  // Deep shadow wheel barrel + metallic ventilated brake rotor behind spokes
  ctx.fillStyle = '#191d22';
  ctx.fillRect(0, 0, SIZE, SIZE);

  ctx.fillStyle = '#4e555e';
  ctx.beginPath();
  ctx.arc(c, c, 82, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#242930';
  ctx.beginPath();
  ctx.arc(c, c, 52, 0, Math.PI * 2);
  ctx.fill();

  // Subtle brake caliper accent on left side behind spokes
  ctx.fillStyle = '#6b7280';
  ctx.fillRect(c - 78, c - 24, 24, 48);

  // Outer gunmetal rim lip
  ctx.strokeStyle = '#9aa1aa';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(c, c, 114, 0, Math.PI * 2);
  ctx.stroke();

  // 10 crisp M-Sport 225M Y-twin gunmetal spokes radiating from center hub
  for (let i = 0; i < 10; i++) {
    const baseAng = (i / 10) * Math.PI * 2;
    for (const pairOff of [-0.095, 0.095]) {
      const a1 = baseAng + pairOff * 0.45;
      const a2 = baseAng + pairOff;
      ctx.strokeStyle = '#8b929b';
      ctx.lineWidth = 7.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a1) * 30, c + Math.sin(a1) * 30);
      ctx.lineTo(c + Math.cos(a2) * 108, c + Math.sin(a2) * 108);
      ctx.stroke();

      // Machined light highlight edge along each twin spoke
      ctx.strokeStyle = '#b9c0c9';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a1) * 32, c + Math.sin(a1) * 32);
      ctx.lineTo(c + Math.cos(a2) * 106, c + Math.sin(a2) * 106);
      ctx.stroke();
    }
  }

  // Center lug hub + 5 dark lug holes
  ctx.fillStyle = '#7e858f';
  ctx.beginPath();
  ctx.arc(c, c, 34, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1f242a';
  for (let l = 0; l < 5; l++) {
    const la = (l / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(c + Math.cos(la) * 23, c + Math.sin(la) * 23, 3.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Mini blue-and-white BMW roundel center cap
  ctx.fillStyle = '#111418';
  ctx.beginPath();
  ctx.arc(c, c, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(c, c, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1d75c8';
  ctx.beginPath();
  ctx.moveTo(c, c);
  ctx.arc(c, c, 9.5, Math.PI, Math.PI * 1.5);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(c, c);
  ctx.arc(c, c, 9.5, 0, Math.PI * 0.5);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  markSharedTexture(tex);
  alloy225mTexCache = tex;
  return tex;
}

/**
 * Interactive 2009 Alpine White BMW 335i E93 M-Sport Retractable Hardtop Convertible (`YC09 XUF`).
 * - Purely decorative street landmark outside the house (unreachable by characters/pets)
 * - Features sculpted E93 coupe/roadster body, 19" gunmetal Style 225M alloys, kidney grilles,
 *   corona angel-eye headlights, twin 335i exhausts, UK RHD 4-seat leather cabin & rollover hoops
 * - Authentic 4-stage choreographed 3-piece folding hardtop animation:
 *   Windows drop -> Reverse-hinged boot swings open -> 3-piece hardtop stacks & stows into boot -> Boot shuts flush!
 * - Strictly uses ZERO PointLights (emissive headlight rings & tail lightbars only).
 */
export class BmwE93Convertible {
  readonly root = new THREE.Group();
  readonly roofSnowCap: THREE.Mesh;

  private roofTarget: ConvertibleRoofTarget = 'up';
  /** 0 = roof fully UP, 1 = roof fully stowed DOWN */
  private roofProgress = 0;
  private replayRoofProgress: number | null = null;
  private readonly cycleDurationSec = 4.6;
  private indicatorTimer = 0;

  // Animated 3-piece retractable hardtop rig parts
  private bootLidPivot = new THREE.Group();
  private roofClamshellPivot = new THREE.Group();
  private rearRoofShell = new THREE.Group();
  private midRoofPanel = new THREE.Group();
  private frontRoofPanel = new THREE.Group();
  private sideWindowsGroup = new THREE.Group();

  // Emissive lights (0 PointLights!)
  private angelEyeMat!: THREE.MeshStandardMaterial;
  private tailLightMat!: THREE.MeshStandardMaterial;
  private indicatorMat!: THREE.MeshStandardMaterial;

  private isSnowWeather = false;

  constructor() {
    this.root.name = 'BMW_335i_E93_Convertible';

    const whitePaintMat = new THREE.MeshStandardMaterial({
      color: 0xf3f5f3, // Crisp Alpine White 300
      roughness: 0.2,
      metalness: 0.14,
    });
    const whiteLowerMat = new THREE.MeshStandardMaterial({
      color: 0xeaece9,
      roughness: 0.26,
      metalness: 0.1,
    });
    const glossBlackMat = new THREE.MeshStandardMaterial({
      color: 0x16191e,
      roughness: 0.28,
      metalness: 0.25,
    });
    const darkTrimMat = new THREE.MeshStandardMaterial({
      color: 0x262a30,
      roughness: 0.72,
      metalness: 0.15,
    });
    const chromeMat = new THREE.MeshStandardMaterial({
      color: 0xe6edf4,
      roughness: 0.14,
      metalness: 0.9,
    });
    const leatherMat = new THREE.MeshStandardMaterial({
      color: 0x2a2d33, // Dakota black/anthracite leather sport seats
      roughness: 0.68,
      metalness: 0.05,
    });
    const cabinCarpetMat = new THREE.MeshStandardMaterial({
      color: 0x1c1e22,
      roughness: 0.95,
    });
    const dashTrimMat = new THREE.MeshStandardMaterial({
      color: 0x8f97a3, // Brushed aluminum interior trim strip
      roughness: 0.34,
      metalness: 0.65,
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x1e2c38,
      roughness: 0.08,
      metalness: 0.22,
      transparent: true,
      opacity: 0.56,
      side: THREE.DoubleSide,
    });
    const snowMat = new THREE.MeshStandardMaterial({
      color: 0xf4f8ff,
      roughness: 0.65,
      metalness: 0.02,
    });

    this.angelEyeMat = new THREE.MeshStandardMaterial({
      color: 0xe8f3ff,
      emissive: 0xdbeeff,
      emissiveIntensity: 0.22,
      roughness: 0.15,
    });
    this.tailLightMat = new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      emissive: 0xdc2626,
      emissiveIntensity: 0.12,
      roughness: 0.22,
    });
    this.indicatorMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.0,
      roughness: 0.3,
    });

    // 1. Sculpted Side Flanks (Extruded real E93 profile with curved wheel wells!)
    this.buildBodyShell(whitePaintMat, whiteLowerMat, glossBlackMat, darkTrimMat, chromeMat);

    // 2. Front M-Sport Fascia (Kidney grilles, headlights, angel-eyes, fogs, YC09 XUF plate, BMW badge)
    this.buildFrontFascia(whitePaintMat, glossBlackMat, chromeMat);

    // 3. Rear M-Sport Fascia (L-shaped LED taillights, twin 335i exhausts, diffuser, rear plate, badge)
    this.buildRearFascia(darkTrimMat, chromeMat);

    // 4. Four 19" Gunmetal M-Sport Style 225M Alloy Wheels
    this.buildWheels(darkTrimMat);

    // 5. Detailed UK RHD 4-Seat Open-Air Leather Interior + Windscreen + Wing Mirrors
    this.buildInteriorAndWindscreen(
      whitePaintMat,
      glossBlackMat,
      darkTrimMat,
      chromeMat,
      leatherMat,
      cabinCarpetMat,
      dashTrimMat,
      glassMat
    );

    // 6. Reverse-Hinged Rear Boot Decklid (opens backwards to swallow the 3-piece hardtop!)
    this.buildReverseHingedBoot(whitePaintMat, chromeMat, darkTrimMat);

    // 7. Authentic 3-Piece Retractable Metal Hardtop + Dropping Frameless Side Windows
    this.roofSnowCap = this.buildThreePieceFoldingHardtop(
      whitePaintMat,
      glossBlackMat,
      chromeMat,
      glassMat,
      snowMat
    );

    // Mark every mesh for direct click raycasting!
    this.root.traverse((child) => {
      child.userData.bmwConvertible = true;
    });

    this.applyRoofPose(0);
  }

  private buildBodyShell(
    whitePaintMat: THREE.MeshStandardMaterial,
    whiteLowerMat: THREE.MeshStandardMaterial,
    glossBlackMat: THREE.MeshStandardMaterial,
    darkTrimMat: THREE.MeshStandardMaterial,
    chromeMat: THREE.MeshStandardMaterial
  ): void {
    // 2D Side profile in (z -> shapeX, y -> shapeY) extruded across flank thickness (0.26m)
    // Length: z = -2.24 (rear bumper) to +2.28 (front nose) = 4.52m
    const sideShape = new THREE.Shape();
    // Start at rear lower valance
    sideShape.moveTo(-2.18, 0.24);
    sideShape.lineTo(-1.74, 0.22);
    // Rear wheel arch cutout centered at z = -1.34, r = 0.38
    sideShape.absarc(-1.34, 0.34, 0.38, Math.PI * 1.1, -Math.PI * 0.1, true);
    // Low sporty M-Sport side skirt between axles
    sideShape.lineTo(1.02, 0.18);
    // Front wheel arch cutout centered at z = +1.42, r = 0.38
    sideShape.absarc(1.42, 0.34, 0.38, Math.PI * 1.1, -Math.PI * 0.1, true);
    // Front M-Sport bumper lower lip curving up to sleek BMW nose
    sideShape.lineTo(2.19, 0.2);
    sideShape.quadraticCurveTo(2.3, 0.38, 2.26, 0.56);
    // Long low-slung E93 sculpted bonnet rising gently to base of windscreen
    sideShape.quadraticCurveTo(1.82, 0.72, 0.86, 0.84);
    // Crisp flat coupe beltline along doors & rear quarter
    sideShape.lineTo(-1.12, 0.87);
    sideShape.lineTo(-2.14, 0.88);
    // Crisp vertical-tucked E93 tail down to rear bumper
    sideShape.quadraticCurveTo(-2.26, 0.72, -2.24, 0.42);
    sideShape.closePath();

    const flankThick = 0.24;
    const flankGeo = new THREE.ExtrudeGeometry(sideShape, {
      depth: flankThick,
      bevelEnabled: true,
      bevelThickness: 0.028,
      bevelSize: 0.022,
      bevelSegments: 2,
    });
    // Map shape (X=z, Y=y, Z=extrudeX) into car local space (X=width, Y=up, Z=forward)
    // Rotate +90 deg around Y: (x, y, z) -> (z, y, -x), so mirror X first via rotateY(-PI/2): (x,y,z) -> (-z, y, x)
    flankGeo.rotateY(-Math.PI / 2);

    // Left flank (passenger side, local +X: 0.65 .. 0.89)
    const leftFlank = new THREE.Mesh(flankGeo, whitePaintMat);
    leftFlank.position.set(0.87, 0, 0);
    leftFlank.castShadow = true;
    leftFlank.receiveShadow = true;
    this.root.add(leftFlank);

    // Right flank (driver side, local -X: -0.89 .. -0.65)
    const rightFlank = new THREE.Mesh(flankGeo, whitePaintMat);
    rightFlank.position.set(-0.87 + flankThick, 0, 0);
    rightFlank.castShadow = true;
    rightFlank.receiveShadow = true;
    this.root.add(rightFlank);

    // Dark underbody floor pan + wheelhouse inner liners so there's zero see-through beneath arches!
    const underpan = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.14, 4.18), darkTrimMat);
    underpan.position.set(0, 0.25, 0.04);
    underpan.castShadow = true;
    this.root.add(underpan);

    // Solid front engine bay block + gracefully sloped Alpine White sculpted bonnet lid
    const engineCore = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.44, 1.38), whiteLowerMat);
    engineCore.position.set(0, 0.49, 1.48);
    engineCore.castShadow = true;
    this.root.add(engineCore);

    const bonnet = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.08, 1.48), whitePaintMat);
    bonnet.position.set(0, 0.74, 1.48);
    bonnet.rotation.x = 0.155; // Sleek forward downward rake toward kidney grilles!
    bonnet.castShadow = true;
    bonnet.receiveShadow = true;
    this.root.add(bonnet);

    // Subtle bonnet power-dome crease lines (classic E92/E93 character!)
    for (const bx of [-0.36, 0.36]) {
      const crease = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.025, 1.36), whitePaintMat);
      crease.position.set(bx, 0.785, 1.46);
      crease.rotation.x = 0.155;
      this.root.add(crease);
    }

    // Recessed open dark boot storage bay (visible whenever boot lid swings backwards!)
    const bootFloor = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.08, 1.15), darkTrimMat);
    bootFloor.position.set(0, 0.36, -1.56);
    this.root.add(bootFloor);

    const rearBulkhead = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.56, 0.12), darkTrimMat);
    rearBulkhead.position.set(0, 0.62, -0.96);
    this.root.add(rearBulkhead);

    const rearTailWall = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.54, 0.14), whitePaintMat);
    rearTailWall.position.set(0, 0.56, -2.18);
    rearTailWall.castShadow = true;
    this.root.add(rearTailWall);

    // Sleek Chrome E93 Convertible Beltline Trim running along both doors & wrapping around rear deck!
    for (const sx of [-0.88, 0.88]) {
      const beltTrim = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.026, 2.02), chromeMat);
      beltTrim.position.set(sx, 0.875, -0.14);
      this.root.add(beltTrim);

      // Flush Alpine White door handle & crisp tiny side-repeater indicator on front fender (Photo 1!)
      const handle = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.036, 0.18), whitePaintMat);
      handle.position.set(sx + (sx > 0 ? 0.018 : -0.018), 0.72, -0.26);
      this.root.add(handle);

      const repeater = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.028, 0.09), chromeMat);
      repeater.position.set(sx + (sx > 0 ? 0.015 : -0.015), 0.62, 0.96);
      this.root.add(repeater);

      // Subtle dark vertical door seam lines
      for (const dz of [-0.66, 0.68]) {
        const seam = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.62, 0.009), glossBlackMat);
        seam.position.set(sx + (sx > 0 ? 0.012 : -0.012), 0.54, dz);
        this.root.add(seam);
      }
    }
  }

  private buildFrontFascia(
    whitePaintMat: THREE.MeshStandardMaterial,
    glossBlackMat: THREE.MeshStandardMaterial,
    chromeMat: THREE.MeshStandardMaterial
  ): void {
    // Sculpted Alpine White M-Sport rounded nose & bonnet transition (Photo 2 sleek curved E93 front!)
    const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.34, 0.2), whitePaintMat);
    frontBumper.position.set(0, 0.37, 2.18);
    frontBumper.castShadow = true;
    this.root.add(frontBumper);

    // Smooth curved upper nose bridge blending the sloped bonnet into the kidney grilles
    const noseBridge = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.125, 1.66, 12, 1, false, 0, Math.PI),
      whitePaintMat
    );
    noseBridge.rotation.z = Math.PI / 2;
    noseBridge.position.set(0, 0.56, 2.17);
    noseBridge.castShadow = true;
    this.root.add(noseBridge);

    // Rounded front M-Sport bumper corners so headlights wrap sleekly around the fenders
    for (const side of [-1, 1]) {
      const corner = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.14, 0.36, 10),
        whitePaintMat
      );
      corner.position.set(side * 0.75, 0.39, 2.16);
      corner.castShadow = true;
      this.root.add(corner);
    }

    // Wide lower central M-Sport black honeycomb air dam + side fog-light pockets (Photo 2!)
    const centerDam = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.14, 0.08), glossBlackMat);
    centerDam.position.set(0, 0.27, 2.27);
    this.root.add(centerDam);

    for (const side of [-1, 1]) {
      const fogPocket = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.13, 0.08), glossBlackMat);
      fogPocket.position.set(side * 0.62, 0.27, 2.25);
      fogPocket.rotation.y = side * -0.18;
      this.root.add(fogPocket);

      const fogLamp = new THREE.Mesh(
        new THREE.CylinderGeometry(0.036, 0.036, 0.03, 10),
        this.angelEyeMat
      );
      fogLamp.rotation.x = Math.PI / 2;
      fogLamp.position.set(side * 0.66, 0.27, 2.29);
      this.root.add(fogLamp);
    }

    // Iconic Twin Chrome-Ringed BMW Kidney Grilles (z = 2.28)
    for (const side of [-1, 1]) {
      const kidneyChrome = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.17, 0.045), chromeMat);
      kidneyChrome.position.set(side * 0.21, 0.54, 2.275);
      kidneyChrome.rotation.y = side * -0.09;
      this.root.add(kidneyChrome);

      const kidneyInner = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.135, 0.052), glossBlackMat);
      kidneyInner.position.set(side * 0.21, 0.54, 2.278);
      kidneyInner.rotation.y = side * -0.09;
      this.root.add(kidneyInner);

      // Vertical chrome/silver slats inside kidney grilles
      for (let s = -2; s <= 2; s++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.128, 0.058), chromeMat);
        slat.position.set(side * 0.21 + s * 0.048, 0.54, 2.282);
        this.root.add(slat);
      }
    }

    // Swept-back E93 Bi-Xenon Headlights + Twin Luminous Corona Angel-Eye Rings!
    const lensMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.12,
      metalness: 0.35,
      transparent: true,
      opacity: 0.45,
    });
    for (const side of [-1, 1]) {
      const hlGroup = new THREE.Group();
      hlGroup.position.set(side * 0.64, 0.56, 2.18);
      hlGroup.rotation.y = side * -0.26;

      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.145, 0.12), glossBlackMat);
      hlGroup.add(housing);

      // Twin Corona Angel-Eye Halo Rings inside each headlight!
      for (const ox of [-0.08, 0.08]) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.042, 0.009, 6, 14),
          this.angelEyeMat
        );
        ring.position.set(ox, 0, 0.062);
        hlGroup.add(ring);
      }

      const clearCover = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.15, 0.025), lensMat);
      clearCover.position.set(0, 0, 0.068);
      hlGroup.add(clearCover);
      this.root.add(hlGroup);
    }

    // Bonnet Nose BMW Roundel Badge
    const roundelMat = new THREE.MeshStandardMaterial({
      map: createBmwRoundelTexture(),
      roughness: 0.2,
      metalness: 0.25,
      transparent: true,
    });
    const noseBadge = new THREE.Mesh(new THREE.CircleGeometry(0.048, 16), roundelMat);
    noseBadge.rotation.x = -Math.PI / 2 + 0.24;
    noseBadge.position.set(0, 0.655, 2.21);
    this.root.add(noseBadge);

    // Front White UK Number Plate (`YC09 XUF`)
    const frontPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.115, 0.022),
      new THREE.MeshStandardMaterial({ map: createUkPlateTexture(false), roughness: 0.35 })
    );
    frontPlate.position.set(0, 0.39, 2.295);
    this.root.add(frontPlate);
  }

  private buildRearFascia(
    darkTrimMat: THREE.MeshStandardMaterial,
    chromeMat: THREE.MeshStandardMaterial
  ): void {
    // M-Sport lower dark graphite rear diffuser
    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.16, 0.14), darkTrimMat);
    diffuser.position.set(0, 0.27, -2.22);
    this.root.add(diffuser);

    // Signature BMW 335i Dual Twin-Exit Chrome Exhaust Tips (1 left, 1 right!)
    const exhaustInnerMat = new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.9 });
    for (const side of [-1, 1]) {
      const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.14, 14), chromeMat);
      tip.rotation.x = Math.PI / 2;
      tip.position.set(side * 0.52, 0.26, -2.26);
      this.root.add(tip);

      const bore = new THREE.Mesh(new THREE.CircleGeometry(0.038, 12), exhaustInnerMat);
      bore.rotation.y = Math.PI;
      bore.position.set(side * 0.52, 0.26, -2.332);
      this.root.add(bore);
    }

    // Iconic L-Shaped E93 Ruby-Red LED Taillights + Amber Indicator Strips
    for (const side of [-1, 1]) {
      const tlOuter = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.06), this.tailLightMat);
      tlOuter.position.set(side * 0.66, 0.72, -2.24);
      tlOuter.rotation.y = side * 0.14;
      this.root.add(tlOuter);

      const amberStrip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.066), this.indicatorMat);
      amberStrip.position.set(side * 0.66, 0.75, -2.245);
      amberStrip.rotation.y = side * 0.14;
      this.root.add(amberStrip);
    }

    // Rear Yellow UK Number Plate (`YC09 XUF`) + Boot BMW Roundel
    const rearPlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.115, 0.022),
      new THREE.MeshStandardMaterial({ map: createUkPlateTexture(true), roughness: 0.35 })
    );
    rearPlate.position.set(0, 0.56, -2.255);
    rearPlate.rotation.y = Math.PI;
    this.root.add(rearPlate);

    const roundelMat = new THREE.MeshStandardMaterial({
      map: createBmwRoundelTexture(),
      roughness: 0.2,
      metalness: 0.25,
      transparent: true,
    });
    const rearBadge = new THREE.Mesh(new THREE.CircleGeometry(0.044, 16), roundelMat);
    rearBadge.rotation.y = Math.PI;
    rearBadge.position.set(0, 0.74, -2.255);
    this.root.add(rearBadge);
  }

  private buildWheels(darkTrimMat: THREE.MeshStandardMaterial): void {
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x191c20, roughness: 0.88 });
    const alloyMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createAlloy225mTexture(),
      roughness: 0.32,
      metalness: 0.55,
    });

    const wheelRadius = 0.335;
    const wheelWidth = 0.24;
    const tireGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 24);
    tireGeo.rotateZ(Math.PI / 2);

    const rimFaceGeo = new THREE.CircleGeometry(wheelRadius * 0.79, 24);

    const wheelSpots: Array<{ x: number; z: number; isLeft: boolean }> = [
      { x: 0.82, z: 1.42, isLeft: true },
      { x: -0.82, z: 1.42, isLeft: false },
      { x: 0.82, z: -1.34, isLeft: true },
      { x: -0.82, z: -1.34, isLeft: false },
    ];

    for (const w of wheelSpots) {
      const wg = new THREE.Group();
      wg.position.set(w.x, wheelRadius, w.z);

      const tire = new THREE.Mesh(tireGeo, tireMat);
      tire.castShadow = true;
      tire.receiveShadow = true;
      wg.add(tire);

      // Gunmetal Style 225M multi-spoke alloy face mounted flush on outer side!
      const face = new THREE.Mesh(rimFaceGeo, alloyMat);
      face.rotation.y = w.isLeft ? Math.PI / 2 : -Math.PI / 2;
      face.position.x = w.isLeft ? wheelWidth / 2 + 0.004 : -wheelWidth / 2 - 0.004;
      wg.add(face);

      // Inner wheelhouse backing disc
      const backDisc = new THREE.Mesh(rimFaceGeo, darkTrimMat);
      backDisc.rotation.y = w.isLeft ? -Math.PI / 2 : Math.PI / 2;
      backDisc.position.x = w.isLeft ? -wheelWidth / 2 - 0.002 : wheelWidth / 2 + 0.002;
      wg.add(backDisc);

      this.root.add(wg);
    }
  }

  private buildInteriorAndWindscreen(
    whitePaintMat: THREE.MeshStandardMaterial,
    glossBlackMat: THREE.MeshStandardMaterial,
    darkTrimMat: THREE.MeshStandardMaterial,
    chromeMat: THREE.MeshStandardMaterial,
    leatherMat: THREE.MeshStandardMaterial,
    cabinCarpetMat: THREE.MeshStandardMaterial,
    dashTrimMat: THREE.MeshStandardMaterial,
    glassMat: THREE.MeshStandardMaterial
  ): void {
    const cabin = new THREE.Group();
    cabin.name = 'BMW_E93_Open_Cabin';

    // Recessed cabin floor + center transmission tunnel
    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.06, 1.82), cabinCarpetMat);
    floor.position.set(0, 0.28, -0.06);
    floor.receiveShadow = true;
    cabin.add(floor);

    const tunnel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 1.56), darkTrimMat);
    tunnel.position.set(0, 0.46, 0.02);
    cabin.add(tunnel);

    // Sculpted BMW Dashboard + Dual-Binnacle Instrument Hood + Brushed Aluminum Strip + iDrive Screen
    const dash = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.32, 0.44), darkTrimMat);
    dash.position.set(0, 0.72, 0.66);
    dash.castShadow = true;
    cabin.add(dash);

    const alumStrip = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.048, 0.03), dashTrimMat);
    alumStrip.position.set(0, 0.73, 0.435);
    cabin.add(alumStrip);

    // Center iDrive nav display hood
    const idrive = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.12), glossBlackMat);
    idrive.position.set(0, 0.89, 0.62);
    cabin.add(idrive);

    // Gear selector & iDrive rotary dial on center console
    const gearKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.12, 8), chromeMat);
    gearKnob.position.set(0, 0.68, 0.26);
    cabin.add(gearKnob);

    // UK RIGHT-HAND-DRIVE (local -X = right side!) M-Sport 3-Spoke Steering Wheel + Gauge Binnacle!
    const driverX = -0.38;
    const binnacle = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.24), darkTrimMat);
    binnacle.position.set(driverX, 0.89, 0.62);
    cabin.add(binnacle);

    const steeringCol = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.2, 8), darkTrimMat);
    steeringCol.rotation.x = Math.PI / 2 - 0.28;
    steeringCol.position.set(driverX, 0.79, 0.44);
    cabin.add(steeringCol);

    const steeringRim = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.019, 8, 20), leatherMat);
    steeringRim.position.set(driverX, 0.82, 0.35);
    steeringRim.rotation.x = -0.32;
    cabin.add(steeringRim);

    const steeringHub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 12), darkTrimMat);
    steeringHub.rotation.x = Math.PI / 2 - 0.32;
    steeringHub.position.set(driverX, 0.82, 0.35);
    cabin.add(steeringHub);

    // 4 Sculpted Dakota Leather Sport Seats (2 Front Bucket Seats + 2 Rear Convertible Seats)
    const buildSeat = (x: number, z: number, scale: number) => {
      const seat = new THREE.Group();
      seat.position.set(x, 0.34, z);
      const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.48 * scale, 0.13, 0.48 * scale), leatherMat);
      cushion.position.set(0, 0.08, 0.06);
      cushion.castShadow = true;
      seat.add(cushion);

      // Side sport bolsters
      for (const bx of [-0.22 * scale, 0.22 * scale]) {
        const bolster = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46 * scale, 0.14), leatherMat);
        bolster.position.set(bx, 0.34 * scale, -0.14);
        bolster.rotation.x = -0.16;
        seat.add(bolster);
      }

      const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.44 * scale, 0.54 * scale, 0.11), leatherMat);
      backrest.position.set(0, 0.36 * scale, -0.16);
      backrest.rotation.x = -0.18;
      backrest.castShadow = true;
      seat.add(backrest);

      const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.24 * scale, 0.17 * scale, 0.09), leatherMat);
      headrest.position.set(0, 0.72 * scale, -0.22);
      headrest.rotation.x = -0.12;
      headrest.castShadow = true;
      seat.add(headrest);

      return seat;
    };

    // Front driver (-0.38) & passenger (+0.38) sport bucket seats
    cabin.add(buildSeat(-0.38, -0.02, 1.0));
    cabin.add(buildSeat(0.38, -0.02, 1.0));
    // Rear left & right convertible seats
    cabin.add(buildSeat(-0.36, -0.68, 0.88));
    cabin.add(buildSeat(0.36, -0.68, 0.88));

    // Twin Brushed-Aluminum E93 Rollover Protection Hoops behind rear headrests!
    for (const rx of [-0.36, 0.36]) {
      const hoop = new THREE.Mesh(
        new THREE.TorusGeometry(0.11, 0.018, 6, 14, Math.PI),
        chromeMat
      );
      hoop.position.set(rx, 0.88, -0.92);
      cabin.add(hoop);
    }

    // Raked Panoramic Front Windscreen + Tapered Alpine White A-Pillars + Header Rail + Rearview Mirror + Wipers
    const wsGroup = new THREE.Group();
    wsGroup.position.set(0, 0.84, 0.86);
    wsGroup.rotation.x = -0.98; // Authentic sporty ~56-degree E93 windscreen rake!

    const wsGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 0.72), glassMat);
    wsGlass.position.set(0, 0.36, 0);
    wsGroup.add(wsGlass);

    for (const side of [-1, 1]) {
      const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.76, 0.058), whitePaintMat);
      aPillar.position.set(side * 0.695, 0.37, 0);
      aPillar.rotation.z = side * 0.08; // Sleek tapered E93 coupe tumblehome!
      aPillar.castShadow = true;
      wsGroup.add(aPillar);
    }
    const headerBar = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.062, 0.062), whitePaintMat);
    headerBar.position.set(0, 0.745, 0);
    headerBar.castShadow = true;
    wsGroup.add(headerBar);

    // Interior rear-view mirror & windscreen wipers
    const rvMirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.055, 0.04), glossBlackMat);
    rvMirror.position.set(0, 0.62, -0.05);
    wsGroup.add(rvMirror);

    for (const wx of [-0.26, 0.22]) {
      const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.016, 0.016), glossBlackMat);
      wiper.position.set(wx, 0.04, 0.02);
      wiper.rotation.z = 0.08;
      wsGroup.add(wiper);
    }
    cabin.add(wsGroup);

    // Sculpted Alpine White Aerodynamic Side Wing Mirrors
    for (const side of [-1, 1]) {
      const mirrorGroup = new THREE.Group();
      mirrorGroup.position.set(side * 0.94, 0.9, 0.56);
      const stem = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.04, 0.07), glossBlackMat);
      stem.position.set(side * -0.04, -0.02, 0);
      const housing = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.095, 0.11), whitePaintMat);
      housing.castShadow = true;
      mirrorGroup.add(stem, housing);
      cabin.add(mirrorGroup);
    }

    this.root.add(cabin);
  }

  /**
   * Reverse-hinged rear boot decklid (hinged at rear tail z = -2.14, y = 0.88 so it swings BACKWARDS
   * just like a genuine BMW E93 retractable hardtop!).
   */
  private buildReverseHingedBoot(
    whitePaintMat: THREE.MeshStandardMaterial,
    chromeMat: THREE.MeshStandardMaterial,
    darkTrimMat: THREE.MeshStandardMaterial
  ): void {
    this.bootLidPivot.name = 'BMW_E93_Boot_Lid_Pivot';
    this.bootLidPivot.position.set(0, 0.88, -2.14);

    // Sleek Alpine White flat boot lid spanning forward from hinge (local z: 0 .. +1.18)
    const lidMesh = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.055, 1.18), whitePaintMat);
    lidMesh.position.set(0, 0.01, 0.59);
    lidMesh.castShadow = true;
    lidMesh.receiveShadow = true;
    this.bootLidPivot.add(lidMesh);

    // Dark underside trunk liner
    const liner = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.02, 1.1), darkTrimMat);
    liner.position.set(0, -0.02, 0.58);
    this.bootLidPivot.add(liner);

    // Rear chrome lip finisher along front edge of boot deck
    const deckTrim = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.024, 0.03), chromeMat);
    deckTrim.position.set(0, 0.038, 1.17);
    this.bootLidPivot.add(deckTrim);

    this.root.add(this.bootLidPivot);
  }

  /**
   * Builds the authentic 3-piece Alpine White E93 metal hardtop (Front panel, Middle panel, Rear
   * C-pillar + rear glass shell) + frameless side windows that drop into the doors!
   */
  private buildThreePieceFoldingHardtop(
    whitePaintMat: THREE.MeshStandardMaterial,
    glossBlackMat: THREE.MeshStandardMaterial,
    chromeMat: THREE.MeshStandardMaterial,
    glassMat: THREE.MeshStandardMaterial,
    snowMat: THREE.MeshStandardMaterial
  ): THREE.Mesh {
    // 1. Dropping Frameless Side Windows (lower smoothly down into doors at p = 0.00..0.16!)
    this.sideWindowsGroup.name = 'BMW_E93_Side_Windows';
    for (const side of [-1, 1]) {
      // Front door + rear quarter curved side glass silhouette
      const winShape = new THREE.Shape();
      winShape.moveTo(-0.92, 0.0);
      winShape.lineTo(0.68, 0.0);
      winShape.lineTo(0.28, 0.42);
      winShape.quadraticCurveTo(-0.22, 0.48, -0.74, 0.36);
      winShape.quadraticCurveTo(-0.94, 0.24, -0.92, 0.0);
      const winGeo = new THREE.ShapeGeometry(winShape);
      winGeo.rotateY(-Math.PI / 2);

      const winMesh = new THREE.Mesh(winGeo, glassMat);
      winMesh.position.set(side * 0.77, 0.87, 0);
      this.sideWindowsGroup.add(winMesh);

      // Crisp slim glossy-black B-pillar vertical divider between front & rear side windows
      const divider = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.43, 0.032), glossBlackMat);
      divider.position.set(side * 0.775, 1.08, -0.22);
      this.sideWindowsGroup.add(divider);
    }
    this.root.add(this.sideWindowsGroup);

    // 2. Main Clamshell Pivot hinged near rear parcel shelf (z = -1.04, y = 0.86)
    // Swings the stacked 3-piece hardtop cleanly backwards down into the open rear boot!
    this.roofClamshellPivot.name = 'BMW_E93_Hardtop_Clamshell';
    this.roofClamshellPivot.position.set(0, 0.86, -1.04);

    // Piece C (Rear C-Pillar + Sloped Rear Glass Shell) — anchored to clamshell pivot
    // Local coordinates are relative to (0, 0.86, -1.04):
    // Windscreen header is at world (0, 1.28, +0.25) -> local (0, +0.42, +1.29)
    // Rear deck touch point is at world (0, 0.88, -1.16) -> local (0, +0.02, -0.12)
    this.rearRoofShell.name = 'Hardtop_Piece_Rear';
    const rearGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.56), glassMat);
    rearGlass.position.set(0, 0.22, 0.09);
    rearGlass.rotation.x = 0.84;
    this.rearRoofShell.add(rearGlass);

    // Wide sculpted Alpine White C-pillars with iconic BMW Hofmeister kink sweep!
    for (const side of [-1, 1]) {
      const cPillar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.62, 0.09), whitePaintMat);
      cPillar.position.set(side * 0.64, 0.24, 0.1);
      cPillar.rotation.x = 0.84;
      cPillar.rotation.z = side * 0.14;
      cPillar.castShadow = true;
      this.rearRoofShell.add(cPillar);

      // Subtle chrome upper arch molding along roofline
      const archTrim = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.026, 0.42), chromeMat);
      archTrim.position.set(side * 0.68, 0.44, 0.48);
      this.rearRoofShell.add(archTrim);
    }
    // Rear upper roof cross-bow header
    const rearBow = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.055, 0.28), whitePaintMat);
    rearBow.position.set(0, 0.45, 0.42);
    rearBow.rotation.x = 0.12;
    rearBow.castShadow = true;
    this.rearRoofShell.add(rearBow);
    this.roofClamshellPivot.add(this.rearRoofShell);

    // Piece B (Middle Roof Panel) — folds neatly over Rear Shell!
    this.midRoofPanel.name = 'Hardtop_Piece_Middle';
    const midMesh = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.052, 0.46), whitePaintMat);
    midMesh.castShadow = true;
    midMesh.receiveShadow = true;
    this.midRoofPanel.add(midMesh);
    for (const side of [-1, 1]) {
      const midTrim = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.025, 0.46), glossBlackMat);
      midTrim.position.set(side * 0.68, -0.01, 0);
      this.midRoofPanel.add(midTrim);
    }
    this.roofClamshellPivot.add(this.midRoofPanel);

    // Piece A (Front Roof Panel — locks flush onto windscreen header!) — stacks cleanly on Middle + Rear!
    this.frontRoofPanel.name = 'Hardtop_Piece_Front';
    const frontMesh = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.048, 0.52), whitePaintMat);
    frontMesh.castShadow = true;
    frontMesh.receiveShadow = true;
    this.frontRoofPanel.add(frontMesh);
    for (const side of [-1, 1]) {
      const frontTrim = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.022, 0.52), glossBlackMat);
      frontTrim.position.set(side * 0.68, -0.01, 0);
      this.frontRoofPanel.add(frontTrim);
    }
    this.roofClamshellPivot.add(this.frontRoofPanel);

    // Crisp winter snow layer on top of hardtop (only visible when snowing AND roof is UP!)
    const roofSnow = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.036, 1.06), snowMat);
    roofSnow.position.set(0, 0.495, 0.84);
    roofSnow.visible = false;
    this.roofClamshellPivot.add(roofSnow);

    this.root.add(this.roofClamshellPivot);
    return roofSnow;
  }

  /** Commands the convertible hardtop to fold down or raise back up smoothly. */
  setRoofTarget(target: ConvertibleRoofTarget): void {
    this.roofTarget = target;
  }

  /** Toggles between Roof Down and Roof Up, returning the new target state. */
  toggleRoof(): ConvertibleRoofTarget {
    this.roofTarget = this.roofTarget === 'up' ? 'down' : 'up';
    return this.roofTarget;
  }

  getRoofState(): BmwE93RoofState {
    const goal = this.roofTarget === 'down' ? 1 : 0;
    const isMoving = Math.abs(this.roofProgress - goal) > 0.001;
    return {
      target: this.roofTarget,
      progress: this.roofProgress,
      isMoving,
    };
  }

  /**
   * Applies a visual-only roof pose during 3D DVR Replay Mode without mutating live `roofProgress`
   * or `roofTarget`. Pass `null` on Replay exit to immediately restore the live roof pose.
   */
  setReplayRoofProgress(progress: number | null): void {
    if (progress === null) {
      this.replayRoofProgress = null;
      this.applyRoofPose(this.roofProgress);
      return;
    }
    const clamped = Math.max(0, Math.min(1, progress));
    this.replayRoofProgress = clamped;
    this.applyRoofPose(clamped);
  }

  /** Updates evening/night emissive Corona Angel-Eyes & LED taillights + snow cap visibility. */
  setEnvironment(snowing: boolean, timeOfDay: TimeOfDay): void {
    this.isSnowWeather = snowing;
    const isNight = timeOfDay === 'night';
    const isEvening = timeOfDay === 'evening';
    this.angelEyeMat.emissiveIntensity = isNight ? 1.65 : isEvening ? 0.95 : 0.22;
    this.tailLightMat.emissiveIntensity = isNight ? 1.45 : isEvening ? 0.82 : 0.12;
    this.syncSnowCapVisibility(this.replayRoofProgress ?? this.roofProgress);
  }

  private syncSnowCapVisibility(progress = this.roofProgress): void {
    // Only show snow dusting on the metal hardtop when snowing AND roof is fully closed!
    this.roofSnowCap.visible = this.isSnowWeather && progress < 0.04;
  }

  /** Advances the 4-stage choreographed 3-piece retractable hardtop animation smoothly. */
  update(dt: number): void {
    if (this.replayRoofProgress !== null) return;
    const goal = this.roofTarget === 'down' ? 1 : 0;
    const diff = goal - this.roofProgress;
    if (Math.abs(diff) > 0.0005) {
      const step = dt / this.cycleDurationSec;
      this.roofProgress =
        diff > 0
          ? Math.min(goal, this.roofProgress + step)
          : Math.max(goal, this.roofProgress - step);
      this.applyRoofPose(this.roofProgress);

      // Subtle amber rear indicator pulse while roof mechanism is in motion!
      this.indicatorTimer += dt;
      this.indicatorMat.emissiveIntensity = Math.sin(this.indicatorTimer * 12) > 0 ? 1.3 : 0.05;
    } else {
      if (this.roofProgress !== goal) {
        this.roofProgress = goal;
        this.applyRoofPose(this.roofProgress);
      }
      if (this.indicatorMat.emissiveIntensity !== 0) {
        this.indicatorMat.emissiveIntensity = 0;
        this.indicatorTimer = 0;
      }
    }
  }

  /**
   * Maps normalized roof progress `p` (`0 = Roof Up`, `1 = Roof Stowed Down`) onto all 4
   * mechanical stages with smooth cubic easing and zero geometry clipping!
   */
  private applyRoofPose(p: number): void {
    // Stage 1 (0.00 -> 0.16): Frameless side windows glide smoothly down into doors!
    const winDrop = smoothstep(0.0, 0.16, p);
    this.sideWindowsGroup.position.y = -winDrop * 0.44;
    this.sideWindowsGroup.visible = winDrop < 0.96;

    // Stage 2 (0.16 -> 0.38) & Stage 4 (0.78 -> 1.00): Reverse-hinged boot lid opens backwards & shuts!
    const bootOpen = smoothstep(0.16, 0.38, p) * (1 - smoothstep(0.78, 1.0, p));
    this.bootLidPivot.rotation.x = -bootOpen * 1.12; // Opens cleanly ~64 degrees backwards!

    // Stage 3a (0.32 -> 0.56): Front & Middle panels lift slightly and stack tightly onto Rear shell!
    const stackT = smoothstep(0.32, 0.56, p);
    const arcLift = Math.sin(stackT * Math.PI) * 0.09;

    // Middle panel slides smoothly back from z=+0.74 -> z=+0.34, y=+0.46 -> +0.49
    this.midRoofPanel.position.set(
      0,
      THREE.MathUtils.lerp(0.458, 0.495, stackT) + arcLift * 0.55,
      THREE.MathUtils.lerp(0.74, 0.34, stackT)
    );
    this.midRoofPanel.rotation.x = THREE.MathUtils.lerp(0.03, 0.12, stackT);

    // Front panel meets windscreen header flush at (y=+0.422, z=+1.08), lifts over middle & stacks at z=+0.30!
    this.frontRoofPanel.position.set(
      0,
      THREE.MathUtils.lerp(0.422, 0.548, stackT) + arcLift,
      THREE.MathUtils.lerp(1.08, 0.3, stackT)
    );
    this.frontRoofPanel.rotation.x = THREE.MathUtils.lerp(0.11, 0.12, stackT);

    // Stage 3b (0.50 -> 0.80): 4-bar pantograph carries the 3-layer hardtop sandwich cleanly back
    // over the open boot lip and drops it flat & flush INSIDE the open dark boot cavity!
    const stowT = smoothstep(0.5, 0.8, p);
    const clearArcY = Math.sin(stowT * Math.PI) * 0.24;
    const clearTilt = Math.sin(stowT * Math.PI) * -0.34;
    this.roofClamshellPivot.rotation.x = clearTilt + stowT * -0.06;
    this.roofClamshellPivot.position.set(
      0,
      THREE.MathUtils.lerp(0.86, 0.18, stowT) + clearArcY,
      THREE.MathUtils.lerp(-1.04, -1.84, stowT)
    );
    // Keep physically tucked neatly inside boot floor while boot lid swings shut cleanly over it!
    const tuckY = THREE.MathUtils.lerp(1.0, 0.72, smoothstep(0.65, 0.82, p));
    this.roofClamshellPivot.scale.set(0.96 + (1 - stowT) * 0.04, tuckY, 1.0);
    this.roofClamshellPivot.visible = p < 0.94;

    this.syncSnowCapVisibility(p);
  }
}
