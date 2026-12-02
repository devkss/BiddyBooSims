import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { CHARACTER_ASSET_MANIFEST } from '../config/assetManifest';
import type { AgentActivityState } from '../sim/CharacterAgent';

export type RigClipName = 'idle' | 'walk' | 'climb' | 'sit' | 'nap' | 'eat' | 'talk';
export type HouseholdCharacterId = 'kandy' | 'rani' | 'raja' | 'billie' | 'milo';

const gltfLoader = new GLTFLoader();

function stdMat(color: number, roughness = 0.72, metalness = 0.04): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

let cachedSparkleTex: THREE.CanvasTexture | null = null;

/**
 * Generates a delicate 4-point star glint sprite texture used for Queen Rani's
 * tiara sparkle and Raja & Billie's subtle angel halo shimmer.
 */
function getSparkleTexture(): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  if (cachedSparkleTex) return cachedSparkleTex;

  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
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
  cachedSparkleTex = tex;
  return tex;
}

function quatTrack(
  nodeName: string,
  times: number[],
  eulers: Array<[number, number, number]>
): THREE.QuaternionKeyframeTrack {
  const values: number[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler(0, 0, 0, 'XYZ');
  for (const [rx, ry, rz] of eulers) {
    e.set(rx, ry, rz);
    q.setFromEuler(e);
    values.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${nodeName}.quaternion`, times, values);
}

function posTrack(
  nodeName: string,
  times: number[],
  positions: Array<[number, number, number]>
): THREE.VectorKeyframeTrack {
  const values: number[] = [];
  for (const [x, y, z] of positions) {
    values.push(x, y, z);
  }
  return new THREE.VectorKeyframeTrack(`${nodeName}.position`, times, values);
}

export class CharacterRig {
  readonly root = new THREE.Group();
  readonly headSocket = new THREE.Object3D();

  private rigContainer = new THREE.Group();
  private mixer: THREE.AnimationMixer;
  private actions = new Map<RigClipName, THREE.AnimationAction>();
  private currentClip: RigClipName = 'idle';
  private characterId: HouseholdCharacterId;

  // Movement-driven celestial glow & spin for Raja & Billie's angel halos
  private haloGroup: THREE.Group | null = null;
  private haloMat: THREE.MeshStandardMaterial | null = null;
  private haloAuraMesh: THREE.Mesh | null = null;
  private haloAuraMat: THREE.MeshBasicMaterial | null = null;
  private haloGlintSprite: THREE.Sprite | null = null;
  private haloBaseY = 0;
  private haloGlowAmount = 0;
  private haloSpinRate = 0;
  private haloSpinAngle = 0;

  // Movement-driven royal sparkle for Queen Rani's tiara
  private tiaraGoldMat: THREE.MeshStandardMaterial | null = null;
  private tiaraGemMat: THREE.MeshStandardMaterial | null = null;
  private tiaraSparkles: Array<{ sprite: THREE.Sprite; anchor: THREE.Vector3 }> = [];
  private tiaraActivity = 0;
  private tiaraPhase = 0;

  private elapsed = 0;

  constructor(characterId: HouseholdCharacterId) {
    this.characterId = characterId;
    this.root.name = `Character_${characterId}`;
    this.root.add(this.rigContainer);
    this.root.add(this.headSocket);

    const built = this.buildCharacterById(characterId);
    this.rigContainer.add(built.mesh);
    this.headSocket.position.set(
      0,
      characterId === 'kandy' ? 1.88 : characterId === 'milo' ? 0.62 : 0.76,
      0
    );

    this.mixer = new THREE.AnimationMixer(built.mesh);
    for (const [name, clip] of Object.entries(built.clips) as Array<
      [RigClipName, THREE.AnimationClip]
    >) {
      this.actions.set(name, this.mixer.clipAction(clip));
    }

    const idleAction = this.actions.get('idle');
    if (idleAction) {
      idleAction.play();
    }

    // Attempt hot-swap if an external Mixamo/Blender/Meshy .glb is configured in assetManifest.ts
    this.tryLoadExternalGlb();
  }

  private buildCharacterById(id: HouseholdCharacterId): {
    mesh: THREE.Group;
    clips: Record<RigClipName, THREE.AnimationClip>;
  } {
    switch (id) {
      case 'kandy':
        return this.buildKandyProcedural();
      case 'rani':
        return this.buildRaniProcedural();
      case 'raja':
        return this.buildRajaProcedural();
      case 'billie':
        return this.buildBillieProcedural();
      case 'milo':
        return this.buildMiloProcedural();
    }
  }

  private tryLoadExternalGlb(): void {
    const entry = CHARACTER_ASSET_MANIFEST[this.characterId];
    if (!entry?.glbUrl) return;

    gltfLoader.load(
      entry.glbUrl,
      (gltf) => {
        const cloned = SkeletonUtils.clone(gltf.scene);
        const s = entry.scale ?? 1;
        cloned.scale.setScalar(s);
        cloned.position.y = entry.yOffset ?? 0;
        cloned.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });

        this.rigContainer.clear();
        this.rigContainer.add(cloned);

        this.mixer = new THREE.AnimationMixer(cloned);
        this.actions.clear();

        const clipNames: RigClipName[] = ['idle', 'walk', 'climb', 'sit', 'nap', 'eat', 'talk'];
        for (const key of clipNames) {
          const mappedName = entry.clipMap?.[key as keyof typeof entry.clipMap] ?? key;
          const found =
            gltf.animations.find((c) => c.name.toLowerCase().includes(mappedName.toLowerCase())) ??
            gltf.animations[0];
          if (found) {
            this.actions.set(key, this.mixer.clipAction(found));
          }
        }
        const start = this.actions.get(this.currentClip) ?? this.actions.get('idle');
        start?.play();
      },
      undefined,
      () => {
        // Keep stylized built-in articulated rig seamlessly
      }
    );
  }

  private buildKandyProcedural(): {
    mesh: THREE.Group;
    clips: Record<RigClipName, THREE.AnimationClip>;
  } {
    // Exact PROJECT_BIBLE.md palette for Kandy:
    const skinMat = stdMat(0xe09b6c, 0.7);
    const hairDarkMat = stdMat(0x353232, 0.85);
    const hairSilverMat = stdMat(0x9aa0a6, 0.8);
    const glassesMat = stdMat(0x1d1816, 0.28, 0.25);
    const hoodieMat = stdMat(0xd5ba94, 0.88);
    const hoodiePocketMat = stdMat(0xc7aa82, 0.9);
    const jeansMat = stdMat(0x4f7da6, 0.82);
    const shoeMat = stdMat(0x363b47, 0.65);
    const soleMat = stdMat(0xf1f5f9, 0.7);

    const fig = new THREE.Group();
    fig.name = 'kandy_root';

    const hips = new THREE.Group();
    hips.name = 'k_hips';
    hips.position.set(0, 0.88, 0);
    fig.add(hips);

    // Pelvis / Jeans waistband
    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.24), jeansMat);
    pelvis.castShadow = true;
    hips.add(pelvis);

    // Torso (warm beige pullover hoodie!)
    const torso = new THREE.Group();
    torso.name = 'k_torso';
    torso.position.set(0, 0.08, 0);
    hips.add(torso);

    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.52, 0.27), hoodieMat);
    chest.position.set(0, 0.27, 0);
    chest.castShadow = true;
    torso.add(chest);

    // Hoodie front kangaroo pocket & folded hood collar behind neck
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.04), hoodiePocketMat);
    pocket.position.set(0, 0.14, 0.14);
    torso.add(pocket);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.14), hoodiePocketMat);
    hood.position.set(0, 0.5, -0.14);
    hood.rotation.x = 0.25;
    torso.add(hood);

    // Drawstrings
    const stringMat = stdMat(0xf5efe6, 0.8);
    const strL = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 6), stringMat);
    strL.position.set(-0.05, 0.41, 0.145);
    const strR = strL.clone();
    strR.position.x = 0.05;
    torso.add(strL, strR);

    // Head
    const head = new THREE.Group();
    head.name = 'k_head';
    head.position.set(0, 0.56, 0);
    torso.add(head);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.1, 10), skinMat);
    neck.position.set(0, 0.03, 0);
    head.add(neck);

    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.29, 0.26), skinMat);
    skull.position.set(0, 0.2, 0);
    skull.castShadow = true;
    head.add(skull);

    // Close-cropped salt-and-pepper hair
    const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.285, 0.085, 0.275), hairDarkMat);
    hairTop.position.set(0, 0.335, -0.005);
    head.add(hairTop);

    const silverStreak1 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.12), hairSilverMat);
    silverStreak1.position.set(-0.1, 0.335, 0.04);
    const silverStreak2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.1), hairSilverMat);
    silverStreak2.position.set(0.105, 0.335, -0.02);
    head.add(silverStreak1, silverStreak2);

    // Neatly trimmed dark beard with silver-grey flecks
    const beard = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.1, 0.13), hairDarkMat);
    beard.position.set(0, 0.1, 0.082);
    head.add(beard);
    const beardSilver = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.055, 0.04), hairSilverMat);
    beardSilver.position.set(0, 0.085, 0.135);
    head.add(beardSilver);

    // Bold black rectangular glasses + eyes
    const eyeMat = stdMat(0x1f2937, 0.2);
    const lensMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.35,
      roughness: 0.1,
    });
    for (const side of [-1, 1]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.068, 0.03), glassesMat);
      frame.position.set(side * 0.065, 0.225, 0.138);
      head.add(frame);

      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.044, 0.034), lensMat);
      lens.position.set(side * 0.065, 0.225, 0.139);
      head.add(lens);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), eyeMat);
      eye.position.set(side * 0.062, 0.225, 0.131);
      head.add(eye);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.018, 0.028), glassesMat);
    bridge.position.set(0, 0.23, 0.14);
    head.add(bridge);

    // Articulated Arms (Upper + Forearm + Hand)
    const buildArm = (side: -1 | 1, namePrefix: string) => {
      const upper = new THREE.Group();
      upper.name = `${namePrefix}_upper`;
      upper.position.set(side * 0.28, 0.46, 0);
      torso.add(upper);

      const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.27, 0.13), hoodieMat);
      sleeve.position.set(0, -0.12, 0);
      sleeve.castShadow = true;
      upper.add(sleeve);

      const fore = new THREE.Group();
      fore.name = `${namePrefix}_fore`;
      fore.position.set(0, -0.25, 0);
      upper.add(fore);

      const lowerSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.22, 0.115), hoodieMat);
      lowerSleeve.position.set(0, -0.1, 0);
      lowerSleeve.castShadow = true;
      fore.add(lowerSleeve);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), skinMat);
      hand.position.set(0, -0.23, 0);
      fore.add(hand);
    };
    buildArm(-1, 'k_armL');
    buildArm(1, 'k_armR');

    // Articulated Legs (Thigh + Shin + Casual Trainer)
    const buildLeg = (side: -1 | 1, namePrefix: string) => {
      const thigh = new THREE.Group();
      thigh.name = `${namePrefix}_thigh`;
      thigh.position.set(side * 0.11, -0.06, 0);
      hips.add(thigh);

      const thighMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.4, 0.17), jeansMat);
      thighMesh.position.set(0, -0.2, 0);
      thighMesh.castShadow = true;
      thigh.add(thighMesh);

      const shin = new THREE.Group();
      shin.name = `${namePrefix}_shin`;
      shin.position.set(0, -0.4, 0);
      thigh.add(shin);

      const shinMesh = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.36, 0.155), jeansMat);
      shinMesh.position.set(0, -0.17, 0);
      shinMesh.castShadow = true;
      shin.add(shinMesh);

      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.09, 0.26), shoeMat);
      shoe.position.set(0, -0.37, 0.045);
      shoe.castShadow = true;
      shin.add(shoe);

      const sole = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.028, 0.27), soleMat);
      sole.position.set(0, -0.415, 0.045);
      shin.add(sole);
    };
    buildLeg(-1, 'k_legL');
    buildLeg(1, 'k_legR');

    // Build smooth keyframed AnimationClips for THREE.AnimationMixer
    const idleClip = new THREE.AnimationClip('idle', 2.4, [
      posTrack('k_hips', [0, 1.2, 2.4], [[0, 0.88, 0], [0, 0.90, 0], [0, 0.88, 0]]),
      quatTrack('k_torso', [0, 1.2, 2.4], [[0, 0, 0], [0.02, 0.03, 0], [0, 0, 0]]),
      quatTrack('k_head', [0, 0.8, 1.6, 2.4], [[0, 0, 0], [0.02, 0.09, 0], [0.01, -0.07, 0], [0, 0, 0]]),
      quatTrack('k_armL_upper', [0, 1.2, 2.4], [[0.04, 0, 0.08], [0.08, 0, 0.11], [0.04, 0, 0.08]]),
      quatTrack('k_armR_upper', [0, 1.2, 2.4], [[0.04, 0, -0.08], [0.08, 0, -0.11], [0.04, 0, -0.08]]),
      quatTrack('k_armL_fore', [0, 2.4], [[-0.14, 0, 0], [-0.14, 0, 0]]),
      quatTrack('k_armR_fore', [0, 2.4], [[-0.14, 0, 0], [-0.14, 0, 0]]),
      quatTrack('k_legL_thigh', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
      quatTrack('k_legR_thigh', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
      quatTrack('k_legL_shin', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
      quatTrack('k_legR_shin', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    ]);

    const tWalk = [0, 0.2, 0.4, 0.6, 0.8];
    const walkClip = new THREE.AnimationClip('walk', 0.8, [
      posTrack('k_hips', tWalk, [
        [0, 0.88, 0],
        [0, 0.925, 0],
        [0, 0.88, 0],
        [0, 0.925, 0],
        [0, 0.88, 0],
      ]),
      quatTrack('k_hips', tWalk, [
        [0, 0.06, 0.025],
        [0, 0, 0],
        [0, -0.06, -0.025],
        [0, 0, 0],
        [0, 0.06, 0.025],
      ]),
      quatTrack('k_torso', tWalk, [
        [0.05, -0.06, 0],
        [0.04, 0, 0],
        [0.05, 0.06, 0],
        [0.04, 0, 0],
        [0.05, -0.06, 0],
      ]),
      quatTrack('k_legL_thigh', tWalk, [
        [-0.55, 0, 0],
        [0.02, 0, 0],
        [0.52, 0, 0],
        [-0.08, 0, 0],
        [-0.55, 0, 0],
      ]),
      quatTrack('k_legL_shin', tWalk, [
        [0.14, 0, 0],
        [0.08, 0, 0],
        [0.32, 0, 0],
        [0.58, 0, 0],
        [0.14, 0, 0],
      ]),
      quatTrack('k_legR_thigh', tWalk, [
        [0.52, 0, 0],
        [-0.08, 0, 0],
        [-0.55, 0, 0],
        [0.02, 0, 0],
        [0.52, 0, 0],
      ]),
      quatTrack('k_legR_shin', tWalk, [
        [0.32, 0, 0],
        [0.58, 0, 0],
        [0.14, 0, 0],
        [0.08, 0, 0],
        [0.32, 0, 0],
      ]),
      quatTrack('k_armL_upper', tWalk, [
        [0.44, 0, 0.08],
        [0.02, 0, 0.06],
        [-0.44, 0, 0.08],
        [0.02, 0, 0.06],
        [0.44, 0, 0.08],
      ]),
      quatTrack('k_armR_upper', tWalk, [
        [-0.44, 0, -0.08],
        [0.02, 0, -0.06],
        [0.44, 0, -0.08],
        [0.02, 0, -0.06],
        [-0.44, 0, -0.08],
      ]),
      quatTrack('k_armL_fore', tWalk, [
        [-0.18, 0, 0],
        [-0.36, 0, 0],
        [-0.52, 0, 0],
        [-0.32, 0, 0],
        [-0.18, 0, 0],
      ]),
      quatTrack('k_armR_fore', tWalk, [
        [-0.52, 0, 0],
        [-0.32, 0, 0],
        [-0.18, 0, 0],
        [-0.36, 0, 0],
        [-0.52, 0, 0],
      ]),
    ]);

    const tClimb = [0, 0.18, 0.36, 0.54, 0.72];
    const climbClip = new THREE.AnimationClip('climb', 0.72, [
      posTrack('k_hips', tClimb, [
        [0, 0.86, 0],
        [0, 0.94, 0],
        [0, 0.86, 0],
        [0, 0.94, 0],
        [0, 0.86, 0],
      ]),
      quatTrack('k_torso', tClimb, [
        [0.16, 0, 0],
        [0.18, 0, 0],
        [0.16, 0, 0],
        [0.18, 0, 0],
        [0.16, 0, 0],
      ]),
      quatTrack('k_legL_thigh', tClimb, [
        [-0.95, 0, 0],
        [-0.15, 0, 0],
        [0.35, 0, 0],
        [-0.4, 0, 0],
        [-0.95, 0, 0],
      ]),
      quatTrack('k_legL_shin', tClimb, [
        [0.95, 0, 0],
        [0.2, 0, 0],
        [0.25, 0, 0],
        [0.85, 0, 0],
        [0.95, 0, 0],
      ]),
      quatTrack('k_legR_thigh', tClimb, [
        [0.35, 0, 0],
        [-0.4, 0, 0],
        [-0.95, 0, 0],
        [-0.15, 0, 0],
        [0.35, 0, 0],
      ]),
      quatTrack('k_legR_shin', tClimb, [
        [0.25, 0, 0],
        [0.85, 0, 0],
        [0.95, 0, 0],
        [0.2, 0, 0],
        [0.25, 0, 0],
      ]),
      quatTrack('k_armL_upper', tClimb, [
        [0.5, 0, 0.1],
        [0, 0, 0.1],
        [-0.55, 0, 0.1],
        [0, 0, 0.1],
        [0.5, 0, 0.1],
      ]),
      quatTrack('k_armR_upper', tClimb, [
        [-0.55, 0, -0.1],
        [0, 0, -0.1],
        [0.5, 0, -0.1],
        [0, 0, -0.1],
        [-0.55, 0, -0.1],
      ]),
    ]);

    const sitClip = new THREE.AnimationClip('sit', 2.4, [
      posTrack('k_hips', [0, 1.2, 2.4], [[0, 0.16, 0], [0, 0.175, 0], [0, 0.16, 0]]),
      quatTrack('k_hips', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
      quatTrack('k_torso', [0, 1.2, 2.4], [[-0.08, 0, 0], [-0.05, 0.03, 0], [-0.08, 0, 0]]),
      quatTrack('k_legL_thigh', [0, 2.4], [[-1.45, 0, 0.06], [-1.45, 0, 0.06]]),
      quatTrack('k_legR_thigh', [0, 2.4], [[-1.45, 0, -0.06], [-1.45, 0, -0.06]]),
      quatTrack('k_legL_shin', [0, 2.4], [[1.45, 0, 0], [1.45, 0, 0]]),
      quatTrack('k_legR_shin', [0, 2.4], [[1.45, 0, 0], [1.45, 0, 0]]),
      quatTrack('k_armL_upper', [0, 2.4], [[-0.35, 0, 0.12], [-0.35, 0, 0.12]]),
      quatTrack('k_armR_upper', [0, 2.4], [[-0.35, 0, -0.12], [-0.35, 0, -0.12]]),
      quatTrack('k_armL_fore', [0, 2.4], [[-0.55, 0, 0], [-0.55, 0, 0]]),
      quatTrack('k_armR_fore', [0, 2.4], [[-0.55, 0, 0], [-0.55, 0, 0]]),
    ]);

    const napClip = new THREE.AnimationClip('nap', 2.6, [
      posTrack('k_hips', [0, 1.3, 2.6], [[0, 0.20, -0.22], [0, 0.215, -0.22], [0, 0.20, -0.22]]),
      quatTrack('k_hips', [0, 2.6], [[-1.50, 0, 0], [-1.50, 0, 0]]),
      quatTrack('k_torso', [0, 1.3, 2.6], [[0, 0, 0], [0.025, 0, 0], [0, 0, 0]]),
      quatTrack('k_head', [0, 1.3, 2.6], [[0.14, 0, 0], [0.16, 0.04, 0], [0.14, 0, 0]]),
      quatTrack('k_legL_thigh', [0, 2.6], [[0.05, 0, 0.04], [0.05, 0, 0.04]]),
      quatTrack('k_legR_thigh', [0, 2.6], [[0.05, 0, -0.04], [0.05, 0, -0.04]]),
      quatTrack('k_legL_shin', [0, 2.6], [[0, 0, 0], [0, 0, 0]]),
      quatTrack('k_legR_shin', [0, 2.6], [[0, 0, 0], [0, 0, 0]]),
      quatTrack('k_armL_upper', [0, 2.6], [[0.12, 0, 0.18], [0.12, 0, 0.18]]),
      quatTrack('k_armR_upper', [0, 2.6], [[0.12, 0, -0.18], [0.12, 0, -0.18]]),
      quatTrack('k_armL_fore', [0, 2.6], [[-0.12, 0, 0], [-0.12, 0, 0]]),
      quatTrack('k_armR_fore', [0, 2.6], [[-0.12, 0, 0], [-0.12, 0, 0]]),
    ]);

    const talkClip = new THREE.AnimationClip('talk', 1.4, [
      posTrack('k_hips', [0, 0.7, 1.4], [[0, 0.88, 0], [0, 0.90, 0], [0, 0.88, 0]]),
      quatTrack('k_head', [0, 0.35, 0.7, 1.05, 1.4], [
        [0, 0, 0],
        [0.08, 0.14, 0.04],
        [-0.04, -0.1, -0.03],
        [0.06, 0.08, 0],
        [0, 0, 0],
      ]),
      quatTrack('k_armR_upper', [0, 0.4, 0.9, 1.4], [
        [-0.2, 0, -0.1],
        [-0.75, 0.15, -0.22],
        [-0.45, -0.08, -0.14],
        [-0.2, 0, -0.1],
      ]),
      quatTrack('k_armR_fore', [0, 0.4, 0.9, 1.4], [
        [-0.35, 0, 0],
        [-0.95, 0, 0],
        [-0.55, 0, 0],
        [-0.35, 0, 0],
      ]),
      quatTrack('k_armL_upper', [0, 0.7, 1.4], [
        [-0.15, 0, 0.1],
        [-0.45, -0.1, 0.18],
        [-0.15, 0, 0.1],
      ]),
    ]);

    return {
      mesh: fig,
      clips: {
        idle: idleClip,
        walk: walkClip,
        climb: climbClip,
        sit: sitClip,
        nap: napClip,
        eat: idleClip,
        talk: talkClip,
      },
    };
  }

  private buildRaniProcedural(): {
    mesh: THREE.Group;
    clips: Record<RigClipName, THREE.AnimationClip>;
  } {
    // Exact PROJECT_BIBLE.md palette for Queen Rani:
    // Roasted chestnut base (#8c4c24), warm charcoal-espresso dark patches (#423631),
    // warm caramel-apricot right cheek (#cfa06c), signature creamy-blonde front-left paw (#edd0a4),
    // piercing pale sage-green eyes (#a4ca94), golden royal tiara!
    const chestnutMat = stdMat(0x8c4c24, 0.85);
    const espressoMat = stdMat(0x423631, 0.86);
    const caramelMat = stdMat(0xcfa06c, 0.85);
    const creamPawMat = stdMat(0xedd0a4, 0.85);
    const sageEyeMat = stdMat(0xa4ca94, 0.2);
    const pupilMat = stdMat(0x141414, 0.1);
    const noseMat = stdMat(0xd98a7c, 0.55);
    const goldTiaraMat = new THREE.MeshStandardMaterial({
      color: 0xfad24d,
      metalness: 0.62,
      roughness: 0.2,
      emissive: 0xb87400,
      emissiveIntensity: 0.28,
    });
    const gemMat = new THREE.MeshStandardMaterial({
      color: 0xf43f8e,
      metalness: 0.28,
      roughness: 0.14,
      emissive: 0xec4899,
      emissiveIntensity: 0.35,
    });
    const sideGemMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.2,
      roughness: 0.1,
      emissive: 0xfef08a,
      emissiveIntensity: 0.28,
    });
    this.tiaraGoldMat = goldTiaraMat;
    this.tiaraGemMat = gemMat;

    const cat = new THREE.Group();
    cat.name = 'rani_root';

    const body = new THREE.Group();
    body.name = 'r_body';
    body.position.set(0, 0.25, 0);
    cat.add(body);

    // Fluffy rounded tortie torso + charcoal-espresso & caramel tortie patches
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.44), chestnutMat);
    torso.castShadow = true;
    body.add(torso);

    const chestFluff = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 10), caramelMat);
    chestFluff.position.set(0, -0.01, 0.18);
    body.add(chestFluff);

    // Tortie espresso patches on back & flank
    const patch1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.18), espressoMat);
    patch1.position.set(-0.05, 0.075, -0.04);
    const patch2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.11, 0.14), espressoMat);
    patch2.position.set(0.065, 0.03, 0.09);
    const patch3 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.12), caramelMat);
    patch3.position.set(-0.06, 0.02, -0.14);
    body.add(patch1, patch2, patch3);

    // Head group
    const head = new THREE.Group();
    head.name = 'r_head';
    head.position.set(0, 0.1, 0.24);
    body.add(head);

    const cranium = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.19, 0.2), chestnutMat);
    cranium.position.set(0, 0.07, 0.05);
    cranium.castShadow = true;
    head.add(cranium);

    // Signature warm caramel-apricot RIGHT cheek (-X in local +Z forward space!)
    const rightCheek = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 10), caramelMat);
    rightCheek.position.set(-0.075, 0.04, 0.11);
    head.add(rightCheek);

    // Espresso patch over left ear brow
    const leftBrow = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.11), espressoMat);
    leftBrow.position.set(0.06, 0.12, 0.07);
    head.add(leftBrow);

    // Snout & pink nose
    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.05), caramelMat);
    muzzle.position.set(0, 0.03, 0.155);
    head.add(muzzle);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), noseMat);
    nose.position.set(0, 0.045, 0.182);
    head.add(nose);

    // Piercing pale sage-green eyes
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), sageEyeMat);
      eye.position.set(side * 0.052, 0.088, 0.145);
      head.add(eye);
      const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.032, 0.012), pupilMat);
      pupil.position.set(side * 0.052, 0.088, 0.168);
      head.add(pupil);
    }

    // Fluffy pointed ears
    const earGeo = new THREE.ConeGeometry(0.048, 0.1, 4);
    const earL = new THREE.Mesh(earGeo, espressoMat);
    earL.position.set(0.072, 0.2, 0.04);
    earL.rotation.z = -0.18;
    const earR = new THREE.Mesh(earGeo, chestnutMat);
    earR.position.set(-0.072, 0.2, 0.04);
    earR.rotation.z = 0.18;
    head.add(earL, earR);

    // Bigger, Regal Golden Royal Tiara with 5 sculpted spires, jewels & subtle periodic sparkle!
    const tiara = new THREE.Group();
    tiara.position.set(0, 0.178, 0.068);
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.082, 0.014, 10, 20, Math.PI * 1.45),
      goldTiaraMat
    );
    band.rotation.x = Math.PI / 2;
    band.rotation.z = -Math.PI * 0.225;
    tiara.add(band);

    // 5-spire royal tiara silhouette (tall center peak + 2 medium inner + 2 outer spires)
    const spires: Array<[number, number, number, number, number]> = [
      [0, 0.105, 0.072, 0.02, 0.012],
      [-0.046, 0.076, 0.058, 0.016, 0.009],
      [0.046, 0.076, 0.058, 0.016, 0.009],
      [-0.074, 0.052, 0.03, 0.013, 0],
      [0.074, 0.052, 0.03, 0.013, 0],
    ];
    for (const [tx, th, tz, radius, pearlR] of spires) {
      const spire = new THREE.Mesh(new THREE.ConeGeometry(radius, th, 4), goldTiaraMat);
      spire.position.set(tx, th / 2, tz);
      tiara.add(spire);
      if (pearlR > 0) {
        const pearl = new THREE.Mesh(new THREE.SphereGeometry(pearlR, 8, 8), goldTiaraMat);
        pearl.position.set(tx, th + pearlR * 0.45, tz);
        tiara.add(pearl);
      }
    }

    // Center rose-ruby gem + twin diamond-white side gems
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.024), gemMat);
    gem.position.set(0, 0.046, 0.084);
    tiara.add(gem);
    for (const side of [-1, 1]) {
      const sideGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.014), sideGemMat);
      sideGem.position.set(side * 0.046, 0.034, 0.068);
      tiara.add(sideGem);
    }

    // Subtle 4-point star glint sprites placed at key crown jewel spots (hidden between sparkles)
    const sparkleTex = getSparkleTexture();
    const sparkleAnchors = [
      new THREE.Vector3(0, 0.112, 0.084),
      new THREE.Vector3(-0.048, 0.082, 0.066),
      new THREE.Vector3(0.048, 0.082, 0.066),
    ];
    for (const anchor of sparkleAnchors) {
      const sMat = new THREE.SpriteMaterial({
        map: sparkleTex,
        color: 0xfff8dc,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(sMat);
      sprite.position.copy(anchor);
      sprite.scale.set(0.001, 0.001, 1);
      sprite.visible = false;
      tiara.add(sprite);
      this.tiaraSparkles.push({ sprite, anchor });
    }
    head.add(tiara);

    // 4 Articulated Cat Legs (with SIGNATURE creamy-blonde FRONT-LEFT paw tip!)
    const buildCatLeg = (
      name: string,
      x: number,
      z: number,
      legMat: THREE.Material,
      pawMat: THREE.Material
    ) => {
      const leg = new THREE.Group();
      leg.name = name;
      leg.position.set(x, -0.05, z);
      body.add(leg);

      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.03, 0.18, 8), legMat);
      limb.position.set(0, -0.09, 0);
      limb.castShadow = true;
      leg.add(limb);

      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), pawMat);
      paw.scale.set(1, 0.65, 1.25);
      paw.position.set(0, -0.18, 0.012);
      leg.add(paw);
    };

    // Local +Z is forward -> +X is character's LEFT side!
    buildCatLeg('r_legFL', 0.075, 0.15, chestnutMat, creamPawMat); // Creamy-blonde front-left paw!
    buildCatLeg('r_legFR', -0.075, 0.15, espressoMat, chestnutMat);
    buildCatLeg('r_legBL', 0.075, -0.15, espressoMat, espressoMat);
    buildCatLeg('r_legBR', -0.075, -0.15, chestnutMat, caramelMat);

    // Multi-segment fluffy swishing tail
    const tail1 = new THREE.Group();
    tail1.name = 'r_tail1';
    tail1.position.set(0, 0.04, -0.22);
    body.add(tail1);

    const tMesh1 = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.18, 8), chestnutMat);
    tMesh1.position.set(0, 0.09, -0.03);
    tMesh1.rotation.x = -0.35;
    tMesh1.castShadow = true;
    tail1.add(tMesh1);

    const tail2 = new THREE.Group();
    tail2.name = 'r_tail2';
    tail2.position.set(0, 0.17, -0.06);
    tail1.add(tail2);

    const tMesh2 = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.036, 0.18, 8), espressoMat);
    tMesh2.position.set(0, 0.09, -0.02);
    tMesh2.rotation.x = -0.22;
    tail2.add(tMesh2);

    // Quadruped keyframe AnimationClips for Queen Rani
    const idleClip = new THREE.AnimationClip('idle', 2.4, [
      posTrack('r_body', [0, 1.2, 2.4], [[0, 0.25, 0], [0, 0.262, 0], [0, 0.25, 0]]),
      quatTrack('r_body', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
      quatTrack('r_head', [0, 0.9, 1.8, 2.4], [
        [0, 0, 0],
        [-0.04, 0.15, 0.04],
        [0.02, -0.12, -0.03],
        [0, 0, 0],
      ]),
      quatTrack('r_tail1', [0, 0.8, 1.6, 2.4], [
        [0, 0, 0.12],
        [0, 0, -0.22],
        [0, 0, 0.18],
        [0, 0, 0.12],
      ]),
      quatTrack('r_tail2', [0, 0.8, 1.6, 2.4], [
        [0, 0, 0.2],
        [0, 0, -0.25],
        [0, 0, 0.24],
        [0, 0, 0.2],
      ]),
      quatTrack('r_legFL', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
      quatTrack('r_legFR', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
      quatTrack('r_legBL', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
      quatTrack('r_legBR', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    ]);

    const tWalk = [0, 0.14, 0.28, 0.42, 0.56];
    const walkClip = new THREE.AnimationClip('walk', 0.56, [
      posTrack('r_body', tWalk, [
        [0, 0.25, 0],
        [0, 0.275, 0],
        [0, 0.25, 0],
        [0, 0.275, 0],
        [0, 0.25, 0],
      ]),
      quatTrack('r_body', tWalk, [
        [0, 0.03, 0.03],
        [0, 0, 0],
        [0, -0.03, -0.03],
        [0, 0, 0],
        [0, 0.03, 0.03],
      ]),
      quatTrack('r_legFL', tWalk, [[-0.55, 0, 0], [0, 0, 0], [0.55, 0, 0], [0, 0, 0], [-0.55, 0, 0]]),
      quatTrack('r_legBR', tWalk, [[-0.55, 0, 0], [0, 0, 0], [0.55, 0, 0], [0, 0, 0], [-0.55, 0, 0]]),
      quatTrack('r_legFR', tWalk, [[0.55, 0, 0], [0, 0, 0], [-0.55, 0, 0], [0, 0, 0], [0.55, 0, 0]]),
      quatTrack('r_legBL', tWalk, [[0.55, 0, 0], [0, 0, 0], [-0.55, 0, 0], [0, 0, 0], [0.55, 0, 0]]),
      quatTrack('r_tail1', tWalk, [
        [0.12, 0, 0.18],
        [0.12, 0, 0],
        [0.12, 0, -0.18],
        [0.12, 0, 0],
        [0.12, 0, 0.18],
      ]),
    ]);

    const climbClip = new THREE.AnimationClip('climb', 0.48, [
      posTrack('r_body', [0, 0.24, 0.48], [[0, 0.24, 0], [0, 0.31, 0], [0, 0.24, 0]]),
      quatTrack('r_body', [0, 0.24, 0.48], [[-0.28, 0, 0], [-0.36, 0, 0], [-0.28, 0, 0]]),
      quatTrack('r_legFL', [0, 0.24, 0.48], [[-0.75, 0, 0], [0.45, 0, 0], [-0.75, 0, 0]]),
      quatTrack('r_legFR', [0, 0.24, 0.48], [[-0.65, 0, 0], [0.5, 0, 0], [-0.65, 0, 0]]),
      quatTrack('r_legBL', [0, 0.24, 0.48], [[0.55, 0, 0], [-0.6, 0, 0], [0.55, 0, 0]]),
      quatTrack('r_legBR', [0, 0.24, 0.48], [[0.55, 0, 0], [-0.6, 0, 0], [0.55, 0, 0]]),
      quatTrack('r_tail1', [0, 0.24, 0.48], [[0.2, 0, 0.15], [0.2, 0, -0.15], [0.2, 0, 0.15]]),
    ]);

    const sitClip = new THREE.AnimationClip('sit', 2.2, [
      posTrack('r_body', [0, 1.1, 2.2], [[0, 0.19, 0], [0, 0.2, 0], [0, 0.19, 0]]),
      quatTrack('r_body', [0, 2.2], [[-0.42, 0, 0], [-0.42, 0, 0]]),
      quatTrack('r_head', [0, 1.1, 2.2], [[0.35, 0, 0], [0.35, 0.12, 0], [0.35, 0, 0]]),
      quatTrack('r_legBL', [0, 2.2], [[-1.1, 0, 0], [-1.1, 0, 0]]),
      quatTrack('r_legBR', [0, 2.2], [[-1.1, 0, 0], [-1.1, 0, 0]]),
      quatTrack('r_legFL', [0, 2.2], [[0.35, 0, 0], [0.35, 0, 0]]),
      quatTrack('r_legFR', [0, 2.2], [[0.35, 0, 0], [0.35, 0, 0]]),
      quatTrack('r_tail1', [0, 1.1, 2.2], [[-0.9, 0, 0.35], [-0.9, 0, 0.55], [-0.9, 0, 0.35]]),
    ]);

    const napClip = new THREE.AnimationClip('nap', 2.6, [
      posTrack('r_body', [0, 1.3, 2.6], [[0, 0.12, 0], [0, 0.132, 0], [0, 0.12, 0]]),
      quatTrack('r_body', [0, 2.6], [[0, 0, 0.18], [0, 0, 0.18]]),
      quatTrack('r_head', [0, 2.6], [[0.22, 0.45, -0.12], [0.22, 0.45, -0.12]]),
      quatTrack('r_legFL', [0, 2.6], [[1.25, 0, 0], [1.25, 0, 0]]),
      quatTrack('r_legFR', [0, 2.6], [[1.25, 0, 0], [1.25, 0, 0]]),
      quatTrack('r_legBL', [0, 2.6], [[-1.25, 0, 0], [-1.25, 0, 0]]),
      quatTrack('r_legBR', [0, 2.6], [[-1.25, 0, 0], [-1.25, 0, 0]]),
      quatTrack('r_tail1', [0, 2.6], [[-1.1, 0.6, 0.4], [-1.1, 0.6, 0.4]]),
    ]);

    const eatClip = new THREE.AnimationClip('eat', 1.0, [
      posTrack('r_body', [0, 0.5, 1.0], [[0, 0.22, 0], [0, 0.21, 0], [0, 0.22, 0]]),
      quatTrack('r_head', [0, 0.5, 1.0], [[0.55, 0, 0], [0.72, 0, 0], [0.55, 0, 0]]),
      quatTrack('r_tail1', [0, 0.5, 1.0], [[0.2, 0, 0.25], [0.2, 0, -0.25], [0.2, 0, 0.25]]),
    ]);

    const talkClip = new THREE.AnimationClip('talk', 1.2, [
      posTrack('r_body', [0, 0.6, 1.2], [[0, 0.25, 0], [0, 0.265, 0], [0, 0.25, 0]]),
      quatTrack('r_head', [0, 0.4, 0.8, 1.2], [
        [0, 0, 0],
        [-0.14, 0.12, 0.08],
        [-0.06, -0.12, -0.06],
        [0, 0, 0],
      ]),
      quatTrack('r_tail1', [0, 0.3, 0.6, 0.9, 1.2], [
        [0.15, 0, 0.35],
        [0.15, 0, -0.35],
        [0.15, 0, 0.35],
        [0.15, 0, -0.35],
        [0.15, 0, 0.35],
      ]),
    ]);

    return {
      mesh: cat,
      clips: {
        idle: idleClip,
        walk: walkClip,
        climb: climbClip,
        sit: sitClip,
        nap: napClip,
        eat: eatClip,
        talk: talkClip,
      },
    };
  }

  private createAngelHalo(yPos: number): THREE.Group {
    const group = new THREE.Group();
    group.position.set(0, yPos, 0.04);

    const haloMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.72,
      metalness: 0.58,
      roughness: 0.18,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.015, 10, 28), haloMat);
    ring.rotation.x = Math.PI / 2;
    group.add(ring);

    // Subtle soft golden aura sheath that blooms gently during periodic celestial glow moments
    const auraMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.11,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const aura = new THREE.Mesh(new THREE.TorusGeometry(0.092, 0.028, 8, 28), auraMat);
    aura.rotation.x = Math.PI / 2;
    group.add(aura);

    // Delicate star glint that sweeps smoothly around the halo rim during its glow/spin moment
    const glintMat = new THREE.SpriteMaterial({
      map: getSparkleTexture(),
      color: 0xfffbeb,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glint = new THREE.Sprite(glintMat);
    glint.position.set(0.092, 0.008, 0);
    glint.scale.set(0.001, 0.001, 1);
    glint.visible = false;
    group.add(glint);

    this.haloGroup = group;
    this.haloMat = haloMat;
    this.haloAuraMesh = aura;
    this.haloAuraMat = auraMat;
    this.haloGlintSprite = glint;
    this.haloBaseY = yPos;
    return group;
  }

  private buildQuadrupedClips(
    prefix: string,
    bodyY: number,
    wagAmplitude = 0.22
  ): Record<RigClipName, THREE.AnimationClip> {
    const b = `${prefix}_body`;
    const h = `${prefix}_head`;
    const fl = `${prefix}_legFL`;
    const fr = `${prefix}_legFR`;
    const bl = `${prefix}_legBL`;
    const br = `${prefix}_legBR`;
    const t1 = `${prefix}_tail1`;
    const t2 = `${prefix}_tail2`;

    const idleClip = new THREE.AnimationClip('idle', 2.2, [
      posTrack(b, [0, 1.1, 2.2], [[0, bodyY, 0], [0, bodyY + 0.012, 0], [0, bodyY, 0]]),
      quatTrack(b, [0, 2.2], [[0, 0, 0], [0, 0, 0]]),
      quatTrack(h, [0, 0.8, 1.6, 2.2], [
        [0, 0, 0],
        [-0.04, 0.16, 0.04],
        [0.03, -0.14, -0.03],
        [0, 0, 0],
      ]),
      quatTrack(t1, [0, 0.55, 1.1, 1.65, 2.2], [
        [0, 0, wagAmplitude],
        [0, 0, -wagAmplitude],
        [0, 0, wagAmplitude],
        [0, 0, -wagAmplitude],
        [0, 0, wagAmplitude],
      ]),
      quatTrack(t2, [0, 0.55, 1.1, 1.65, 2.2], [
        [0, 0, wagAmplitude * 1.15],
        [0, 0, -wagAmplitude * 1.15],
        [0, 0, wagAmplitude * 1.15],
        [0, 0, -wagAmplitude * 1.15],
        [0, 0, wagAmplitude * 1.15],
      ]),
      quatTrack(fl, [0, 2.2], [[0, 0, 0], [0, 0, 0]]),
      quatTrack(fr, [0, 2.2], [[0, 0, 0], [0, 0, 0]]),
      quatTrack(bl, [0, 2.2], [[0, 0, 0], [0, 0, 0]]),
      quatTrack(br, [0, 2.2], [[0, 0, 0], [0, 0, 0]]),
    ]);

    const tw = [0, 0.13, 0.26, 0.39, 0.52];
    const walkClip = new THREE.AnimationClip('walk', 0.52, [
      posTrack(b, tw, [
        [0, bodyY, 0],
        [0, bodyY + 0.026, 0],
        [0, bodyY, 0],
        [0, bodyY + 0.026, 0],
        [0, bodyY, 0],
      ]),
      quatTrack(b, tw, [
        [0, 0.035, 0.035],
        [0, 0, 0],
        [0, -0.035, -0.035],
        [0, 0, 0],
        [0, 0.035, 0.035],
      ]),
      quatTrack(fl, tw, [[-0.58, 0, 0], [0, 0, 0], [0.58, 0, 0], [0, 0, 0], [-0.58, 0, 0]]),
      quatTrack(br, tw, [[-0.58, 0, 0], [0, 0, 0], [0.58, 0, 0], [0, 0, 0], [-0.58, 0, 0]]),
      quatTrack(fr, tw, [[0.58, 0, 0], [0, 0, 0], [-0.58, 0, 0], [0, 0, 0], [0.58, 0, 0]]),
      quatTrack(bl, tw, [[0.58, 0, 0], [0, 0, 0], [-0.58, 0, 0], [0, 0, 0], [0.58, 0, 0]]),
      quatTrack(t1, tw, [
        [0.14, 0, wagAmplitude],
        [0.14, 0, 0],
        [0.14, 0, -wagAmplitude],
        [0.14, 0, 0],
        [0.14, 0, wagAmplitude],
      ]),
    ]);

    const climbClip = new THREE.AnimationClip('climb', 0.46, [
      posTrack(b, [0, 0.23, 0.46], [[0, bodyY - 0.01, 0], [0, bodyY + 0.06, 0], [0, bodyY - 0.01, 0]]),
      quatTrack(b, [0, 0.23, 0.46], [[-0.28, 0, 0], [-0.36, 0, 0], [-0.28, 0, 0]]),
      quatTrack(fl, [0, 0.23, 0.46], [[-0.75, 0, 0], [0.45, 0, 0], [-0.75, 0, 0]]),
      quatTrack(fr, [0, 0.23, 0.46], [[-0.65, 0, 0], [0.5, 0, 0], [-0.65, 0, 0]]),
      quatTrack(bl, [0, 0.23, 0.46], [[0.55, 0, 0], [-0.6, 0, 0], [0.55, 0, 0]]),
      quatTrack(br, [0, 0.23, 0.46], [[0.55, 0, 0], [-0.6, 0, 0], [0.55, 0, 0]]),
    ]);

    const sitClip = new THREE.AnimationClip('sit', 2.2, [
      posTrack(b, [0, 1.1, 2.2], [[0, bodyY - 0.055, 0], [0, bodyY - 0.045, 0], [0, bodyY - 0.055, 0]]),
      quatTrack(b, [0, 2.2], [[-0.42, 0, 0], [-0.42, 0, 0]]),
      quatTrack(h, [0, 1.1, 2.2], [[0.35, 0, 0], [0.35, 0.14, 0], [0.35, 0, 0]]),
      quatTrack(bl, [0, 2.2], [[-1.1, 0, 0], [-1.1, 0, 0]]),
      quatTrack(br, [0, 2.2], [[-1.1, 0, 0], [-1.1, 0, 0]]),
      quatTrack(fl, [0, 2.2], [[0.35, 0, 0], [0.35, 0, 0]]),
      quatTrack(fr, [0, 2.2], [[0.35, 0, 0], [0.35, 0, 0]]),
      quatTrack(t1, [0, 1.1, 2.2], [[-0.85, 0, 0.3], [-0.85, 0, 0.55], [-0.85, 0, 0.3]]),
    ]);

    const napClip = new THREE.AnimationClip('nap', 2.6, [
      posTrack(b, [0, 1.3, 2.6], [[0, bodyY * 0.48, 0], [0, bodyY * 0.53, 0], [0, bodyY * 0.48, 0]]),
      quatTrack(b, [0, 2.6], [[0, 0, 0.18], [0, 0, 0.18]]),
      quatTrack(h, [0, 2.6], [[0.22, 0.45, -0.12], [0.22, 0.45, -0.12]]),
      quatTrack(fl, [0, 2.6], [[1.25, 0, 0], [1.25, 0, 0]]),
      quatTrack(fr, [0, 2.6], [[1.25, 0, 0], [1.25, 0, 0]]),
      quatTrack(bl, [0, 2.6], [[-1.25, 0, 0], [-1.25, 0, 0]]),
      quatTrack(br, [0, 2.6], [[-1.25, 0, 0], [-1.25, 0, 0]]),
      quatTrack(t1, [0, 2.6], [[-1.1, 0.6, 0.4], [-1.1, 0.6, 0.4]]),
    ]);

    const eatClip = new THREE.AnimationClip('eat', 1.0, [
      posTrack(b, [0, 0.5, 1.0], [[0, bodyY - 0.025, 0], [0, bodyY - 0.035, 0], [0, bodyY - 0.025, 0]]),
      quatTrack(h, [0, 0.5, 1.0], [[0.55, 0, 0], [0.72, 0, 0], [0.55, 0, 0]]),
      quatTrack(t1, [0, 0.5, 1.0], [[0.2, 0, wagAmplitude], [0.2, 0, -wagAmplitude], [0.2, 0, wagAmplitude]]),
    ]);

    const talkClip = new THREE.AnimationClip('talk', 1.0, [
      posTrack(b, [0, 0.5, 1.0], [[0, bodyY, 0], [0, bodyY + 0.02, 0], [0, bodyY, 0]]),
      quatTrack(h, [0, 0.35, 0.7, 1.0], [
        [0, 0, 0],
        [-0.14, 0.14, 0.08],
        [-0.05, -0.14, -0.06],
        [0, 0, 0],
      ]),
      quatTrack(t1, [0, 0.25, 0.5, 0.75, 1.0], [
        [0.18, 0, wagAmplitude * 1.4],
        [0.18, 0, -wagAmplitude * 1.4],
        [0.18, 0, wagAmplitude * 1.4],
        [0.18, 0, -wagAmplitude * 1.4],
        [0.18, 0, wagAmplitude * 1.4],
      ]),
    ]);

    return {
      idle: idleClip,
      walk: walkClip,
      climb: climbClip,
      sit: sitClip,
      nap: napClip,
      eat: eatClip,
      talk: talkClip,
    };
  }

  /**
   * Raja — Sleek athletic silver-brown spotted/mackerel tabby (#958b7e) with
   * crisp dark stripes (#292421), creamy belly (#ddd3c4), solid black tail tip,
   * chartreuse eyes (#c8df5c), pink tongue blep (#ee7c91), & floating golden angel halo!
   */
  private buildRajaProcedural(): {
    mesh: THREE.Group;
    clips: Record<RigClipName, THREE.AnimationClip>;
  } {
    const tabbyMat = stdMat(0x958b7e, 0.84);
    const stripeMat = stdMat(0x292421, 0.86);
    const bellyMat = stdMat(0xddd3c4, 0.88);
    const eyeMat = stdMat(0xc8df5c, 0.18);
    const pupilMat = stdMat(0x141414, 0.1);
    const noseMat = stdMat(0xd9786a, 0.55);
    const blepMat = stdMat(0xee7c91, 0.4);

    const cat = new THREE.Group();
    cat.name = 'raja_root';

    const body = new THREE.Group();
    body.name = 'rj_body';
    body.position.set(0, 0.25, 0);
    cat.add(body);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.19, 0.45), tabbyMat);
    torso.castShadow = true;
    body.add(torso);

    // Creamy belly
    const belly = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.36), bellyMat);
    belly.position.set(0, -0.085, 0.01);
    body.add(belly);

    // Mackerel tabby stripes & spots along back and flanks
    for (const sz of [-0.14, -0.04, 0.06, 0.14]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.212, 0.05, 0.032), stripeMat);
      stripe.position.set(0, 0.075, sz);
      body.add(stripe);
    }
    const spotL = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.05, 0.06), stripeMat);
    spotL.position.set(0.102, 0.0, -0.06);
    const spotR = spotL.clone();
    spotR.position.set(-0.102, 0.01, 0.04);
    body.add(spotL, spotR);

    // Head
    const head = new THREE.Group();
    head.name = 'rj_head';
    head.position.set(0, 0.1, 0.25);
    body.add(head);

    const cranium = new THREE.Mesh(new THREE.BoxGeometry(0.195, 0.18, 0.2), tabbyMat);
    cranium.position.set(0, 0.07, 0.05);
    cranium.castShadow = true;
    head.add(cranium);

    // Forehead tabby "M" stripes
    const browStripe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.035, 0.02), stripeMat);
    browStripe.position.set(0, 0.125, 0.148);
    head.add(browStripe);

    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.055), bellyMat);
    muzzle.position.set(0, 0.03, 0.155);
    head.add(muzzle);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), noseMat);
    nose.position.set(0, 0.046, 0.185);
    head.add(nose);

    // Signature tiny pink tongue BLEP!
    const blep = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.018, 0.022), blepMat);
    blep.position.set(0, 0.012, 0.184);
    head.add(blep);

    // Bright chartreuse yellow-green eyes
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.027, 10, 10), eyeMat);
      eye.position.set(side * 0.05, 0.088, 0.145);
      head.add(eye);
      const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.034, 0.012), pupilMat);
      pupil.position.set(side * 0.05, 0.088, 0.169);
      head.add(pupil);
    }

    // Tall pointed ears
    const earGeo = new THREE.ConeGeometry(0.045, 0.12, 4);
    const earL = new THREE.Mesh(earGeo, tabbyMat);
    earL.position.set(0.068, 0.21, 0.04);
    earL.rotation.z = -0.14;
    const earR = new THREE.Mesh(earGeo, tabbyMat);
    earR.position.set(-0.068, 0.21, 0.04);
    earR.rotation.z = 0.14;
    head.add(earL, earR);

    // Floating Golden Angel Halo!
    head.add(this.createAngelHalo(0.32));

    // Sleek tabby legs
    const buildLeg = (name: string, x: number, z: number) => {
      const leg = new THREE.Group();
      leg.name = name;
      leg.position.set(x, -0.05, z);
      body.add(leg);
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.026, 0.185, 8), tabbyMat);
      limb.position.set(0, -0.09, 0);
      limb.castShadow = true;
      leg.add(limb);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), bellyMat);
      paw.scale.set(1, 0.65, 1.25);
      paw.position.set(0, -0.185, 0.012);
      leg.add(paw);
    };
    buildLeg('rj_legFL', 0.07, 0.16);
    buildLeg('rj_legFR', -0.07, 0.16);
    buildLeg('rj_legBL', 0.07, -0.16);
    buildLeg('rj_legBR', -0.07, -0.16);

    // Sleek tail with SOLID BLACK tail tip!
    const tail1 = new THREE.Group();
    tail1.name = 'rj_tail1';
    tail1.position.set(0, 0.04, -0.22);
    body.add(tail1);
    const tMesh1 = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.19, 8), tabbyMat);
    tMesh1.position.set(0, 0.09, -0.03);
    tMesh1.rotation.x = -0.35;
    tail1.add(tMesh1);

    const tail2 = new THREE.Group();
    tail2.name = 'rj_tail2';
    tail2.position.set(0, 0.17, -0.06);
    tail1.add(tail2);
    const tMesh2 = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.19, 8), stripeMat);
    tMesh2.position.set(0, 0.09, -0.02);
    tMesh2.rotation.x = -0.2;
    tail2.add(tMesh2);

    return { mesh: cat, clips: this.buildQuadrupedClips('rj', 0.25, 0.28) };
  }

  /**
   * Billie — Broad, stocky, jowly old black tomcat (#2a2629 with warm espresso
   * sheen #493c37), wise seafoam-mint green eyes (#9dcab1), signature V-shaped
   * battle notch in his left ear, & floating golden angel halo!
   */
  private buildBillieProcedural(): {
    mesh: THREE.Group;
    clips: Record<RigClipName, THREE.AnimationClip>;
  } {
    const blackMat = stdMat(0x2a2629, 0.8);
    const espressoSheenMat = stdMat(0x493c37, 0.78);
    const eyeMat = stdMat(0x9dcab1, 0.2);
    const pupilMat = stdMat(0x111111, 0.1);
    const noseMat = stdMat(0x3f363a, 0.55);

    const cat = new THREE.Group();
    cat.name = 'billie_root';

    const body = new THREE.Group();
    body.name = 'b_body';
    body.position.set(0, 0.26, 0);
    cat.add(body);

    // Broad stocky tomcat torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.23, 0.47), blackMat);
    torso.castShadow = true;
    body.add(torso);

    // Subtle warm espresso sunlight sheen across shoulders/back
    const sheen = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.3), espressoSheenMat);
    sheen.position.set(0, 0.098, 0.02);
    body.add(sheen);

    // Broad sturdy chest
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.135, 10, 10), blackMat);
    chest.position.set(0, -0.01, 0.19);
    body.add(chest);

    // Broad jowly tomcat head
    const head = new THREE.Group();
    head.name = 'b_head';
    head.position.set(0, 0.11, 0.25);
    body.add(head);

    const cranium = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.21, 0.21), blackMat);
    cranium.position.set(0, 0.075, 0.05);
    cranium.castShadow = true;
    head.add(cranium);

    // Signature wide jowly cheeks!
    for (const side of [-1, 1]) {
      const jowl = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 10), blackMat);
      jowl.position.set(side * 0.095, 0.032, 0.095);
      head.add(jowl);
    }

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), noseMat);
    nose.position.set(0, 0.048, 0.168);
    head.add(nose);

    // Wise pale seafoam-mint green eyes
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), eyeMat);
      eye.position.set(side * 0.058, 0.095, 0.152);
      head.add(eye);
      const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.03, 0.012), pupilMat);
      pupil.position.set(side * 0.058, 0.095, 0.175);
      head.add(pupil);
    }

    // Right ear (intact)
    const earR = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.095, 4), blackMat);
    earR.position.set(-0.082, 0.205, 0.04);
    earR.rotation.z = 0.2;
    head.add(earR);

    // Left ear (+X) with SIGNATURE V-SHAPED BATTLE NOTCH!
    const earLBase = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.048, 0.042), blackMat);
    earLBase.position.set(0.082, 0.19, 0.04);
    const earLInner = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.05, 4), blackMat);
    earLInner.position.set(0.062, 0.228, 0.04);
    earLInner.rotation.z = 0.15;
    const earLOuter = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.036, 4), blackMat);
    earLOuter.position.set(0.102, 0.22, 0.04);
    earLOuter.rotation.z = -0.25;
    head.add(earLBase, earLInner, earLOuter);

    // Floating Golden Angel Halo!
    head.add(this.createAngelHalo(0.32));

    // Sturdy tomcat legs
    const buildLeg = (name: string, x: number, z: number) => {
      const leg = new THREE.Group();
      leg.name = name;
      leg.position.set(x, -0.06, z);
      body.add(leg);
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.038, 0.19, 8), blackMat);
      limb.position.set(0, -0.095, 0);
      limb.castShadow = true;
      leg.add(limb);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), espressoSheenMat);
      paw.scale.set(1, 0.65, 1.25);
      paw.position.set(0, -0.19, 0.012);
      leg.add(paw);
    };
    buildLeg('b_legFL', 0.092, 0.16);
    buildLeg('b_legFR', -0.092, 0.16);
    buildLeg('b_legBL', 0.092, -0.16);
    buildLeg('b_legBR', -0.092, -0.16);

    // Thick sturdy tail
    const tail1 = new THREE.Group();
    tail1.name = 'b_tail1';
    tail1.position.set(0, 0.04, -0.23);
    body.add(tail1);
    const tMesh1 = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.045, 0.18, 8), blackMat);
    tMesh1.position.set(0, 0.085, -0.03);
    tMesh1.rotation.x = -0.3;
    tail1.add(tMesh1);

    const tail2 = new THREE.Group();
    tail2.name = 'b_tail2';
    tail2.position.set(0, 0.16, -0.055);
    tail1.add(tail2);
    const tMesh2 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.038, 0.16, 8), espressoSheenMat);
    tMesh2.position.set(0, 0.08, -0.02);
    tMesh2.rotation.x = -0.18;
    tail2.add(tMesh2);

    return { mesh: cat, clips: this.buildQuadrupedClips('b', 0.26, 0.14) };
  }

  /**
   * Milo — Small nimble blue-merle & tan Chihuahua (#9097a2 with #3f4550 merle
   * dapples, sandy-tan #d4ab7c cheeks/eyebrows/legs, crisp white chest),
   * HUGE radar Chihuahua ears, turquoise collar, jaunty teal bow tie with pink
   * knot accent, and tiny glossy green bell!
   */
  private buildMiloProcedural(): {
    mesh: THREE.Group;
    clips: Record<RigClipName, THREE.AnimationClip>;
  } {
    const merleMat = stdMat(0x9097a2, 0.84);
    const dappleMat = stdMat(0x3f4550, 0.86);
    const tanMat = stdMat(0xd4ab7c, 0.84);
    const whiteMat = stdMat(0xf8fafc, 0.86);
    const earInnerMat = stdMat(0xe8b4b8, 0.78);
    const eyeMat = stdMat(0x1c1411, 0.12);
    const collarMat = stdMat(0x14b8a6, 0.45);
    const bowMat = stdMat(0x0d9488, 0.4);
    const pinkKnotMat = stdMat(0xf472b6, 0.4);
    const bellMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      metalness: 0.6,
      roughness: 0.2,
    });

    const dog = new THREE.Group();
    dog.name = 'milo_root';

    const body = new THREE.Group();
    body.name = 'm_body';
    body.position.set(0, 0.2, 0);
    dog.add(body);

    // Compact Chihuahua torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.155, 0.34), merleMat);
    torso.castShadow = true;
    body.add(torso);

    // Crisp white chest
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), whiteMat);
    chest.position.set(0, -0.01, 0.145);
    body.add(chest);

    // Blue-merle dark dapples on back & flanks
    const dap1 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.11), dappleMat);
    dap1.position.set(0.045, 0.055, -0.03);
    const dap2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.09), dappleMat);
    dap2.position.set(-0.05, 0.03, 0.07);
    const dap3 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.08), dappleMat);
    dap3.position.set(-0.04, 0.04, -0.11);
    body.add(dap1, dap2, dap3);

    // Turquoise collar + jaunty bow tie with pink knot + glossy green bell!
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.016, 8, 16), collarMat);
    collar.position.set(0, 0.04, 0.165);
    collar.rotation.x = 0.55;
    body.add(collar);

    const bowGroup = new THREE.Group();
    bowGroup.position.set(0, 0.005, 0.228);
    const wingL = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.055, 4), bowMat);
    wingL.rotation.z = -Math.PI / 2;
    wingL.position.set(0.028, 0, 0);
    const wingR = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.055, 4), bowMat);
    wingR.rotation.z = Math.PI / 2;
    wingR.position.set(-0.028, 0, 0);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), pinkKnotMat);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), bellMat);
    bell.position.set(0, -0.028, 0.008);
    bowGroup.add(wingL, wingR, knot, bell);
    body.add(bowGroup);

    // Chihuahua apple-dome head
    const head = new THREE.Group();
    head.name = 'm_head';
    head.position.set(0, 0.095, 0.19);
    body.add(head);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 12), merleMat);
    cranium.position.set(0, 0.07, 0.03);
    cranium.castShadow = true;
    head.add(cranium);

    // Sandy-tan cheeks & expressive eyebrows
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), tanMat);
      cheek.position.set(side * 0.058, 0.042, 0.082);
      head.add(cheek);

      const brow = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), tanMat);
      brow.position.set(side * 0.042, 0.118, 0.108);
      head.add(brow);

      // Glossy dark espresso eyes
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), eyeMat);
      eye.position.set(side * 0.046, 0.082, 0.112);
      head.add(eye);
    }

    // Short cute Chihuahua muzzle & nose
    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.05, 0.065), tanMat);
    muzzle.position.set(0, 0.044, 0.125);
    head.add(muzzle);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), eyeMat);
    nose.position.set(0, 0.056, 0.158);
    head.add(nose);

    // HUGE RADAR CHIHUAHUA EARS!
    for (const side of [-1, 1]) {
      const ear = new THREE.Group();
      ear.position.set(side * 0.082, 0.145, 0.02);
      ear.rotation.z = -side * 0.52;
      ear.rotation.x = 0.12;
      const outer = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.165, 4), dappleMat);
      outer.scale.set(1.0, 1.0, 0.45);
      outer.position.y = 0.06;
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.125, 4), earInnerMat);
      inner.scale.set(1.0, 1.0, 0.4);
      inner.position.set(0, 0.05, 0.012);
      ear.add(outer, inner);
      head.add(ear);
    }

    // Nimble sandy-tan Chihuahua legs
    const buildLeg = (name: string, x: number, z: number) => {
      const leg = new THREE.Group();
      leg.name = name;
      leg.position.set(x, -0.045, z);
      body.add(leg);
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.019, 0.145, 8), tanMat);
      limb.position.set(0, -0.072, 0);
      limb.castShadow = true;
      leg.add(limb);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), whiteMat);
      paw.scale.set(1, 0.65, 1.25);
      paw.position.set(0, -0.145, 0.01);
      leg.add(paw);
    };
    buildLeg('m_legFL', 0.058, 0.12);
    buildLeg('m_legFR', -0.058, 0.12);
    buildLeg('m_legBL', 0.058, -0.12);
    buildLeg('m_legBR', -0.058, -0.12);

    // Perky wagging curved Chihuahua tail
    const tail1 = new THREE.Group();
    tail1.name = 'm_tail1';
    tail1.position.set(0, 0.045, -0.17);
    body.add(tail1);
    const tMesh1 = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.12, 8), merleMat);
    tMesh1.position.set(0, 0.06, -0.015);
    tMesh1.rotation.x = 0.25;
    tail1.add(tMesh1);

    const tail2 = new THREE.Group();
    tail2.name = 'm_tail2';
    tail2.position.set(0, 0.11, 0.0);
    tail1.add(tail2);
    const tMesh2 = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.09, 8), whiteMat);
    tMesh2.position.set(0, 0.04, 0.015);
    tMesh2.rotation.x = 0.55;
    tail2.add(tMesh2);

    return { mesh: dog, clips: this.buildQuadrupedClips('m', 0.2, 0.46) };
  }

  private mapActivityToClip(state: AgentActivityState): RigClipName {
    switch (state) {
      case 'walking':
        return 'walk';
      case 'climbing_up':
      case 'climbing_down':
        return 'climb';
      case 'sitting':
        return 'sit';
      case 'napping':
        return 'nap';
      case 'eating':
        return 'eat';
      case 'talking':
        return 'talk';
      default:
        return 'idle';
    }
  }

  playClip(next: RigClipName, fadeDuration = 0.22): void {
    if (next === this.currentClip) return;
    const prevAction = this.actions.get(this.currentClip);
    const nextAction = this.actions.get(next);
    if (!nextAction) return;

    nextAction.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    if (prevAction) {
      prevAction.crossFadeTo(nextAction, fadeDuration, false);
    }
    this.currentClip = next;
  }

  syncAndUpdate(
    dt: number,
    position: { x: number; y: number; z: number },
    yaw: number,
    state: AgentActivityState,
    speed: number,
    playBoost = false
  ): void {
    this.root.position.set(position.x, position.y, position.z);
    this.root.rotation.y = yaw;

    const desiredClip = this.mapActivityToClip(state);
    this.playClip(desiredClip, 0.22);

    const activeAction = this.actions.get(this.currentClip);
    if (activeAction && (desiredClip === 'walk' || desiredClip === 'climb')) {
      activeAction.timeScale = THREE.MathUtils.clamp(speed * 0.78, 0.6, 1.5);
    } else if (activeAction) {
      activeAction.timeScale = 1;
    }

    this.mixer.update(dt);
    this.elapsed += dt;

    const isMoving =
      (state === 'walking' || state === 'climbing_up' || state === 'climbing_down') &&
      speed > 0.05;

    // 1. Raja & Billie: calm floating halo when idle; glows & spins while moving (faster during Raja+Milo play-chase!)
    if (this.haloGroup && this.haloMat && this.haloAuraMesh && this.haloAuraMat) {
      const smooth = 1 - Math.exp(-5.5 * dt);
      const targetGlow = isMoving ? (playBoost ? 1.25 : 0.88) : 0;
      const targetSpinRate = isMoving ? (playBoost ? 8.4 : 2.6) : 0;

      this.haloGlowAmount += (targetGlow - this.haloGlowAmount) * smooth;
      this.haloSpinRate += (targetSpinRate - this.haloSpinRate) * smooth;
      this.haloSpinAngle += this.haloSpinRate * dt;

      const glow = this.haloGlowAmount;
      const tiltStrength = Math.min(1, this.haloSpinRate / 4.2);
      const wobbleX = Math.sin(this.haloSpinAngle) * 0.14 * tiltStrength;
      const wobbleZ = Math.cos(this.haloSpinAngle) * 0.11 * tiltStrength;

      this.haloGroup.position.y =
        this.haloBaseY + Math.sin(this.elapsed * 2.4) * 0.014 + glow * 0.015;
      this.haloGroup.rotation.set(wobbleX, this.haloSpinAngle, wobbleZ);

      // Serene steady gold when idle; warm glowing bloom while moving/chasing
      this.haloMat.emissiveIntensity = 0.65 + glow * 0.85;
      this.haloAuraMat.opacity = glow > 0.02 ? 0.06 + glow * 0.28 : 0;
      const auraScale = 1 + glow * 0.12;
      this.haloAuraMesh.scale.set(auraScale, auraScale, 1 + glow * 0.22);

      if (this.haloGlintSprite) {
        const gMat = this.haloGlintSprite.material as THREE.SpriteMaterial;
        if (glow > 0.04) {
          this.haloGlintSprite.visible = true;
          const rimAngle = this.haloSpinAngle * 1.4;
          this.haloGlintSprite.position.set(
            Math.cos(rimAngle) * 0.092,
            0.01,
            Math.sin(rimAngle) * 0.092
          );
          const s = 0.028 + Math.min(1.2, glow) * 0.075;
          this.haloGlintSprite.scale.set(s, s, 1);
          gMat.opacity = Math.min(1, glow * 0.88);
          gMat.rotation = this.haloSpinAngle * 0.5;
        } else {
          this.haloGlintSprite.visible = false;
          gMat.opacity = 0;
        }
      }
    }

    // 2. Queen Rani: calm regal crown when idle; subtle sparkling star glints & shimmer while moving!
    if (this.tiaraGoldMat && this.tiaraGemMat && this.tiaraSparkles.length > 0) {
      const smooth = 1 - Math.exp(-6.0 * dt);
      const targetActivity = isMoving ? 1 : 0;
      this.tiaraActivity += (targetActivity - this.tiaraActivity) * smooth;

      let shimmerPeak = 0;
      if (this.tiaraActivity > 0.02) {
        this.tiaraPhase += dt * 2.1;
        for (let i = 0; i < this.tiaraSparkles.length; i++) {
          const sp = this.tiaraSparkles[i].sprite;
          const mat = sp.material as THREE.SpriteMaterial;
          // Staggered delicate twinkle wave across the 3 crown jewel points while Rani struts
          const wave = Math.sin(this.tiaraPhase + i * ((Math.PI * 2) / 3));
          const env = wave > 0 ? Math.pow(wave, 2.2) * this.tiaraActivity : 0;
          if (env > shimmerPeak) shimmerPeak = env;

          if (env > 0.03) {
            sp.visible = true;
            const sz = 0.02 + env * 0.11;
            sp.scale.set(sz, sz, 1);
            mat.opacity = env * 0.94;
            mat.rotation = this.tiaraPhase * 0.6 + i;
          } else {
            sp.visible = false;
            mat.opacity = 0;
          }
        }
      } else {
        for (const item of this.tiaraSparkles) {
          item.sprite.visible = false;
          (item.sprite.material as THREE.SpriteMaterial).opacity = 0;
        }
      }

      this.tiaraGoldMat.emissiveIntensity =
        0.26 + this.tiaraActivity * 0.22 + shimmerPeak * 0.34;
      this.tiaraGemMat.emissiveIntensity =
        0.34 + this.tiaraActivity * 0.28 + shimmerPeak * 0.62;
    }
  }

  getHeadWorldPosition(out = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    return this.headSocket.getWorldPosition(out);
  }
}
