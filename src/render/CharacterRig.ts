import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { CHARACTER_ASSET_MANIFEST } from '../config/assetManifest';
import type { AgentActivityState } from '../sim/CharacterAgent';

export type RigClipName = 'idle' | 'walk' | 'climb' | 'sit' | 'nap' | 'eat' | 'talk';

const gltfLoader = new GLTFLoader();

function stdMat(color: number, roughness = 0.72, metalness = 0.04): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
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
  private characterId: string;

  constructor(characterId: 'kandy' | 'rani') {
    this.characterId = characterId;
    this.root.name = `Character_${characterId}`;
    this.root.add(this.rigContainer);
    this.root.add(this.headSocket);

    const built =
      characterId === 'kandy' ? this.buildKandyProcedural() : this.buildRaniProcedural();
    this.rigContainer.add(built.mesh);
    this.headSocket.position.set(0, characterId === 'kandy' ? 1.88 : 0.72, 0);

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
      posTrack('k_hips', [0, 1.3, 2.6], [[0, 0.22, -0.22], [0, 0.24, -0.22], [0, 0.22, -0.22]]),
      quatTrack('k_hips', [0, 2.6], [[-1.48, 0, 0], [-1.48, 0, 0]]),
      quatTrack('k_torso', [0, 1.3, 2.6], [[0, 0, 0], [0.03, 0, 0], [0, 0, 0]]),
      quatTrack('k_legL_thigh', [0, 2.6], [[0.06, 0, 0.05], [0.06, 0, 0.05]]),
      quatTrack('k_legR_thigh', [0, 2.6], [[0.06, 0, -0.05], [0.06, 0, -0.05]]),
      quatTrack('k_armL_upper', [0, 2.6], [[0.15, 0, 0.2], [0.15, 0, 0.2]]),
      quatTrack('k_armR_upper', [0, 2.6], [[0.15, 0, -0.2], [0.15, 0, -0.2]]),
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
      color: 0xf7c948,
      metalness: 0.72,
      roughness: 0.22,
      emissive: 0x784e00,
      emissiveIntensity: 0.2,
    });
    const gemMat = stdMat(0xec4899, 0.15, 0.3);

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

    // Golden Royal Tiara!
    const tiara = new THREE.Group();
    tiara.position.set(0, 0.175, 0.065);
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.055, 0.011, 8, 16, Math.PI * 1.4),
      goldTiaraMat
    );
    band.rotation.x = Math.PI / 2;
    band.rotation.z = -Math.PI * 0.2;
    tiara.add(band);

    for (const [tx, th, tz] of [
      [-0.035, 0.045, 0.035],
      [0, 0.065, 0.048],
      [0.035, 0.045, 0.035],
    ]) {
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.014, th, 4), goldTiaraMat);
      spire.position.set(tx, th / 2, tz);
      tiara.add(spire);
    }
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.015), gemMat);
    gem.position.set(0, 0.032, 0.056);
    tiara.add(gem);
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
    speed: number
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
  }

  getHeadWorldPosition(out = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    return this.headSocket.getWorldPosition(out);
  }
}
