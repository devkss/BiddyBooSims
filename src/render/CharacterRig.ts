import * as THREE from 'three';
import { CHARACTER_ASSET_MANIFEST } from '../config/assetManifest';
import type { AgentActivityState } from '../sim/CharacterAgent';
import { getSharedGltfLoader } from './gltfAssetPool';
import {
  buildCoffeeMugMesh,
  buildKettleMesh,
  buildMiloBallMesh,
  buildMiloBlanketMesh,
  buildMiloTeddyMesh,
} from './models/householdProps';
import { buildMjolnirHandheldMesh } from './models/marvelCollectorFurniture';
import { markSharedTexture } from './resourceManager';
import { HumanoidGlbAdapter } from './HumanoidGlbAdapter';
import { QuadrupedGlbAdapter } from './QuadrupedGlbAdapter';

const _tmpCarryWorld = new THREE.Vector3();

export type RigClipName = 'idle' | 'walk' | 'climb' | 'sit' | 'nap' | 'eat' | 'talk';
export type HouseholdCharacterId = 'kandy' | 'rani' | 'raja' | 'billie' | 'milo';
export type CharacterRigId = HouseholdCharacterId | 'ginger';
export type CarriedPropKind =
  | 'none'
  | 'milo_blanket'
  | 'milo_ball'
  | 'milo_teddy'
  | 'coffee_mug'
  | 'kettle'
  | 'spray_bottle'
  | 'laser_pointer';
export type KandyRoutineAction =
  | 'none'
  | 'pull_trousers_down'
  | 'toilet_sit'
  | 'toilet_wipe'
  | 'pull_trousers_up'
  | 'toilet_flush'
  | 'toilet_pee'
  | 'wash_hands'
  | 'fill_kettle'
  | 'drink_coffee'
  | 'spray_bottle'
  | 'laser_pointer'
  | 'clean_tp';
export type MiloRoutineAction = 'none' | 'teddy_hump' | 'happy_prance';
export type CatRoutineAction =
  | 'none'
  | 'tp_bat'
  | 'tp_pounce'
  | 'laser_crouch'
  | 'paw_swipe'
  | 'mirror_admire'
  | 'mirror_pee';
export type MjolnirMode = 'none' | 'carry' | 'raise';
export type CostumeKind =
  | 'normal'
  | 'thor'
  | 'greek_goddess'
  | 'toasted_crisp'
  | 'speedster'
  | 'security_commander'
  | 'superdog';
export type ScenePose =
  | 'none'
  | 'bipedal_touch'
  | 'bow'
  | 'bow_and_toss'
  | 'salute'
  | 'speed_run'
  | 'super_fly'
  | 'look_up'
  | 'superhero_knee'
  | 'extend_paw'
  | 'kiss_paw';

export interface CharacterRigOptions {
  /** Defer loading even the everyday base GLB until `ensureBaseGlbLoaded()` is called (used for hidden visiting Ginger). */
  deferGlbLoad?: boolean;
}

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
  cachedSparkleTex = markSharedTexture(tex);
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
  private classicVisualMesh: THREE.Group | null = null;
  private glbAdapter: HumanoidGlbAdapter | null = null;
  private thorGlbAdapter: HumanoidGlbAdapter | null = null;
  private quadGlbAdapter: QuadrupedGlbAdapter | null = null;
  private costumeQuadGlbAdapter: QuadrupedGlbAdapter | null = null;
  private glbPilotEnabled = true;
  private mixer: THREE.AnimationMixer;
  private actions = new Map<RigClipName, THREE.AnimationAction>();
  private currentClip: RigClipName = 'idle';
  private characterId: CharacterRigId;

  /** Optional callback fired when a zero-risk external GLB pilot finishes loading */
  onGlbPilotReady?: () => void;

  // Movement-driven celestial glow & spin for Raja & Billie's angel halos (+ Billie Police Red/Blue Halo!)
  private haloGroup: THREE.Group | null = null;
  private haloNormalRing: THREE.Mesh | null = null;
  private haloMat: THREE.MeshStandardMaterial | null = null;
  private haloAuraMesh: THREE.Mesh | null = null;
  private haloAuraMat: THREE.MeshBasicMaterial | null = null;
  private haloGlintSprite: THREE.Sprite | null = null;
  private policeHaloGroup: THREE.Group | null = null;
  private policeBlueMat: THREE.MeshStandardMaterial | null = null;
  private policeRedMat: THREE.MeshStandardMaterial | null = null;
  private policeBlueAuraMat: THREE.MeshBasicMaterial | null = null;
  private policeRedAuraMat: THREE.MeshBasicMaterial | null = null;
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

  // Lightweight carried-prop socket (Milo blanket/ball/teddy, Kandy coffee mug) & smoking VFX
  private carrySocket = new THREE.Group();
  private carriedItem: CarriedPropKind = 'none';
  private carriedMeshes: Partial<Record<Exclude<CarriedPropKind, 'none'>, THREE.Group>> = {};
  private smokingGroup: THREE.Group | null = null;
  private cigaretteEmberMat: THREE.MeshStandardMaterial | null = null;
  private smokePuffs: THREE.Mesh[] = [];
  private smokeRings: Array<{
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    age: number;
    maxAge: number;
    active: boolean;
    origin: THREE.Vector3;
    vel: THREE.Vector3;
  }> = [];
  private smokeCycleTimer = 0;
  private smokeRingCount = 0;
  private exhaledInCycle = false;
  private isSmoking = false;
  private tuckedUnderBlanket = false;

  // Kandy articulated bone refs for animated smoking arm, Thor costume & Mjölnir poses!
  private kandyHips: THREE.Group | null = null;
  private kandyTorso: THREE.Group | null = null;
  private kandyHead: THREE.Group | null = null;
  private kandyArmLUpper: THREE.Group | null = null;
  private kandyArmLFore: THREE.Group | null = null;
  private kandyArmRUpper: THREE.Group | null = null;
  private kandyArmRFore: THREE.Group | null = null;
  private kandyLegLThigh: THREE.Group | null = null;
  private kandyLegLShin: THREE.Group | null = null;
  private kandyLegRThigh: THREE.Group | null = null;
  private kandyLegRShin: THREE.Group | null = null;
  private kandyRightHand: THREE.Group | null = null;
  private kandyMouthSocket: THREE.Object3D | null = null;
  private kandyCasualParts: THREE.Object3D[] = [];
  private kandyJeansParts: THREE.Object3D[] = [];
  private kandyBareLegParts: THREE.Object3D[] = [];
  private kandyToiletPaperMesh: THREE.Group | null = null;
  private kandyHeldKettle: THREE.Group | null = null;
  private kandyHeldMug: THREE.Group | null = null;
  private kandyHeldSprayBottle: THREE.Group | null = null;
  private kandyHeldLaserPointer: THREE.Group | null = null;
  private kandyLaserTipSocket: THREE.Object3D | null = null;
  private kandyMugSteamPuffs: THREE.Mesh[] = [];
  private kandyTrousersDown = false;
  private kandyAction: KandyRoutineAction = 'none';
  private kandyActionElapsed = 0;
  private miloAction: MiloRoutineAction = 'none';
  private miloActionElapsed = 0;
  private catAction: CatRoutineAction = 'none';
  private catActionElapsed = 0;
  private thorCostumeParts: THREE.Object3D[] = [];
  private thorCapePivot: THREE.Group | null = null;
  private kandyMjolnirGroup: THREE.Group | null = null;
  private mjolnirAuraMat: THREE.MeshBasicMaterial | null = null;
  private mjolnirHeadSocket: THREE.Object3D | null = null;
  private isThorCostume = false;
  private mjolnirMode: MjolnirMode = 'none';
  private mjolnirRaiseBlend = 0;

  // Quadruped articulated bone refs + Goddess Rani costume & universal Set Scene pose/scale controls!
  private quadBody: THREE.Group | null = null;
  private quadHead: THREE.Group | null = null;
  private quadLegFL: THREE.Group | null = null;
  private quadLegFR: THREE.Group | null = null;
  private quadLegBL: THREE.Group | null = null;
  private quadLegBR: THREE.Group | null = null;
  private goddessCostumeParts: THREE.Object3D[] = [];
  private goddessShawlPivot: THREE.Group | null = null;
  private goddessHaloRing: THREE.Mesh | null = null;
  private isGreekGoddess = false;
  private raniTiaraGroup: THREE.Group | null = null;
  private toastedCrispParts: THREE.Object3D[] = [];
  private crispSmokePuffs: THREE.Mesh[] = [];
  private isToastedCrisp = false;
  private speedsterCostumeParts: THREE.Object3D[] = [];
  private isSpeedster = false;
  private commanderCostumeParts: THREE.Object3D[] = [];
  private billieCapePivot: THREE.Group | null = null;
  private billieVisorMat: THREE.MeshBasicMaterial | null = null;
  private isCommander = false;
  private superdogCostumeParts: THREE.Object3D[] = [];
  private miloCapePivot: THREE.Group | null = null;
  private miloEyeSocketL: THREE.Object3D | null = null;
  private miloEyeSocketR: THREE.Object3D | null = null;
  private miloLaserEyeGlow: THREE.Group | null = null;
  private isSuperdog = false;
  private isLaserEyes = false;
  private scenePose: ScenePose = 'none';
  private scenePitch = 0;
  private sceneRoll = 0;
  private smoothedPitch = 0;
  private smoothedRoll = 0;
  private baseHeadY = 0.76;
  private targetScale = 1.0;
  private currentScale = 1.0;

  // Expressive emotional state VFX (Angry Milo, Startled Thief Shake, Starry-Eyed Awe, Billie Security Shield!)
  private isAngry = false;
  private isStartled = false;
  private isInAwe = false;
  private isSecurityMode = false;
  private angerGroup: THREE.Group | null = null;
  private securityShieldGroup: THREE.Group | null = null;
  private aweStars: THREE.Sprite[] = [];

  /** Optional hook fired right when Kandy exhales a smoke ring */
  onSmokeExhale?: () => void;

  private elapsed = 0;
  private baseGlbRequested = false;
  private costumeGlbRequested = false;

  constructor(characterId: CharacterRigId, options?: CharacterRigOptions) {
    this.characterId = characterId;
    this.root.name = `Character_${characterId}`;
    this.root.add(this.rigContainer);
    this.root.add(this.headSocket);
    this.root.add(this.carrySocket);
    this.carrySocket.position.set(
      characterId === 'kandy' ? 0.3 : 0,
      characterId === 'kandy' ? 0.88 : characterId === 'milo' ? 0.2 : 0.28,
      characterId === 'kandy' ? 0.26 : characterId === 'milo' ? 0.26 : 0.34
    );

    const built = this.buildCharacterById(characterId);
    this.classicVisualMesh = built.mesh;
    this.rigContainer.add(built.mesh);
    this.baseHeadY = characterId === 'kandy' ? 1.88 : characterId === 'milo' ? 0.62 : 0.76;
    this.headSocket.position.set(0, this.baseHeadY, 0);

    // Cache universal bone refs for procedural Set Scene poses (bowing, knee slam, paw kiss, bipedal tap!)
    if (characterId === 'kandy') {
      this.kandyHips = (built.mesh.getObjectByName('k_hips') as THREE.Group) ?? null;
      this.kandyTorso = (built.mesh.getObjectByName('k_torso') as THREE.Group) ?? null;
      this.kandyLegLThigh = (built.mesh.getObjectByName('k_legL_thigh') as THREE.Group) ?? null;
      this.kandyLegLShin = (built.mesh.getObjectByName('k_legL_shin') as THREE.Group) ?? null;
      this.kandyLegRThigh = (built.mesh.getObjectByName('k_legR_thigh') as THREE.Group) ?? null;
      this.kandyLegRShin = (built.mesh.getObjectByName('k_legR_shin') as THREE.Group) ?? null;
    } else {
      const p =
        characterId === 'rani'
          ? 'r'
          : characterId === 'raja'
            ? 'rj'
            : characterId === 'billie'
              ? 'b'
              : characterId === 'milo'
                ? 'm'
                : 'gn';
      this.quadBody = (built.mesh.getObjectByName(`${p}_body`) as THREE.Group) ?? null;
      this.quadHead = (built.mesh.getObjectByName(`${p}_head`) as THREE.Group) ?? null;
      this.quadLegFL = (built.mesh.getObjectByName(`${p}_legFL`) as THREE.Group) ?? null;
      this.quadLegFR = (built.mesh.getObjectByName(`${p}_legFR`) as THREE.Group) ?? null;
      this.quadLegBL = (built.mesh.getObjectByName(`${p}_legBL`) as THREE.Group) ?? null;
      this.quadLegBR = (built.mesh.getObjectByName(`${p}_legBR`) as THREE.Group) ?? null;
    }

    if (characterId === 'kandy') {
      this.buildSmokingEffect();
    } else {
      this.buildPetEmotionEffects();
    }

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
    // (Hero costume GLBs & deferred visiting characters like Ginger load lazily on demand!)
    if (!options?.deferGlbLoad) {
      this.ensureBaseGlbLoaded();
    }
  }

  private buildCharacterById(id: CharacterRigId): {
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
      case 'ginger':
        return this.buildGingerIntruderProcedural();
    }
  }

  /**
   * Loads the everyday base 3D GLB model once (safe & idempotent).
   * Hero costume GLBs are intentionally NOT fetched here — they load lazily via `preloadCostumeGlb()`
   * when a Set Scene gathers or when `setCostume(...)` activates a hero costume!
   */
  ensureBaseGlbLoaded(): void {
    if (this.baseGlbRequested) return;
    if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
    const entry = CHARACTER_ASSET_MANIFEST[this.characterId];
    if (!entry?.glbUrl) return;
    this.baseGlbRequested = true;
    const loader = getSharedGltfLoader();

    // Humanoid GLB pilot (Kandy): load everyday Avaturn Kandy + shared Mixamo/Meshy mocap pack!
    if (this.characterId === 'kandy' || entry.animLibraryUrl) {
      void HumanoidGlbAdapter.load(loader, entry.glbUrl, entry.animLibraryUrl, {
        extraAnimLibraries: entry.extraAnimLibraries,
        scale: entry.scale ?? 1,
        yOffset: entry.yOffset ?? 0,
        targetHeight: 1.80,
        clipMap: entry.clipMap,
      })
        .then((adapter) => {
          this.glbAdapter = adapter;
          this.rigContainer.add(adapter.root);
          this.syncGlbPilotVisibility();
          this.onGlbPilotReady?.();
        })
        .catch((err) => {
          this.baseGlbRequested = false;
          console.warn('[CharacterRig] Humanoid GLB pilot load failed; falling back to Classic rig:', err);
        });
      return;
    }

    // Quadruped GLB pilot (Queen Rani, Raja, Billie, Milo, Ginger): load non-destructively alongside Classic pet rig!
    const targetPetHeight = this.characterId === 'milo' ? 0.36 : 0.46;
    void QuadrupedGlbAdapter.load(loader, this.characterId, entry.glbUrl, {
      scale: entry.scale ?? 1,
      yOffset: entry.yOffset ?? 0,
      targetHeight: targetPetHeight,
    })
      .then((adapter) => {
        this.quadGlbAdapter = adapter;
        this.rigContainer.add(adapter.root);
        this.syncGlbPilotVisibility();
        this.onGlbPilotReady?.();
      })
      .catch((err) => {
        this.baseGlbRequested = false;
        console.warn(`[CharacterRig] Quadruped GLB load failed for ${this.characterId}; falling back to Classic rig:`, err);
      });
  }

  /**
   * Lazily fetches & compiles this character's dedicated Meshy-sculpted Hero Costume GLB
   * (Thor Kandy, Goddess Rani, Speedster Raja, Commander Billie, Super Milo).
   * Called automatically on `setCostume(...)` and preloaded during Set Scene gathering so the
   * costume is ready before transformation without bloating cold startup!
   */
  preloadCostumeGlb(): void {
    if (this.costumeGlbRequested) return;
    if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
    const entry = CHARACTER_ASSET_MANIFEST[this.characterId];
    if (!entry) return;
    const loader = getSharedGltfLoader();

    if ((this.characterId === 'kandy' || entry.animLibraryUrl) && entry.thorGlbUrl) {
      this.costumeGlbRequested = true;
      void HumanoidGlbAdapter.load(loader, entry.thorGlbUrl, entry.animLibraryUrl, {
        extraAnimLibraries: entry.extraAnimLibraries,
        isFullCostumeModel: true,
        scale: entry.scale ?? 1,
        yOffset: entry.yOffset ?? 0,
        targetHeight: 1.86,
        clipMap: entry.clipMap,
      })
        .then((thorAdapter) => {
          this.thorGlbAdapter = thorAdapter;
          this.rigContainer.add(thorAdapter.root);
          this.syncGlbPilotVisibility();
        })
        .catch((err) => {
          this.costumeGlbRequested = false;
          console.warn('[CharacterRig] 3D Thor Kandy GLB load failed; using standard Thor overlay:', err);
        });
      return;
    }

    if (entry.costumeGlbUrl) {
      this.costumeGlbRequested = true;
      const targetPetHeight = this.characterId === 'milo' ? 0.36 : 0.46;
      void QuadrupedGlbAdapter.load(loader, this.characterId, entry.costumeGlbUrl, {
        scale: entry.scale ?? 1,
        yOffset: entry.yOffset ?? 0,
        targetHeight: targetPetHeight,
        isFullCostumeModel: true,
      })
        .then((costumeAdapter) => {
          this.costumeQuadGlbAdapter = costumeAdapter;
          this.rigContainer.add(costumeAdapter.root);
          this.syncGlbPilotVisibility();
        })
        .catch((err) => {
          this.costumeGlbRequested = false;
          console.warn(`[CharacterRig] Costume Quadruped GLB load failed for ${this.characterId}; using overlay:`, err);
        });
    }
  }

  get isBaseGlbRequested(): boolean {
    return this.baseGlbRequested;
  }

  get isCostumeGlbRequested(): boolean {
    return this.costumeGlbRequested;
  }

  /** Zero-risk live toggle between the skinned 3D GLB pilot and Classic procedural rig */
  setGlbPilotEnabled(enabled: boolean): void {
    this.glbPilotEnabled = enabled;
    this.syncGlbPilotVisibility();
  }

  get isGlbPilotEnabled(): boolean {
    return this.glbPilotEnabled;
  }

  get isGlbPilotReady(): boolean {
    return this.glbAdapter !== null || this.quadGlbAdapter !== null;
  }

  get isGlbPilotActive(): boolean {
    return this.glbPilotEnabled && (this.glbAdapter !== null || this.quadGlbAdapter !== null);
  }

  private get activeHumanoidAdapter(): HumanoidGlbAdapter | null {
    if (this.isThorCostume && this.thorGlbAdapter) {
      return this.thorGlbAdapter;
    }
    return this.glbAdapter;
  }

  private get isQuadHeroCostumeActive(): boolean {
    if (this.characterId === 'rani') return this.isGreekGoddess;
    if (this.characterId === 'raja') return this.isSpeedster;
    if (this.characterId === 'billie') return this.isCommander;
    if (this.characterId === 'milo') return this.isSuperdog;
    return false;
  }

  private get activeQuadGlbAdapter(): QuadrupedGlbAdapter | null {
    if (this.isQuadHeroCostumeActive && this.costumeQuadGlbAdapter) {
      return this.costumeQuadGlbAdapter;
    }
    return this.quadGlbAdapter;
  }

  private syncGlbPilotVisibility(): void {
    const active = this.isGlbPilotActive;
    const useThorGlb = active && this.isThorCostume && this.thorGlbAdapter !== null;
    const useCostumeQuadGlb =
      active && this.isQuadHeroCostumeActive && this.costumeQuadGlbAdapter !== null;
    if (this.classicVisualMesh) {
      this.classicVisualMesh.visible = !active;
    }
    if (this.glbAdapter) {
      this.glbAdapter.setVisible(active && !useThorGlb);
    }
    if (this.thorGlbAdapter) {
      this.thorGlbAdapter.setVisible(useThorGlb);
    }
    if (this.quadGlbAdapter) {
      this.quadGlbAdapter.setVisible(active && !useCostumeQuadGlb);
    }
    if (this.costumeQuadGlbAdapter) {
      this.costumeQuadGlbAdapter.setVisible(useCostumeQuadGlb);
    }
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
    this.kandyCasualParts.push(pocket, hood, strL, strR);

    // ---- THOR ASGARDIAN ARMOR & BILLOWING CRIMSON CAPE (hidden until Thor transformation!) ----
    const thorArmorMat = stdMat(0x1f2937, 0.34, 0.62);
    const thorSilverMat = stdMat(0xdbe4ee, 0.22, 0.84);
    const thorDiscMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.48,
      roughness: 0.2,
      metalness: 0.85,
    });
    const thorCapeMat = new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      roughness: 0.72,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    const thorGoldMat = stdMat(0xeab308, 0.25, 0.8);

    const thorTorsoGroup = new THREE.Group();
    thorTorsoGroup.name = 'Kandy_ThorTorsoArmor';
    thorTorsoGroup.visible = false;
    const breastplate = new THREE.Mesh(new THREE.BoxGeometry(0.475, 0.545, 0.305), thorArmorMat);
    breastplate.position.set(0, 0.275, 0);
    breastplate.castShadow = true;
    thorTorsoGroup.add(breastplate);

    // 6 Iconic Silver-Blue Asgardian Breastplate Discs (2 cols x 3 rows)
    for (const dx of [-0.115, 0.115]) {
      for (const dy of [0.16, 0.295, 0.43]) {
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.048, 0.022, 16), thorDiscMat);
        disc.rotation.x = Math.PI / 2;
        disc.position.set(dx, dy, 0.155);
        thorTorsoGroup.add(disc);
      }
    }
    // Forged Asgardian Waist Belt + Silver Buckle
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.485, 0.075, 0.315), thorSilverMat);
    belt.position.set(0, 0.035, 0);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.085, 0.03), thorGoldMat);
    buckle.position.set(0, 0.035, 0.16);
    thorTorsoGroup.add(belt, buckle);

    // Sculpted Silver Shoulder Pauldrons & Golden Cape Clasps
    for (const sx of [-1, 1]) {
      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), thorSilverMat);
      pauldron.scale.set(1.05, 0.75, 1.15);
      pauldron.position.set(sx * 0.27, 0.51, 0);
      pauldron.castShadow = true;
      const clasp = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.018, 12), thorGoldMat);
      clasp.rotation.x = Math.PI / 2;
      clasp.position.set(sx * 0.16, 0.51, 0.148);
      thorTorsoGroup.add(pauldron, clasp);
    }

    // Flowing Crimson Red Superhero Cape (pivots dynamically on walk & thunder storm!)
    const capePivot = new THREE.Group();
    capePivot.name = 'Kandy_ThorCapePivot';
    capePivot.position.set(0, 0.52, -0.145);
    const capeMain = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.18, 0.032), thorCapeMat);
    capeMain.position.set(0, -0.59, -0.025);
    capeMain.castShadow = true;
    const capeTrimL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.16, 0.03), thorCapeMat);
    capeTrimL.position.set(-0.27, -0.58, -0.005);
    capeTrimL.rotation.y = 0.28;
    const capeTrimR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.16, 0.03), thorCapeMat);
    capeTrimR.position.set(0.27, -0.58, -0.005);
    capeTrimR.rotation.y = -0.28;
    capePivot.add(capeMain, capeTrimL, capeTrimR);
    capePivot.rotation.x = 0.12;
    thorTorsoGroup.add(capePivot);
    torso.add(thorTorsoGroup);
    this.thorCapePivot = capePivot;
    this.thorCostumeParts.push(thorTorsoGroup);

    // Head
    const head = new THREE.Group();
    head.name = 'k_head';
    head.position.set(0, 0.56, 0);
    torso.add(head);
    this.kandyHead = head;

    const mouthSocket = new THREE.Object3D();
    mouthSocket.name = 'k_mouthSocket';
    mouthSocket.position.set(0, 0.135, 0.15);
    head.add(mouthSocket);
    this.kandyMouthSocket = mouthSocket;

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

    // ---- WINGED SILVER ASGARDIAN THOR HELMET + ELECTRIC-BLUE LIGHTNING EYES ----
    const thorHeadGroup = new THREE.Group();
    thorHeadGroup.name = 'Kandy_ThorHelmet';
    thorHeadGroup.visible = false;
    const helmDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.178, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      thorSilverMat
    );
    helmDome.position.set(0, 0.29, -0.005);
    helmDome.scale.set(1.0, 0.92, 1.02);
    helmDome.castShadow = true;
    const helmBand = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.052, 0.295), thorSilverMat);
    helmBand.position.set(0, 0.292, -0.005);
    const helmCrest = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.065, 0.28), thorSilverMat);
    helmCrest.position.set(0, 0.43, -0.01);
    thorHeadGroup.add(helmDome, helmBand, helmCrest);

    const thorEyeMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
    for (const side of [-1, 1]) {
      // Sculpted silver temple wings flaring back & upward!
      const wingMain = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.125, 0.16), thorSilverMat);
      wingMain.position.set(side * 0.185, 0.365, -0.035);
      wingMain.rotation.z = -side * 0.34;
      wingMain.rotation.x = 0.26;
      wingMain.castShadow = true;
      const wingTip = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.08, 0.11), thorSilverMat);
      wingTip.position.set(side * 0.225, 0.435, -0.075);
      wingTip.rotation.z = -side * 0.48;
      wingTip.rotation.x = 0.32;
      // Glowing electric-blue eyes shining right behind Kandy's glasses!
      const glowEye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), thorEyeMat);
      glowEye.position.set(side * 0.064, 0.225, 0.146);
      thorHeadGroup.add(wingMain, wingTip, glowEye);
    }
    head.add(thorHeadGroup);
    this.thorCostumeParts.push(thorHeadGroup);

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

      const thorUpperSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.142, 0.265, 0.142), thorArmorMat);
      thorUpperSleeve.position.set(0, -0.12, 0);
      thorUpperSleeve.visible = false;
      upper.add(thorUpperSleeve);
      this.thorCostumeParts.push(thorUpperSleeve);

      const fore = new THREE.Group();
      fore.name = `${namePrefix}_fore`;
      fore.position.set(0, -0.25, 0);
      upper.add(fore);

      const lowerSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.22, 0.115), hoodieMat);
      lowerSleeve.position.set(0, -0.1, 0);
      lowerSleeve.castShadow = true;
      fore.add(lowerSleeve);

      // Forged silver Asgardian vambrace/gauntlet
      const vambrace = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.21, 0.13), thorSilverMat);
      vambrace.position.set(0, -0.105, 0);
      vambrace.visible = false;
      fore.add(vambrace);
      this.thorCostumeParts.push(vambrace);

      const handGroup = new THREE.Group();
      handGroup.name = `${namePrefix}_hand`;
      handGroup.position.set(0, -0.23, 0);
      fore.add(handGroup);

      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 10), skinMat);
      handGroup.add(hand);

      if (side === -1) {
        this.kandyArmLUpper = upper;
        this.kandyArmLFore = fore;

        // Crisp white 3D folded toilet paper square held in South-side hand during toilet wipe!
        const tpGroup = new THREE.Group();
        tpGroup.name = 'Kandy_ToiletPaper';
        const tpMat = stdMat(0xfbfbfa, 0.9, 0.01);
        const sheet1 = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.095, 0.009), tpMat);
        sheet1.position.set(0, -0.02, 0.042);
        sheet1.rotation.x = 0.25;
        const sheet2 = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.082, 0.008), tpMat);
        sheet2.position.set(0.01, -0.032, 0.05);
        sheet2.rotation.set(0.32, 0.14, -0.1);
        tpGroup.add(sheet1, sheet2);
        tpGroup.visible = false;
        handGroup.add(tpGroup);
        this.kandyToiletPaperMesh = tpGroup;
      } else {
        this.kandyArmRUpper = upper;
        this.kandyArmRFore = fore;
        this.kandyRightHand = handGroup;

        // Handheld Electric Kettle attached cleanly to Kandy's right hand during Coffee Routine!
        const heldKettle = buildKettleMesh();
        heldKettle.name = 'Kandy_HeldKettle';
        heldKettle.scale.setScalar(0.92);
        heldKettle.position.set(-0.02, -0.09, 0.1);
        heldKettle.visible = false;
        handGroup.add(heldKettle);
        this.kandyHeldKettle = heldKettle;

        // Handheld Steaming Coffee Mug attached directly to Kandy's right hand for sipping!
        const heldMug = buildCoffeeMugMesh(0xd97706);
        heldMug.name = 'Kandy_HeldCoffeeMug';
        heldMug.position.set(-0.02, -0.045, 0.07);
        heldMug.rotation.y = Math.PI / 2;
        for (let s = 0; s < 2; s++) {
          const wisp = new THREE.Mesh(
            new THREE.SphereGeometry(0.022, 8, 8),
            new THREE.MeshBasicMaterial({
              color: 0xf8fafc,
              transparent: true,
              opacity: 0.28,
              depthWrite: false,
            })
          );
          wisp.position.set(0, 0.12 + s * 0.05, 0);
          heldMug.add(wisp);
          this.kandyMugSteamPuffs.push(wisp);
        }
        heldMug.visible = false;
        handGroup.add(heldMug);
        this.kandyHeldMug = heldMug;

        // Handheld Water Spray Bottle for Kandy gently squirting cheeky Milo!
        const sprayBottle = new THREE.Group();
        sprayBottle.name = 'Kandy_SprayBottle';
        const bottleMat = new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          roughness: 0.25,
          metalness: 0.08,
          transparent: true,
          opacity: 0.8,
        });
        const nozzleMat = stdMat(0xf8fafc, 0.45, 0.05);
        const triggerMat = stdMat(0xef4444, 0.4, 0.05);
        const bottleBody = new THREE.Mesh(
          new THREE.CylinderGeometry(0.032, 0.042, 0.145, 12),
          bottleMat
        );
        bottleBody.position.set(0, -0.02, 0.05);
        const bottleNeck = new THREE.Mesh(
          new THREE.CylinderGeometry(0.016, 0.024, 0.038, 10),
          nozzleMat
        );
        bottleNeck.position.set(0, 0.068, 0.05);
        const sprayerHead = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.032, 0.078), nozzleMat);
        sprayerHead.position.set(0, 0.095, 0.068);
        const nozzleTip = new THREE.Mesh(
          new THREE.CylinderGeometry(0.008, 0.011, 0.02, 8),
          triggerMat
        );
        nozzleTip.rotation.x = Math.PI / 2;
        nozzleTip.position.set(0, 0.095, 0.114);
        const triggerLever = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.042, 0.016), triggerMat);
        triggerLever.position.set(0, 0.066, 0.085);
        triggerLever.rotation.x = 0.28;
        sprayBottle.add(bottleBody, bottleNeck, sprayerHead, nozzleTip, triggerLever);
        sprayBottle.visible = false;
        handGroup.add(sprayBottle);
        this.kandyHeldSprayBottle = sprayBottle;

        // Sleek silver handheld Red Laser Pointer pen for playing with Raja!
        const laserPen = new THREE.Group();
        laserPen.name = 'Kandy_LaserPointer';
        const penBarrel = new THREE.Mesh(
          new THREE.CylinderGeometry(0.011, 0.011, 0.145, 10),
          stdMat(0xcbd5e1, 0.25, 0.72)
        );
        penBarrel.rotation.x = Math.PI / 2;
        penBarrel.position.set(0, -0.005, 0.07);
        const penBtn = new THREE.Mesh(
          new THREE.BoxGeometry(0.014, 0.01, 0.024),
          stdMat(0x1e293b, 0.5, 0.1)
        );
        penBtn.position.set(0, 0.008, 0.068);
        const penTip = new THREE.Mesh(
          new THREE.SphereGeometry(0.013, 8, 8),
          new THREE.MeshStandardMaterial({
            color: 0xff2244,
            emissive: 0xff1122,
            emissiveIntensity: 2.6,
            roughness: 0.15,
          })
        );
        penTip.position.set(0, -0.005, 0.148);
        const tipSocket = new THREE.Object3D();
        tipSocket.position.set(0, -0.005, 0.155);
        laserPen.add(penBarrel, penBtn, penTip, tipSocket);
        laserPen.visible = false;
        handGroup.add(laserPen);
        this.kandyHeldLaserPointer = laserPen;
        this.kandyLaserTipSocket = tipSocket;

        // Handheld Thor's Hammer (Mjölnir) attached to Kandy's right hand!
        const mjolnir = buildMjolnirHandheldMesh();
        mjolnir.visible = false;
        handGroup.add(mjolnir);
        this.kandyMjolnirGroup = mjolnir;
        const auraMesh = mjolnir.getObjectByName('MjolnirElectricAura') as THREE.Mesh | undefined;
        this.mjolnirAuraMat = (auraMesh?.material as THREE.MeshBasicMaterial) ?? null;
        this.mjolnirHeadSocket = mjolnir.getObjectByName('MjolnirHeadSocket') ?? null;
      }
    };
    buildArm(-1, 'k_armL');
    buildArm(1, 'k_armR');

    // Modest charcoal-navy boxer-short hem visible ONLY when jeans are pulled down on the loo (zero genitals!)
    const boxerMat = stdMat(0x1e293b, 0.85, 0.02);
    const boxerHem = new THREE.Mesh(new THREE.BoxGeometry(0.415, 0.15, 0.255), boxerMat);
    boxerHem.name = 'Kandy_ModestBoxerHem';
    boxerHem.position.set(0, -0.05, 0);
    boxerHem.visible = false;
    hips.add(boxerHem);
    this.kandyBareLegParts.push(boxerHem);

    // Articulated Legs (Thigh + Shin + Casual Trainer / Bare-Legs-Trousers-Down / Asgardian Boots)
    const buildLeg = (side: -1 | 1, namePrefix: string) => {
      const thigh = new THREE.Group();
      thigh.name = `${namePrefix}_thigh`;
      thigh.position.set(side * 0.11, -0.06, 0);
      hips.add(thigh);

      const thighMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.4, 0.17), jeansMat);
      thighMesh.position.set(0, -0.2, 0);
      thighMesh.castShadow = true;
      thigh.add(thighMesh);
      this.kandyJeansParts.push(thighMesh);

      // Bare skin-toned thigh (shown ONLY while trousers are pulled down on toilet!)
      const bareThigh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.39, 0.145), skinMat);
      bareThigh.name = `${namePrefix}_bareThigh`;
      bareThigh.position.set(0, -0.2, 0);
      bareThigh.castShadow = true;
      bareThigh.visible = false;
      thigh.add(bareThigh);
      this.kandyBareLegParts.push(bareThigh);

      const thorThigh = new THREE.Mesh(new THREE.BoxGeometry(0.172, 0.405, 0.182), thorArmorMat);
      thorThigh.position.set(0, -0.2, 0);
      thorThigh.visible = false;
      thigh.add(thorThigh);
      this.thorCostumeParts.push(thorThigh);

      const shin = new THREE.Group();
      shin.name = `${namePrefix}_shin`;
      shin.position.set(0, -0.4, 0);
      thigh.add(shin);

      const shinMesh = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.36, 0.155), jeansMat);
      shinMesh.position.set(0, -0.17, 0);
      shinMesh.castShadow = true;
      shin.add(shinMesh);
      this.kandyJeansParts.push(shinMesh);

      // Bare lower knee/calf + bunched denim trouser cuffs resting around ankles above shoes!
      const bareShin = new THREE.Mesh(new THREE.BoxGeometry(0.126, 0.24, 0.132), skinMat);
      bareShin.name = `${namePrefix}_bareShin`;
      bareShin.position.set(0, -0.115, 0);
      bareShin.castShadow = true;
      bareShin.visible = false;
      shin.add(bareShin);
      this.kandyBareLegParts.push(bareShin);

      const bunchedCuff = new THREE.Mesh(new THREE.BoxGeometry(0.178, 0.125, 0.188), jeansMat);
      bunchedCuff.name = `${namePrefix}_trousersAtAnkle`;
      bunchedCuff.position.set(0, -0.275, 0.005);
      bunchedCuff.castShadow = true;
      bunchedCuff.visible = false;
      shin.add(bunchedCuff);
      this.kandyBareLegParts.push(bunchedCuff);

      // Asgardian silver-trimmed armoured boot greave
      const thorBoot = new THREE.Mesh(new THREE.BoxGeometry(0.164, 0.38, 0.174), thorArmorMat);
      thorBoot.position.set(0, -0.18, 0);
      thorBoot.visible = false;
      const bootTrim = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.055, 0.18), thorSilverMat);
      bootTrim.position.set(0, -0.03, 0);
      thorBoot.add(bootTrim);
      shin.add(thorBoot);
      this.thorCostumeParts.push(thorBoot);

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

    // ---- GREEK GODDESS OF OLYMPUS COSTUME FOR QUEEN RANI (hidden until Goddess scene!) ----
    const chitonIvoryMat = new THREE.MeshStandardMaterial({
      color: 0xfffbeb,
      emissive: 0xfef3c7,
      emissiveIntensity: 0.16,
      roughness: 0.48,
      metalness: 0.06,
    });
    const olympusGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.42,
      roughness: 0.22,
      metalness: 0.82,
    });
    const silkShawlMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xfef08a,
      emissiveIntensity: 0.22,
      roughness: 0.35,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
    });

    const goddessBodyGroup = new THREE.Group();
    goddessBodyGroup.name = 'Rani_GreekGoddessBody';
    goddessBodyGroup.visible = false;

    // Flowing pleated ivory-white Greek chiton tunic draped elegantly over Rani's torso
    const chitonMain = new THREE.Mesh(new THREE.BoxGeometry(0.252, 0.218, 0.435), chitonIvoryMat);
    chitonMain.position.set(0, -0.008, -0.005);
    chitonMain.castShadow = true;
    goddessBodyGroup.add(chitonMain);

    // Sculpted side pleated drapery folds & golden Grecian hem trim
    for (const sx of [-1, 1]) {
      const drapeSkirt = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.165, 0.38), chitonIvoryMat);
      drapeSkirt.position.set(sx * 0.128, -0.068, -0.01);
      drapeSkirt.rotation.z = -sx * 0.16;
      const goldHem = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.02, 0.39), olympusGoldMat);
      goldHem.position.set(sx * 0.136, -0.145, -0.01);
      const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), olympusGoldMat);
      clasp.position.set(sx * 0.095, 0.105, 0.145);
      goddessBodyGroup.add(drapeSkirt, goldHem, clasp);
    }

    // Shimmering 24k gold diagonal Grecian sash + sculpted gold waist girdle
    const goldBelt = new THREE.Mesh(new THREE.BoxGeometry(0.264, 0.038, 0.052), olympusGoldMat);
    goldBelt.position.set(0, 0.01, 0.02);
    const goldSash = new THREE.Mesh(new THREE.BoxGeometry(0.262, 0.03, 0.34), olympusGoldMat);
    goldSash.position.set(0, 0.095, 0.01);
    goldSash.rotation.y = 0.28;
    const collarTrim = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.015, 8, 20), olympusGoldMat);
    collarTrim.rotation.x = Math.PI / 2 - 0.35;
    collarTrim.position.set(0, 0.07, 0.185);
    goddessBodyGroup.add(goldBelt, goldSash, collarTrim);

    // Billowing luminous ivory & gold Olympian silk cape/shawl trailing regally behind!
    const shawlPivot = new THREE.Group();
    shawlPivot.name = 'Rani_GoddessShawlPivot';
    shawlPivot.position.set(0, 0.105, 0.1);
    const shawlCloth = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.02, 0.56), silkShawlMat);
    shawlCloth.position.set(0, 0.02, -0.28);
    shawlCloth.rotation.x = 0.16;
    const shawlGoldEdge = new THREE.Mesh(new THREE.BoxGeometry(0.296, 0.022, 0.034), olympusGoldMat);
    shawlGoldEdge.position.set(0, -0.025, -0.55);
    shawlPivot.add(shawlCloth, shawlGoldEdge);
    goddessBodyGroup.add(shawlPivot);
    body.add(goddessBodyGroup);
    this.goddessShawlPivot = shawlPivot;
    this.goddessCostumeParts.push(goddessBodyGroup);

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
        ...(sparkleTex ? { map: sparkleTex } : {}),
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
    this.raniTiaraGroup = tiara;

    // ---- CARTOON TOASTED-CRISP CHARCOAL SOOT COSTUME FOR QUEEN RANI (when Super Milo lasers her!) ----
    const sootMat = new THREE.MeshStandardMaterial({
      color: 0x1a1817,
      roughness: 0.98,
      metalness: 0.02,
    });
    const sootAshMat = new THREE.MeshStandardMaterial({
      color: 0x2d2926,
      roughness: 0.95,
    });
    const crispBody = new THREE.Group();
    crispBody.name = 'Rani_ToastedCrispBody';
    crispBody.visible = false;
    const sootTorso = new THREE.Mesh(new THREE.BoxGeometry(0.244, 0.222, 0.464), sootMat);
    const sootChest = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 10), sootAshMat);
    sootChest.position.set(0, -0.01, 0.185);
    crispBody.add(sootTorso, sootChest);

    // 5 rising wispy cartoon soot smoke puffs drifting off crisp Rani's back & crown!
    const crispSmokeGeo = new THREE.SphereGeometry(0.055, 8, 8);
    for (let i = 0; i < 5; i++) {
      const puffMat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0x334155 : 0x64748b,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      });
      const puff = new THREE.Mesh(crispSmokeGeo, puffMat);
      puff.name = `Rani_CrispSmoke_${i}`;
      crispBody.add(puff);
      this.crispSmokePuffs.push(puff);
    }
    body.add(crispBody);
    this.toastedCrispParts.push(crispBody);

    const crispHead = new THREE.Group();
    crispHead.name = 'Rani_ToastedCrispHead';
    crispHead.visible = false;
    // Slightly enlarged matte charcoal head shell leaving ONLY her wide shocked pale green eyes gleaming!
    const sootCranium = new THREE.Mesh(new THREE.BoxGeometry(0.228, 0.206, 0.194), sootMat);
    sootCranium.position.set(0, 0.07, 0.044);
    const sootSnout = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.068, 0.056), sootAshMat);
    sootSnout.position.set(0, 0.028, 0.156);
    const sootEarGeo = new THREE.ConeGeometry(0.054, 0.112, 4);
    const sootEarL = new THREE.Mesh(sootEarGeo, sootMat);
    sootEarL.position.set(0.072, 0.2, 0.04);
    sootEarL.rotation.z = -0.18;
    const sootEarR = new THREE.Mesh(sootEarGeo, sootMat);
    sootEarR.position.set(-0.072, 0.2, 0.04);
    sootEarR.rotation.z = 0.18;
    crispHead.add(sootCranium, sootSnout, sootEarL, sootEarR);
    head.add(crispHead);
    this.toastedCrispParts.push(crispHead);

    // ---- GOLDEN OLIVE-LEAF LAUREL WREATH CROWN & RADIANT OLYMPUS HALO (hidden until Goddess scene!) ----
    const goddessCrownGroup = new THREE.Group();
    goddessCrownGroup.name = 'Rani_GreekGoddessCrown';
    goddessCrownGroup.visible = false;

    const laurelBand = new THREE.Mesh(
      new THREE.TorusGeometry(0.118, 0.012, 8, 24),
      olympusGoldMat
    );
    laurelBand.rotation.x = Math.PI / 2 - 0.14;
    laurelBand.position.set(0, 0.165, 0.055);
    goddessCrownGroup.add(laurelBand);

    // 12 Sculpted 24k Gold Olive Laurel Leaves flaring gracefully around Rani's brow!
    for (let i = 0; i < 12; i++) {
      const side = i < 6 ? -1 : 1;
      const idx = i % 6;
      const ang = (idx / 5) * Math.PI * 0.78 - Math.PI * 0.12;
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), olympusGoldMat);
      leaf.scale.set(0.55, 1.45, 0.35);
      leaf.position.set(
        side * Math.cos(ang * 0.65) * 0.122,
        0.18 + idx * 0.012,
        0.055 + Math.sin(ang) * 0.105
      );
      leaf.rotation.z = -side * (0.45 + idx * 0.08);
      leaf.rotation.y = side * 0.35;
      goddessCrownGroup.add(leaf);
    }

    // Luminous golden Olympus sunburst halo behind Goddess Rani's head!
    const sunburstHalo = new THREE.Mesh(
      new THREE.TorusGeometry(0.19, 0.014, 10, 32),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    sunburstHalo.position.set(0, 0.16, -0.05);
    goddessCrownGroup.add(sunburstHalo);
    this.goddessHaloRing = sunburstHalo;

    head.add(goddessCrownGroup);
    this.goddessCostumeParts.push(goddessCrownGroup);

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
    ring.name = `${this.characterId}_NormalHaloRing`;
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
    const glintTex = getSparkleTexture();
    const glintMat = new THREE.SpriteMaterial({
      ...(glintTex ? { map: glintTex } : {}),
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

    // Billie's Fast-Spinning Glowing Police Red & Blue Halo (active when alerted to the Ginger Intruder!)
    if (this.characterId === 'billie') {
      const policeGroup = new THREE.Group();
      policeGroup.name = 'Billie_PoliceHalo';
      policeGroup.visible = false;

      const blueMat = new THREE.MeshStandardMaterial({
        color: 0x3b82f6,
        emissive: 0x2563eb,
        emissiveIntensity: 2.4,
        metalness: 0.25,
        roughness: 0.15,
      });
      const redMat = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xdc2626,
        emissiveIntensity: 2.4,
        metalness: 0.25,
        roughness: 0.15,
      });
      const blueAuraMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const redAuraMat = new THREE.MeshBasicMaterial({
        color: 0xf87171,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const halfGeo = new THREE.TorusGeometry(0.098, 0.0185, 10, 20, Math.PI);
      const halfAuraGeo = new THREE.TorusGeometry(0.098, 0.034, 8, 20, Math.PI);

      const blueArc = new THREE.Mesh(halfGeo, blueMat);
      blueArc.rotation.x = Math.PI / 2;
      const blueAura = new THREE.Mesh(halfAuraGeo, blueAuraMat);
      blueAura.rotation.x = Math.PI / 2;

      const redArc = new THREE.Mesh(halfGeo, redMat);
      redArc.rotation.x = Math.PI / 2;
      redArc.rotation.z = Math.PI;
      const redAura = new THREE.Mesh(halfAuraGeo, redAuraMat);
      redAura.rotation.x = Math.PI / 2;
      redAura.rotation.z = Math.PI;

      // Bright opposing beacon orbs at each semicircle apex so high-speed spin pops visually!
      const orbGeo = new THREE.SphereGeometry(0.025, 10, 10);
      const blueOrb = new THREE.Mesh(orbGeo, blueMat);
      blueOrb.position.set(0, 0.012, 0.098);
      const redOrb = new THREE.Mesh(orbGeo, redMat);
      redOrb.position.set(0, 0.012, -0.098);

      // Police strobe illumination is handled by DollhouseScene's always-visible pooled VFX light (zero shader recompiles!)
      policeGroup.add(blueArc, blueAura, redArc, redAura, blueOrb, redOrb);
      group.add(policeGroup);

      this.policeHaloGroup = policeGroup;
      this.policeBlueMat = blueMat;
      this.policeRedMat = redMat;
      this.policeBlueAuraMat = blueAuraMat;
      this.policeRedAuraMat = redAuraMat;
    }

    this.haloGroup = group;
    this.haloNormalRing = ring;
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

    // ---- FLASH SPEEDSTER HERO COSTUME FOR RAJA (hidden until Lightning Zoomies scene!) ----
    const speedRedMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.25,
      roughness: 0.34,
      metalness: 0.22,
    });
    const speedGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.68,
      roughness: 0.2,
      metalness: 0.72,
    });
    const speedGoggleMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.85,
    });

    const speedBodyGroup = new THREE.Group();
    speedBodyGroup.name = 'Raja_SpeedsterBody';
    speedBodyGroup.visible = false;
    const speedSuit = new THREE.Mesh(new THREE.BoxGeometry(0.222, 0.205, 0.42), speedRedMat);
    speedSuit.position.set(0, 0.002, 0.005);
    speedBodyGroup.add(speedSuit);
    // Golden racing lightning trim along both flanks + chest lightning bolt crest!
    for (const sx of [-1, 1]) {
      const boltStripe = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.032, 0.36), speedGoldMat);
      boltStripe.position.set(sx * 0.114, 0.015, 0.0);
      boltStripe.rotation.x = 0.08;
      speedBodyGroup.add(boltStripe);
    }
    const chestCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), speedGoldMat);
    chestCrest.scale.set(0.9, 1.35, 0.32);
    chestCrest.position.set(0, 0.005, 0.228);
    const speedBelt = new THREE.Mesh(new THREE.BoxGeometry(0.232, 0.032, 0.045), speedGoldMat);
    speedBelt.position.set(0, 0.01, -0.02);
    speedBodyGroup.add(chestCrest, speedBelt);
    body.add(speedBodyGroup);
    this.speedsterCostumeParts.push(speedBodyGroup);

    // Head
    const head = new THREE.Group();
    head.name = 'rj_head';
    head.position.set(0, 0.1, 0.25);
    body.add(head);

    // Golden Flash ear-wings & amber aerodynamic speed goggles on Raja's head!
    const speedHeadGroup = new THREE.Group();
    speedHeadGroup.name = 'Raja_SpeedsterHead';
    speedHeadGroup.visible = false;
    const goggleStrap = new THREE.Mesh(new THREE.BoxGeometry(0.214, 0.044, 0.065), speedRedMat);
    goggleStrap.position.set(0, 0.092, 0.128);
    const goggleVisor = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.042, 0.024), speedGoggleMat);
    goggleVisor.position.set(0, 0.092, 0.168);
    speedHeadGroup.add(goggleStrap, goggleVisor);
    for (const sx of [-1, 1]) {
      const earWing = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.115, 4), speedGoldMat);
      earWing.position.set(sx * 0.125, 0.145, 0.04);
      earWing.rotation.z = -sx * 0.78;
      earWing.rotation.x = -0.35;
      speedHeadGroup.add(earWing);
    }
    head.add(speedHeadGroup);
    this.speedsterCostumeParts.push(speedHeadGroup);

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
   * Cheeky Neighbourhood Ginger Intruder Cat — Warm marmalade-orange tabby (#e57a25)
   * with deep russet mackerel stripes (#9a3412), creamy-white chest/muzzle/paws,
   * mischievous bright green eyes, & striped ginger tail (NO angel halo or crown!).
   */
  private buildGingerIntruderProcedural(): {
    mesh: THREE.Group;
    clips: Record<RigClipName, THREE.AnimationClip>;
  } {
    const gingerMat = stdMat(0xe57a25, 0.84);
    const stripeMat = stdMat(0x9a3412, 0.86);
    const creamMat = stdMat(0xfef3c7, 0.88);
    const eyeMat = stdMat(0x4ade80, 0.18);
    const pupilMat = stdMat(0x141414, 0.1);
    const noseMat = stdMat(0xfb7185, 0.55);

    const cat = new THREE.Group();
    cat.name = 'ginger_root';

    const body = new THREE.Group();
    body.name = 'gn_body';
    body.position.set(0, 0.25, 0);
    cat.add(body);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.195, 0.46), gingerMat);
    torso.castShadow = true;
    body.add(torso);

    const belly = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.055, 0.36), creamMat);
    belly.position.set(0, -0.085, 0.01);
    body.add(belly);

    const chestBib = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.12, 0.06), creamMat);
    chestBib.position.set(0, -0.02, 0.215);
    body.add(chestBib);

    // Rich marmalade russet tabby stripes along back and flanks
    for (const sz of [-0.14, -0.04, 0.06, 0.14]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.052, 0.035), stripeMat);
      stripe.position.set(0, 0.075, sz);
      body.add(stripe);
    }

    const head = new THREE.Group();
    head.name = 'gn_head';
    head.position.set(0, 0.1, 0.25);
    body.add(head);

    const cranium = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.2), gingerMat);
    cranium.position.set(0, 0.07, 0.05);
    cranium.castShadow = true;
    head.add(cranium);

    const browStripe = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.036, 0.022), stripeMat);
    browStripe.position.set(0, 0.125, 0.148);
    head.add(browStripe);

    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.062, 0.055), creamMat);
    muzzle.position.set(0, 0.03, 0.155);
    head.add(muzzle);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 8), noseMat);
    nose.position.set(0, 0.046, 0.185);
    head.add(nose);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.027, 10, 10), eyeMat);
      eye.position.set(side * 0.05, 0.088, 0.145);
      head.add(eye);
      const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.034, 0.012), pupilMat);
      pupil.position.set(side * 0.05, 0.088, 0.169);
      head.add(pupil);
    }

    const earGeo = new THREE.ConeGeometry(0.046, 0.118, 4);
    const earL = new THREE.Mesh(earGeo, gingerMat);
    earL.position.set(0.068, 0.21, 0.04);
    earL.rotation.z = -0.14;
    const earR = new THREE.Mesh(earGeo, gingerMat);
    earR.position.set(-0.068, 0.21, 0.04);
    earR.rotation.z = 0.14;
    head.add(earL, earR);

    const buildLeg = (name: string, x: number, z: number) => {
      const leg = new THREE.Group();
      leg.name = name;
      leg.position.set(x, -0.05, z);
      body.add(leg);
      const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.033, 0.027, 0.185, 8), gingerMat);
      limb.position.set(0, -0.09, 0);
      limb.castShadow = true;
      leg.add(limb);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.033, 8, 8), creamMat);
      paw.scale.set(1, 0.65, 1.25);
      paw.position.set(0, -0.185, 0.012);
      leg.add(paw);
    };
    buildLeg('gn_legFL', 0.072, 0.16);
    buildLeg('gn_legFR', -0.072, 0.16);
    buildLeg('gn_legBL', 0.072, -0.16);
    buildLeg('gn_legBR', -0.072, -0.16);

    const tail1 = new THREE.Group();
    tail1.name = 'gn_tail1';
    tail1.position.set(0, 0.04, -0.22);
    body.add(tail1);
    const tMesh1 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.036, 0.19, 8), gingerMat);
    tMesh1.position.set(0, 0.09, -0.03);
    tMesh1.rotation.x = -0.35;
    tail1.add(tMesh1);

    const tail2 = new THREE.Group();
    tail2.name = 'gn_tail2';
    tail2.position.set(0, 0.17, -0.06);
    tail1.add(tail2);
    const tMesh2 = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.19, 8), stripeMat);
    tMesh2.position.set(0, 0.09, -0.02);
    tMesh2.rotation.x = -0.2;
    tail2.add(tMesh2);

    return { mesh: cat, clips: this.buildQuadrupedClips('gn', 0.25, 0.25) };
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

    // ---- SUPREME SECURITY COMMANDER COSTUME FOR BILLIE (hidden until Security Commander scene!) ----
    const cmdNavyMat = new THREE.MeshStandardMaterial({
      color: 0x1e3a8a,
      emissive: 0x0f172a,
      emissiveIntensity: 0.28,
      roughness: 0.36,
      metalness: 0.42,
    });
    const cmdGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.45,
      roughness: 0.22,
      metalness: 0.8,
    });
    const cmdCyanMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.88,
    });
    this.billieVisorMat = cmdCyanMat;

    const cmdBodyGroup = new THREE.Group();
    cmdBodyGroup.name = 'Billie_CommanderBody';
    cmdBodyGroup.visible = false;
    const tactVest = new THREE.Mesh(new THREE.BoxGeometry(0.292, 0.242, 0.43), cmdNavyMat);
    tactVest.position.set(0, 0.005, 0.005);
    tactVest.castShadow = true;
    cmdBodyGroup.add(tactVest);
    // Golden Commander shoulder epaulettes + chest shield star + tactical gold trim!
    for (const sx of [-1, 1]) {
      const epaulette = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.028, 0.11), cmdGoldMat);
      epaulette.position.set(sx * 0.135, 0.125, 0.12);
      cmdBodyGroup.add(epaulette);
    }
    const chestStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), cmdGoldMat);
    chestStar.scale.set(1.0, 1.0, 0.34);
    chestStar.position.set(0, 0.01, 0.238);
    const chestGlow = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.01, 8, 18), cmdCyanMat);
    chestGlow.position.set(0, 0.01, 0.232);
    cmdBodyGroup.add(chestStar, chestGlow);

    // Royal-blue & gold fluttering Commander Cape!
    const billieCapePivot = new THREE.Group();
    billieCapePivot.name = 'Billie_CommanderCapePivot';
    billieCapePivot.position.set(0, 0.125, 0.12);
    const billieCape = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.02, 0.56), cmdNavyMat);
    billieCape.position.set(0, 0.015, -0.28);
    billieCape.rotation.x = 0.14;
    const billieCapeTrim = new THREE.Mesh(new THREE.BoxGeometry(0.316, 0.024, 0.036), cmdGoldMat);
    billieCapeTrim.position.set(0, -0.024, -0.55);
    billieCapePivot.add(billieCape, billieCapeTrim);
    cmdBodyGroup.add(billieCapePivot);
    body.add(cmdBodyGroup);
    this.billieCapePivot = billieCapePivot;
    this.commanderCostumeParts.push(cmdBodyGroup);

    // Broad jowly tomcat head
    const head = new THREE.Group();
    head.name = 'b_head';
    head.position.set(0, 0.11, 0.25);
    body.add(head);

    // Futuristic glowing cyan holographic Security Visor + gold crest across Billie's brow!
    const cmdHeadGroup = new THREE.Group();
    cmdHeadGroup.name = 'Billie_CommanderHead';
    cmdHeadGroup.visible = false;
    const visorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.254, 0.056, 0.06), cmdNavyMat);
    visorFrame.position.set(0, 0.098, 0.128);
    const visorLens = new THREE.Mesh(new THREE.BoxGeometry(0.225, 0.044, 0.026), cmdCyanMat);
    visorLens.position.set(0, 0.098, 0.172);
    const visorCrest = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.068, 4), cmdGoldMat);
    visorCrest.position.set(0, 0.155, 0.148);
    cmdHeadGroup.add(visorFrame, visorLens, visorCrest);
    head.add(cmdHeadGroup);
    this.commanderCostumeParts.push(cmdHeadGroup);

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

    // ---- SUPER MILO HERO COSTUME (fluttering crimson cape + royal-blue crest tunic + hero mask!) ----
    const superBlueMat = new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      emissive: 0x1e3a8a,
      emissiveIntensity: 0.25,
      roughness: 0.36,
      metalness: 0.22,
    });
    const superRedMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x991b1b,
      emissiveIntensity: 0.28,
      roughness: 0.42,
      side: THREE.DoubleSide,
    });
    const superGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.52,
      roughness: 0.22,
      metalness: 0.78,
    });

    const superBodyGroup = new THREE.Group();
    superBodyGroup.name = 'Milo_SuperdogBody';
    superBodyGroup.visible = false;
    const superTunic = new THREE.Mesh(new THREE.BoxGeometry(0.194, 0.168, 0.32), superBlueMat);
    superTunic.position.set(0, 0.004, -0.005);
    superTunic.castShadow = true;
    const superBelt = new THREE.Mesh(new THREE.BoxGeometry(0.204, 0.03, 0.044), superGoldMat);
    superBelt.position.set(0, 0.005, -0.02);
    const superCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), superGoldMat);
    superCrest.scale.set(1.15, 1.0, 0.28);
    superCrest.position.set(0, 0.055, 0.168);
    const superMedallion = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), superGoldMat);
    superMedallion.position.set(0, 0.088, 0.14);
    superBodyGroup.add(superTunic, superBelt, superCrest, superMedallion);

    // Heroic fluttering bright-crimson Superdog Cape!
    const miloCapePivot = new THREE.Group();
    miloCapePivot.name = 'Milo_SuperdogCapePivot';
    miloCapePivot.position.set(0, 0.088, 0.1);
    const miloCape = new THREE.Mesh(new THREE.BoxGeometry(0.245, 0.018, 0.48), superRedMat);
    miloCape.position.set(0, 0.02, -0.24);
    miloCape.rotation.x = 0.12;
    const miloCapeTrim = new THREE.Mesh(new THREE.BoxGeometry(0.252, 0.02, 0.032), superGoldMat);
    miloCapeTrim.position.set(0, -0.012, -0.47);
    miloCapePivot.add(miloCape, miloCapeTrim);
    superBodyGroup.add(miloCapePivot);
    body.add(superBodyGroup);
    this.miloCapePivot = miloCapePivot;
    this.superdogCostumeParts.push(superBodyGroup);

    // Chihuahua apple-dome head
    const head = new THREE.Group();
    head.name = 'm_head';
    head.position.set(0, 0.095, 0.19);
    body.add(head);

    // Sleek crimson Super Milo hero domino eye-mask & golden brow emblem (keeps huge radar ears proud!)
    const superHeadGroup = new THREE.Group();
    superHeadGroup.name = 'Milo_SuperdogHead';
    superHeadGroup.visible = false;
    const maskBand = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.036, 0.042), superRedMat);
    maskBand.position.set(0, 0.088, 0.106);
    const browStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.02, 0), superGoldMat);
    browStar.position.set(0, 0.126, 0.118);
    superHeadGroup.add(maskBand, browStar);
    head.add(superHeadGroup);
    this.superdogCostumeParts.push(superHeadGroup);

    // Milo laser-eye sockets + blazing crimson glow lenses for Super Milo heat-vision finale!
    const eyeSocketL = new THREE.Object3D();
    eyeSocketL.position.set(0.046, 0.082, 0.138);
    const eyeSocketR = new THREE.Object3D();
    eyeSocketR.position.set(-0.046, 0.082, 0.138);
    head.add(eyeSocketL, eyeSocketR);
    this.miloEyeSocketL = eyeSocketL;
    this.miloEyeSocketR = eyeSocketR;

    const laserGlowGroup = new THREE.Group();
    laserGlowGroup.name = 'Milo_LaserEyeGlow';
    laserGlowGroup.visible = false;
    const laserMat = new THREE.MeshBasicMaterial({ color: 0xff1e42 });
    const laserCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff1f2 });
    for (const sx of [-1, 1]) {
      const glow = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), laserMat);
      glow.position.set(sx * 0.046, 0.082, 0.128);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), laserCoreMat);
      core.position.set(sx * 0.046, 0.082, 0.145);
      laserGlowGroup.add(glow, core);
    }
    head.add(laserGlowGroup);
    this.miloLaserEyeGlow = laserGlowGroup;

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

  playClip(next: RigClipName, fadeDuration = 0.22): boolean {
    if (next === this.currentClip) return false;
    const prevAction = this.actions.get(this.currentClip);
    const nextAction = this.actions.get(next);
    if (!nextAction) return false;

    nextAction.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    if (prevAction) {
      if (fadeDuration <= 0) {
        prevAction.stop();
      } else {
        prevAction.crossFadeTo(nextAction, fadeDuration, false);
      }
    }
    this.currentClip = next;
    return true;
  }

  syncAndUpdate(
    dt: number,
    position: { x: number; y: number; z: number },
    yaw: number,
    state: AgentActivityState,
    speed: number,
    playBoost = false,
    leapHeight = 0,
    leapProgress = -1,
    stepOverProgress = -1,
    instantSnap = false
  ): void {
    this.root.position.set(position.x, position.y + leapHeight, position.z);
    this.root.rotation.y = yaw;

    const desiredClip = this.mapActivityToClip(state);
    this.elapsed += dt;
    const isMoving =
      (state === 'walking' || state === 'climbing_up' || state === 'climbing_down') &&
      speed > 0.05;
    const glbActive = this.isGlbPilotActive;

    // Shared smoking cycle state & 3D smoke rings (runs for BOTH Classic & 3D GLB Kandy!)
    let smokePhase = 0;
    let smokeLiftAmt = 0;
    let smokeInhaling = false;
    if (this.characterId === 'kandy' && this.isSmoking) {
      const CYCLE = 3.1;
      this.smokeCycleTimer += dt;
      if (this.smokeCycleTimer >= CYCLE) {
        this.smokeCycleTimer -= CYCLE;
        this.exhaledInCycle = false;
      }
      const phase = this.smokeCycleTimer / CYCLE;
      smokePhase = phase;
      const smooth = (t: number) => t * t * (3 - 2 * t);
      if (phase < 0.24) {
        smokeLiftAmt = smooth(phase / 0.24);
      } else if (phase < 0.42) {
        smokeLiftAmt = 1;
        smokeInhaling = true;
      } else if (phase < 0.66) {
        smokeLiftAmt = 1 - smooth((phase - 0.42) / 0.24);
      }
      if (phase >= 0.47 && !this.exhaledInCycle) {
        this.exhaledInCycle = true;
        this.smokeRingCount++;
        if (this.smokeRingCount % 3 !== 2) {
          this.spawnSmokeRing(0);
          if (this.smokeRingCount % 3 === 1) {
            this.spawnSmokeRing(0.18);
          }
        }
        this.onSmokeExhale?.();
      }
    }

    // Update any active floating 3D smoke rings (mounted on this.root so they float cleanly for GLB Kandy too!)
    for (const ring of this.smokeRings) {
      if (!ring.active) continue;
      ring.age += dt;
      if (ring.age < 0) {
        ring.mesh.visible = false;
        continue;
      }
      const t = ring.age / ring.maxAge;
      if (t >= 1) {
        ring.active = false;
        ring.mesh.visible = false;
        continue;
      }
      ring.mesh.visible = true;
      ring.mesh.position.set(
        ring.origin.x + ring.vel.x * ring.age + Math.sin(ring.age * 3.1) * 0.018,
        ring.origin.y + ring.vel.y * ring.age,
        ring.origin.z + ring.vel.z * ring.age
      );
      const scale = 0.72 + t * 2.95;
      ring.mesh.scale.set(scale, scale, 0.75 + t * 0.65);
      ring.mesh.rotation.x = -0.35 - t * 0.48;
      ring.mat.opacity = Math.sin(Math.min(1, t) * Math.PI) * 0.56 * (1 - t * 0.35);
    }

    // Shared action elapsed timers & Mjölnir raise blend (read by BOTH Classic & GLB adapters!)
    if (this.characterId === 'kandy') {
      if (this.scenePose === 'none' && this.mjolnirMode === 'none' && this.kandyAction !== 'none') {
        this.kandyActionElapsed += dt;
      }
      const targetRaise = this.mjolnirMode === 'raise' ? 1 : 0;
      const raiseK = instantSnap ? 1 : 1 - Math.exp(-9 * dt);
      this.mjolnirRaiseBlend += (targetRaise - this.mjolnirRaiseBlend) * raiseK;
    } else if (this.characterId === 'milo') {
      if (this.scenePose === 'none' && this.miloAction !== 'none') {
        this.miloActionElapsed += dt;
      }
    } else if (
      (this.characterId === 'raja' || this.characterId === 'rani' || this.characterId === 'billie') &&
      this.scenePose === 'none' &&
      this.catAction !== 'none'
    ) {
      this.catActionElapsed += dt;
    }

    // Smooth Set Scene Scale Interpolation (e.g. Goddess Rani doubling cleanly to 2.0x!)
    const scaleK = instantSnap ? 1 : 1 - Math.exp(-5.5 * dt);
    this.currentScale += (this.targetScale - this.currentScale) * scaleK;
    if (Math.abs(this.currentScale - this.targetScale) < 0.004) {
      this.currentScale = this.targetScale;
    }
    this.rigContainer.scale.setScalar(this.currentScale);
    this.headSocket.position.y = this.baseHeadY * this.currentScale;

    if (glbActive) {
      // Skip hidden Classic AnimationMixer & ~750 lines of procedural Classic bone updates!
      this.currentClip = desiredClip;
      if (this.haloGroup) {
        const targetSpinRate =
          this.characterId === 'billie' && this.isSecurityMode
            ? 22.0
            : isMoving
              ? playBoost
                ? 8.4
                : 2.6
              : 0;
        const spinSmooth = instantSnap
          ? 1
          : 1 - Math.exp(-(this.isSecurityMode ? 14.0 : 5.5) * dt);
        this.haloSpinRate += (targetSpinRate - this.haloSpinRate) * spinSmooth;
      }
    } else {
      const clipChanged = this.playClip(desiredClip, instantSnap ? 0 : 0.22);

      const activeAction = this.actions.get(this.currentClip);
      if (activeAction && (desiredClip === 'walk' || desiredClip === 'climb')) {
        activeAction.timeScale = THREE.MathUtils.clamp(speed * 0.82, 0.6, 2.45);
      } else if (activeAction) {
        activeAction.timeScale = 1;
      }

      this.mixer.update(instantSnap && clipChanged ? Math.max(dt, 0.016) : dt);

      // Energetic airborne bounding arc pose during zoomie leaps & safe flat-floor cat hop-overs!
      if (leapProgress >= 0 && this.scenePose === 'none' && this.quadBody) {
        const pitch = -Math.cos(leapProgress * Math.PI) * 0.34;
        const spread = Math.sin(leapProgress * Math.PI);
        this.quadBody.rotation.x += pitch;
        if (this.quadLegFL) this.quadLegFL.rotation.x = -0.78 * spread;
        if (this.quadLegFR) this.quadLegFR.rotation.x = -0.66 * spread;
        if (this.quadLegBL) this.quadLegBL.rotation.x = 0.72 * spread;
        if (this.quadLegBR) this.quadLegBR.rotation.x = 0.62 * spread;
      }

      // Kandy graceful raised-knee high stride when stepping cleanly over a cat or Milo!
      if (stepOverProgress >= 0 && this.scenePose === 'none' && this.kandyLegRThigh && this.kandyLegRShin) {
        const stepLift = Math.sin(stepOverProgress * Math.PI);
        this.kandyLegRThigh.rotation.x = -0.82 * stepLift;
        this.kandyLegRShin.rotation.x = 0.72 * stepLift;
        if (this.kandyLegLThigh) this.kandyLegLThigh.rotation.x = 0.28 * stepLift;
        if (this.kandyTorso) this.kandyTorso.rotation.x += 0.14 * stepLift;
        if (this.kandyHips) this.kandyHips.position.y += 0.04 * stepLift;
      }

    // 1. Raja & Billie: calm floating gold halo when idle; glows & spins while moving;
    //    Billie's halo transforms into a blazing fast-spinning Police Red & Blue Halo in Security Mode!
    if (this.haloGroup && this.haloMat && this.haloAuraMesh && this.haloAuraMat) {
      const policeActive =
        this.characterId === 'billie' && this.isSecurityMode && this.policeHaloGroup !== null;

      if (this.policeHaloGroup) {
        this.policeHaloGroup.visible = policeActive;
      }
      if (this.haloNormalRing) {
        this.haloNormalRing.visible = !policeActive;
      }
      this.haloAuraMesh.visible = !policeActive;

      if (policeActive) {
        const fastSmooth = 1 - Math.exp(-14.0 * dt);
        this.haloGlowAmount += (1.8 - this.haloGlowAmount) * fastSmooth;
        this.haloSpinRate += (22.0 - this.haloSpinRate) * fastSmooth;
        this.haloSpinAngle += this.haloSpinRate * dt;

        this.haloGroup.position.y =
          this.haloBaseY + 0.022 + Math.sin(this.elapsed * 16.0) * 0.012;
        this.haloGroup.rotation.set(
          Math.sin(this.elapsed * 12.0) * 0.1,
          this.haloSpinAngle,
          Math.cos(this.elapsed * 12.0) * 0.1
        );

        // Rapid alternating red/blue police strobe pulse + live PointLight glow!
        const blueHot = Math.sin(this.elapsed * 24.0) >= 0;
        if (this.policeBlueMat && this.policeRedMat) {
          this.policeBlueMat.emissiveIntensity = blueHot ? 3.5 : 1.15;
          this.policeRedMat.emissiveIntensity = blueHot ? 1.15 : 3.5;
        }
        if (this.policeBlueAuraMat && this.policeRedAuraMat) {
          this.policeBlueAuraMat.opacity = blueHot ? 0.68 : 0.22;
          this.policeRedAuraMat.opacity = blueHot ? 0.22 : 0.68;
        }
        if (this.haloGlintSprite) {
          this.haloGlintSprite.visible = false;
        }
      } else {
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

    // Reset Kandy's head on clips that don't keyframe k_head ('sit', 'walk', 'climb')
    // so smoking exhales or Thor upward gazes NEVER accumulate or leave his head tilted back!
    if (
      this.kandyHead &&
      (this.currentClip === 'sit' || this.currentClip === 'walk' || this.currentClip === 'climb')
    ) {
      this.kandyHead.rotation.set(0, 0, 0);
    }

    // 3. Classic Kandy Animated Smoking Arm (uses shared smokePhase/smokeLiftAmt computed above!)
    if (this.smokingGroup && this.kandyArmRUpper && this.kandyArmRFore) {
      this.smokingGroup.visible = this.isSmoking;
      if (this.isSmoking) {
        const phase = smokePhase;
        const liftAmt = smokeLiftAmt;
        const inhaling = smokeInhaling;

        // Interpolate right shoulder & elbow cleanly from relaxed rest to mouth!
        const restUpperX = state === 'sitting' ? -0.35 : -0.18;
        const restUpperZ = -0.12;
        const restForeX = state === 'sitting' ? -0.55 : -0.32;

        const mouthUpperX = -1.36;
        const mouthUpperY = -0.34;
        const mouthUpperZ = 0.24;
        const mouthForeX = -1.32;
        const mouthForeZ = 0.26;

        this.kandyArmRUpper.rotation.set(
          THREE.MathUtils.lerp(restUpperX, mouthUpperX, liftAmt),
          THREE.MathUtils.lerp(0, mouthUpperY, liftAmt),
          THREE.MathUtils.lerp(restUpperZ, mouthUpperZ, liftAmt)
        );
        this.kandyArmRFore.rotation.set(
          THREE.MathUtils.lerp(restForeX, mouthForeX, liftAmt),
          0,
          THREE.MathUtils.lerp(0, mouthForeZ, liftAmt)
        );

        // Ember flares bright orange while taking a drag!
        if (this.cigaretteEmberMat) {
          this.cigaretteEmberMat.emissiveIntensity = inhaling
            ? 4.4 + Math.sin(this.elapsed * 18) * 0.45
            : 1.85;
        }

        // Subtle head tilt back while exhaling smoke rings (absolute assignment — returns smoothly to 0!)
        if (this.kandyHead) {
          if (phase >= 0.45 && phase <= 0.78) {
            const exT = Math.sin(((phase - 0.45) / 0.33) * Math.PI);
            this.kandyHead.rotation.x = -exT * 0.16;
          } else {
            this.kandyHead.rotation.x = 0;
          }
        }

        // Continuous wispy ember smoke puffs rising from the lit cigarette tip
        for (let i = 0; i < this.smokePuffs.length; i++) {
          const puff = this.smokePuffs[i];
          const pPhase = (this.elapsed * 0.62 + i / this.smokePuffs.length) % 1;
          puff.position.set(
            Math.sin(this.elapsed * 2.4 + i * 2) * 0.025 * pPhase,
            0.02 + pPhase * 0.24,
            0.09 + Math.cos(this.elapsed * 1.8 + i) * 0.02 * pPhase
          );
          puff.scale.setScalar(0.55 + pPhase * 1.45);
          (puff.material as THREE.MeshBasicMaterial).opacity = Math.sin(pPhase * Math.PI) * 0.36;
        }
      }
    }

    // 3b. Classic Kandy Toilet, Hand-Wash, Kettle-Fill, Coffee-Sip & Sprint Animations!
    if (this.characterId === 'kandy' && this.scenePose === 'none' && this.mjolnirMode === 'none') {
      if (this.kandyToiletPaperMesh) {
        this.kandyToiletPaperMesh.visible = this.kandyAction === 'toilet_wipe';
      }
      if (this.kandyHeldKettle) {
        this.kandyHeldKettle.visible = this.carriedItem === 'kettle';
      }
      if (this.kandyHeldSprayBottle) {
        this.kandyHeldSprayBottle.visible =
          this.carriedItem === 'spray_bottle' || this.kandyAction === 'spray_bottle';
      }
      if (this.kandyHeldLaserPointer) {
        this.kandyHeldLaserPointer.visible =
          this.carriedItem === 'laser_pointer' || this.kandyAction === 'laser_pointer';
      }
      if (this.kandyHeldMug) {
        this.kandyHeldMug.visible = this.carriedItem === 'coffee_mug';
        if (this.kandyHeldMug.visible) {
          for (let i = 0; i < this.kandyMugSteamPuffs.length; i++) {
            const p = this.kandyMugSteamPuffs[i];
            const phase = (this.elapsed * 0.72 + i * 0.5) % 1;
            p.position.set(Math.sin(this.elapsed * 2.5 + i) * 0.015, 0.1 + phase * 0.15, 0);
            p.scale.setScalar(0.5 + phase * 1.1);
            (p.material as THREE.MeshBasicMaterial).opacity = Math.sin(phase * Math.PI) * 0.34;
          }
        }
      }

      if (
        this.kandyArmLUpper &&
        this.kandyArmLFore &&
        this.kandyArmRUpper &&
        this.kandyArmRFore &&
        !this.isSmoking
      ) {
        const t = this.kandyActionElapsed;
        if (this.kandyAction === 'pull_trousers_down' || this.kandyAction === 'pull_trousers_up') {
          const prog = Math.min(1, t / 0.78);
          const dirWave = this.kandyAction === 'pull_trousers_down' ? prog : 1 - prog;
          if (this.kandyTorso) this.kandyTorso.rotation.x = 0.16 + dirWave * 0.24;
          this.kandyArmLUpper.rotation.set(-0.35 - dirWave * 0.45, 0, -0.14);
          this.kandyArmRUpper.rotation.set(-0.35 - dirWave * 0.45, 0, 0.14);
          this.kandyArmLFore.rotation.set(-0.25 - dirWave * 0.22, 0, 0);
          this.kandyArmRFore.rotation.set(-0.25 - dirWave * 0.22, 0, 0);
        } else if (this.kandyAction === 'toilet_sit') {
          // Relaxed seated toilet pose with slight forward thinking lean & gentle head glance
          if (this.kandyTorso) this.kandyTorso.rotation.x = 0.14 + Math.sin(t * 1.6) * 0.03;
          if (this.kandyHead) {
            this.kandyHead.rotation.set(0.08 + Math.sin(t * 1.2) * 0.04, Math.sin(t * 0.9) * 0.18, 0);
          }
          this.kandyArmLUpper.rotation.set(-0.52, 0, 0.12);
          this.kandyArmRUpper.rotation.set(-0.52, 0, -0.12);
          this.kandyArmLFore.rotation.set(-0.62, 0, -0.18);
          this.kandyArmRFore.rotation.set(-0.62, 0, 0.18);
        } else if (this.kandyAction === 'toilet_wipe') {
          // Phase 1 (0..0.44): reach South-side arm over to wall toilet roll holder to grab tissue!
          // Phase 2 (0.44..1.0): tasteful forward lean & tidy wipe sweep!
          const p = Math.min(1, t / 1.55);
          if (p < 0.44) {
            const r = Math.sin((p / 0.44) * Math.PI * 0.5);
            if (this.kandyTorso) this.kandyTorso.rotation.set(0.12, -0.25 * r, 0.12 * r);
            if (this.kandyHead) this.kandyHead.rotation.set(0.1, -0.35 * r, 0);
            this.kandyArmLUpper.rotation.set(-0.55 * r, 0, -0.88 * r);
            this.kandyArmLFore.rotation.set(-0.35 * r, 0, 0);
            this.kandyArmRUpper.rotation.set(-0.48, 0, -0.1);
            this.kandyArmRFore.rotation.set(-0.55, 0, 0.12);
          } else {
            const w = (p - 0.44) / 0.56;
            const sweep = Math.sin(w * Math.PI * 2);
            if (this.kandyTorso) this.kandyTorso.rotation.set(0.28, 0.16, -0.12);
            if (this.kandyHead) this.kandyHead.rotation.set(0.16, 0.08, 0);
            this.kandyArmLUpper.rotation.set(0.32 + sweep * 0.18, 0, -0.32);
            this.kandyArmLFore.rotation.set(-0.78 + sweep * 0.16, 0, 0.36);
            this.kandyArmRUpper.rotation.set(-0.58, 0, -0.08);
            this.kandyArmRFore.rotation.set(-0.52, 0, 0.1);
          }
        } else if (this.kandyAction === 'toilet_flush') {
          const press = Math.sin(Math.min(1, t / 0.9) * Math.PI);
          if (this.kandyTorso) this.kandyTorso.rotation.x = 0.14 * press;
          this.kandyArmRUpper.rotation.set(-0.88 * press, 0, -0.06);
          this.kandyArmRFore.rotation.set(-0.36 * press, 0, 0);
        } else if (this.kandyAction === 'toilet_pee') {
          // Tasteful standing pose facing toilet bowl with subtle relaxed breathing & relieved head nod!
          if (this.kandyTorso) this.kandyTorso.rotation.x = 0.06 + Math.sin(t * 2.2) * 0.02;
          if (this.kandyHead) this.kandyHead.rotation.set(0.14, Math.sin(t * 0.9) * 0.08, 0);
          this.kandyArmLUpper.rotation.set(-0.34, 0, 0.14);
          this.kandyArmRUpper.rotation.set(-0.34, 0, -0.14);
          this.kandyArmLFore.rotation.set(-0.62, 0, -0.26);
          this.kandyArmRFore.rotation.set(-0.62, 0, 0.26);
        } else if (this.kandyAction === 'wash_hands') {
          // Reach briefly to turn tap ON, then animated two-handed soapy scrub under running stream!
          if (this.kandyTorso) this.kandyTorso.rotation.x = 0.14;
          if (this.kandyHead) this.kandyHead.rotation.set(0.22, 0, 0);
          if (t < 0.32) {
            const reach = Math.sin((t / 0.32) * Math.PI);
            this.kandyArmRUpper.rotation.set(-0.85 - reach * 0.25, 0, -0.06);
            this.kandyArmRFore.rotation.set(-0.45, 0, 0.15);
            this.kandyArmLUpper.rotation.set(-0.65, 0, 0.1);
            this.kandyArmLFore.rotation.set(-0.55, 0, -0.12);
          } else {
            const scrub = Math.sin(t * 16.0);
            this.kandyArmLUpper.rotation.set(-0.78 + scrub * 0.08, 0, 0.24);
            this.kandyArmRUpper.rotation.set(-0.78 - scrub * 0.08, 0, -0.24);
            this.kandyArmLFore.rotation.set(-0.68 - scrub * 0.14, 0, -0.28);
            this.kandyArmRFore.rotation.set(-0.68 + scrub * 0.14, 0, 0.28);
          }
        } else if (this.kandyAction === 'fill_kettle') {
          // Hold electric kettle steadily out beneath the kitchen chrome swan-neck tap!
          if (this.kandyTorso) this.kandyTorso.rotation.x = 0.1;
          if (this.kandyHead) this.kandyHead.rotation.set(0.18, 0, 0);
          this.kandyArmRUpper.rotation.set(-0.82, 0.12, -0.08);
          this.kandyArmRFore.rotation.set(-0.36, 0, 0.12);
          const tapReach = t < 0.35 ? Math.sin((t / 0.35) * Math.PI) : 0;
          this.kandyArmLUpper.rotation.set(-0.45 - tapReach * 0.55, 0, 0.12);
          this.kandyArmLFore.rotation.set(-0.42 - tapReach * 0.2, 0, -0.1);
        } else if (this.kandyAction === 'drink_coffee') {
          // Leisurely 2.5s slow arm-to-mouth sipping cycle repeating smoothly across the 5s coffee break!
          const SIP_CYCLE = 2.5;
          const phase = (t % SIP_CYCLE) / SIP_CYCLE;
          const smooth = (x: number) => x * x * (3 - 2 * x);
          let lift = 0;
          if (phase < 0.34) {
            lift = smooth(phase / 0.34);
          } else if (phase < 0.54) {
            lift = 1;
          } else if (phase < 0.86) {
            lift = 1 - smooth((phase - 0.54) / 0.32);
          }
          const restUpperX = state === 'sitting' ? -0.34 : -0.28;
          const restForeX = state === 'sitting' ? -0.56 : -0.48;
          this.kandyArmRUpper.rotation.set(
            THREE.MathUtils.lerp(restUpperX, -1.24, lift),
            THREE.MathUtils.lerp(0.06, -0.28, lift),
            THREE.MathUtils.lerp(-0.1, 0.24, lift)
          );
          this.kandyArmRFore.rotation.set(
            THREE.MathUtils.lerp(restForeX, -1.26, lift),
            0,
            THREE.MathUtils.lerp(0.08, 0.26, lift)
          );
          if (this.kandyHead) {
            this.kandyHead.rotation.set(-0.1 * lift, 0, 0);
          }
        } else if (this.kandyAction === 'spray_bottle') {
          // Aim water spray bottle gently downward at Milo with crisp double trigger-squeeze pumps!
          const pump = Math.sin(t * 16.0) * 0.1;
          if (this.kandyTorso) this.kandyTorso.rotation.x = 0.14;
          if (this.kandyHead) this.kandyHead.rotation.set(0.24, 0, 0);
          this.kandyArmRUpper.rotation.set(-0.96 + pump, 0.08, -0.08);
          this.kandyArmRFore.rotation.set(-0.24 - pump * 0.6, 0, 0);
          this.kandyArmLUpper.rotation.set(-0.25, 0, 0.18);
          this.kandyArmLFore.rotation.set(-0.45, 0, 0);
        } else if (this.kandyAction === 'laser_pointer') {
          // Playfully sweep the handheld red laser pointer across the Living Room floor for Raja!
          if (this.kandyTorso) this.kandyTorso.rotation.x = 0.08;
          if (this.kandyHead) this.kandyHead.rotation.set(0.18, Math.sin(t * 2.2) * 0.24, 0);
          this.kandyArmRUpper.rotation.set(
            -0.88 + Math.sin(t * 2.1) * 0.14,
            Math.sin(t * 2.6) * 0.34,
            -0.08
          );
          this.kandyArmRFore.rotation.set(-0.22 + Math.cos(t * 2.8) * 0.1, 0, 0);
          this.kandyArmLUpper.rotation.set(-0.18, 0, 0.16);
          this.kandyArmLFore.rotation.set(-0.35, 0, 0);
        } else if (this.kandyAction === 'clean_tp') {
          // Bend forward briskly gathering up Raja's shredded toilet paper ribbon in the Bathroom!
          const sweep = Math.sin(t * 9.5);
          if (this.kandyTorso) this.kandyTorso.rotation.x = 0.42 + Math.abs(sweep) * 0.08;
          if (this.kandyHead) this.kandyHead.rotation.set(0.26, sweep * 0.12, 0);
          this.kandyArmLUpper.rotation.set(-0.82 + sweep * 0.18, 0, 0.22);
          this.kandyArmRUpper.rotation.set(-0.82 - sweep * 0.18, 0, -0.22);
          this.kandyArmLFore.rotation.set(-0.42, 0, -0.18);
          this.kandyArmRFore.rotation.set(-0.42, 0, 0.18);
        } else if (
          this.carriedItem === 'kettle' ||
          this.carriedItem === 'coffee_mug' ||
          this.carriedItem === 'spray_bottle' ||
          this.carriedItem === 'laser_pointer'
        ) {
          // Hold carried kettle, mug, spray bottle, or laser pointer level & upright while walking!
          this.kandyArmRUpper.rotation.set(-0.36, 0.06, -0.1);
          this.kandyArmRFore.rotation.set(-0.56, 0, 0.08);
        }
      }

      // Energetic slight forward run-lean when Kandy sprints downstairs for Queen Rani!
      if (playBoost && isMoving && this.kandyTorso && this.kandyAction === 'none') {
        this.kandyTorso.rotation.x += 0.14;
      }
    }

    // 3c. Milo Cartoonish Teddy-Hump & Celebratory Happy-Prance Animations!
    if (this.characterId === 'milo' && this.scenePose === 'none' && this.quadBody && this.quadHead) {
      const mt = this.miloActionElapsed;
      if (this.miloAction === 'teddy_hump') {
        // Cheeky PG slapstick dog-hugging-teddy bounce + vigorous wagging tail!
        const pulse = Math.sin(mt * 21.0);
        const bounce = Math.abs(pulse);
        this.quadBody.position.y = 0.25 + bounce * 0.045;
        this.quadBody.rotation.set(-0.56 + pulse * 0.22, 0, Math.cos(mt * 10.5) * 0.08);
        this.quadHead.rotation.set(0.32 + pulse * 0.1, Math.sin(mt * 7.0) * 0.08, 0);
        if (this.quadLegFL) this.quadLegFL.rotation.set(-0.84, 0, 0.12);
        if (this.quadLegFR) this.quadLegFR.rotation.set(-0.84, 0, -0.12);
        if (this.quadLegBL) this.quadLegBL.rotation.set(0.56 - pulse * 0.18, 0, 0);
        if (this.quadLegBR) this.quadLegBR.rotation.set(0.56 - pulse * 0.18, 0, 0);
      } else if (this.miloAction === 'happy_prance') {
        // Proud, super happy bouncy celebration prance right after finishing!
        const hop = Math.abs(Math.sin(mt * 11.5));
        this.quadBody.position.y += hop * 0.09;
        this.quadBody.rotation.set(-0.14 + Math.sin(mt * 11.5) * 0.08, 0, Math.sin(mt * 6) * 0.09);
        this.quadHead.rotation.set(-0.24, Math.sin(mt * 7.5) * 0.16, 0);
        if (this.quadLegFL) this.quadLegFL.rotation.set(-0.55 * hop, 0, 0);
        if (this.quadLegFR) this.quadLegFR.rotation.set(0.45 * hop, 0, 0);
      }
    }

    // 3d. Cat Specialty Animations (Raja TP Unravel Bat, TP Snowstorm Pounce, Butt-Wiggle Laser Crouch & Rani Secret Swipe!)
    if (
      (this.characterId === 'raja' || this.characterId === 'rani' || this.characterId === 'billie') &&
      this.scenePose === 'none' &&
      this.quadBody &&
      this.quadHead
    ) {
      const ct = this.catActionElapsed;
      if (this.catAction === 'tp_bat') {
        // Stands eagerly on hind legs rapidly batting the Bathroom wall toilet roll with alternating paws!
        this.quadBody.position.y = 0.42 + Math.abs(Math.sin(ct * 12)) * 0.025;
        this.quadBody.rotation.set(-1.08, 0, Math.sin(ct * 11) * 0.08);
        this.quadHead.rotation.set(0.84, Math.sin(ct * 9) * 0.1, 0);
        if (this.quadLegBL) this.quadLegBL.rotation.set(1.06, 0, 0);
        if (this.quadLegBR) this.quadLegBR.rotation.set(1.06, 0, 0);
        const flurry = Math.sin(ct * 26.0);
        if (this.quadLegFL) this.quadLegFL.rotation.set(-0.34 + flurry * 0.52, 0, -0.1);
        if (this.quadLegFR) this.quadLegFR.rotation.set(-0.34 - flurry * 0.52, 0, 0.1);
      } else if (this.catAction === 'tp_pounce') {
        // Joyful bouncy pounces & paw-bats inside the shredded paper snowstorm on the Bathroom floor!
        const hop = Math.abs(Math.sin(ct * 9.5));
        this.quadBody.position.y += hop * 0.13;
        this.quadBody.rotation.set(-0.18 + Math.sin(ct * 9.5) * 0.22, 0, Math.sin(ct * 7) * 0.14);
        this.quadHead.rotation.set(0.22, Math.sin(ct * 8) * 0.18, 0);
        if (this.quadLegFL) this.quadLegFL.rotation.set(-0.72 * hop, 0, -0.14);
        if (this.quadLegFR) this.quadLegFR.rotation.set(-0.62 * hop, 0, 0.14);
      } else if (this.catAction === 'laser_crouch') {
        // Classic cat low stalking crouch + rapid side-to-side butt wiggle before pouncing on the red laser dot!
        const wiggle = Math.sin(ct * 24.0);
        this.quadBody.position.y -= 0.095;
        this.quadBody.rotation.set(0.24, wiggle * 0.14, wiggle * 0.2);
        this.quadHead.rotation.set(-0.26, -wiggle * 0.08, 0);
        if (this.quadLegFL) this.quadLegFL.rotation.set(-0.48, 0, 0.08);
        if (this.quadLegFR) this.quadLegFR.rotation.set(-0.48, 0, -0.08);
        if (this.quadLegBL) this.quadLegBL.rotation.set(0.55 + wiggle * 0.12, 0, 0);
        if (this.quadLegBR) this.quadLegBR.rotation.set(0.55 - wiggle * 0.12, 0, 0);
      } else if (this.catAction === 'paw_swipe') {
        // Crisp dainty one-paw secret swipe at the red laser dot (Queen Rani pretending nobody saw!)
        const swipe = Math.sin(Math.min(1, ct / 0.48) * Math.PI);
        this.quadBody.rotation.set(0.14 * swipe, 0, 0);
        this.quadHead.rotation.set(0.28 * swipe, 0, 0);
        if (this.quadLegFL) this.quadLegFL.rotation.set(-0.98 * swipe, 0, -0.18 * swipe);
      } else if (this.catAction === 'mirror_admire') {
        // Queen Rani perched regally on the Bathroom sink vainly tilting her head side-to-side admiring her tiara!
        this.quadBody.position.y -= 0.03;
        this.quadBody.rotation.set(-0.32, Math.sin(ct * 1.4) * 0.08, 0);
        this.quadHead.rotation.set(0.22 + Math.sin(ct * 2.1) * 0.06, Math.sin(ct * 1.8) * 0.24, Math.cos(ct * 1.8) * 0.14);
        if (this.quadLegBL) this.quadLegBL.rotation.set(-0.85, 0, 0);
        if (this.quadLegBR) this.quadLegBR.rotation.set(-0.85, 0, 0);
      } else if (this.catAction === 'mirror_pee') {
        // Indignant Queen Rani facing away from the mirror with rear angled back & quivering royal spray posture!
        this.quadBody.rotation.set(0.22, 0, Math.sin(ct * 18) * 0.03);
        this.quadHead.rotation.set(-0.18, Math.sin(ct * 3.5) * 0.22, 0);
        if (this.quadLegBL) this.quadLegBL.rotation.set(-0.28, 0, 0);
        if (this.quadLegBR) this.quadLegBR.rotation.set(-0.28, 0, 0);
      }
    }

    // 4. Kandy Handheld Mjölnir (Carry & Skyward Raise Pose) + Billowing Thor Cape!
    if (this.kandyMjolnirGroup && this.kandyArmRUpper && this.kandyArmRFore) {
      const holding = this.mjolnirMode !== 'none';
      this.kandyMjolnirGroup.visible = holding;

      if (holding) {
        const r = this.mjolnirRaiseBlend;
        // Carry pose at side/front -> Thrust straight UP skyward overhead!
        this.kandyArmRUpper.rotation.set(
          THREE.MathUtils.lerp(-0.42, -3.02, r),
          0,
          THREE.MathUtils.lerp(-0.14, -0.1, r)
        );
        this.kandyArmRFore.rotation.set(
          THREE.MathUtils.lerp(-0.5, -0.06, r),
          0,
          0
        );
        // Hold Mjölnir upright with hammer head above fist (slightly off-center forward/outward), cocking skyward on raise!
        this.kandyMjolnirGroup.rotation.set(
          THREE.MathUtils.lerp(-Math.PI * 0.58, 0, r),
          0,
          THREE.MathUtils.lerp(-0.16, -0.06, r)
        );
        if (this.kandyHead && r > 0.05) {
          this.kandyHead.rotation.x = -0.2 * r;
        }
      }
      if (this.mjolnirAuraMat) {
        if (this.isThorCostume && holding) {
          this.mjolnirAuraMat.opacity =
            this.mjolnirMode === 'raise'
              ? 0.42 + Math.abs(Math.sin(this.elapsed * 26)) * 0.38
              : 0.16 + Math.abs(Math.sin(this.elapsed * 10)) * 0.12;
        } else {
          this.mjolnirAuraMat.opacity = 0;
        }
      }
    }

    if (this.thorCapePivot && this.isThorCostume) {
      const stormBillow = this.mjolnirMode === 'raise' ? 0.38 : isMoving ? 0.24 : 0.08;
      this.thorCapePivot.rotation.x =
        0.1 + stormBillow + Math.sin(this.elapsed * (this.mjolnirMode === 'raise' ? 14 : 5)) * 0.09;
      this.thorCapePivot.rotation.z =
        Math.cos(this.elapsed * (this.mjolnirMode === 'raise' ? 11 : 3.5)) * 0.055;
    }

    if (this.goddessShawlPivot && this.isGreekGoddess) {
      this.goddessShawlPivot.rotation.x = Math.sin(this.elapsed * 3.8) * 0.09;
      this.goddessShawlPivot.rotation.z = Math.cos(this.elapsed * 2.6) * 0.06;
    }
    if (this.goddessHaloRing && this.isGreekGoddess) {
      this.goddessHaloRing.rotation.z = this.elapsed * 0.85;
      const hs = 1 + Math.sin(this.elapsed * 4.2) * 0.06;
      this.goddessHaloRing.scale.setScalar(hs);
    }
    if (this.billieCapePivot && this.isCommander) {
      this.billieCapePivot.rotation.x = 0.08 + Math.sin(this.elapsed * 4.2) * 0.07;
      this.billieCapePivot.rotation.z = Math.cos(this.elapsed * 2.8) * 0.04;
    }
    if (this.billieVisorMat && this.isCommander) {
      this.billieVisorMat.opacity = 0.72 + Math.abs(Math.sin(this.elapsed * 6.5)) * 0.28;
    }
    if (this.miloCapePivot && this.isSuperdog) {
      const flying = this.scenePose === 'super_fly';
      this.miloCapePivot.rotation.x = flying
        ? 0.04 + Math.sin(this.elapsed * 18.0) * 0.14
        : 0.12 + Math.sin(this.elapsed * 5.0) * 0.06;
      this.miloCapePivot.rotation.z = Math.cos(this.elapsed * (flying ? 14.0 : 3.2)) * (flying ? 0.1 : 0.04);
    }
    if (this.isToastedCrisp && this.crispSmokePuffs.length > 0) {
      for (let i = 0; i < this.crispSmokePuffs.length; i++) {
        const puff = this.crispSmokePuffs[i];
        const phase = (this.elapsed * 0.72 + i * 0.2) % 1;
        puff.position.set(
          Math.sin(this.elapsed * 2.5 + i * 1.4) * 0.075,
          0.14 + phase * 0.48,
          (i % 2 === 0 ? 0.12 : -0.05) + Math.cos(this.elapsed * 2.1 + i) * 0.04
        );
        const s = 0.45 + phase * 1.15;
        puff.scale.setScalar(s);
        (puff.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.56;
      }
    }
    if (this.raniTiaraGroup) {
      this.raniTiaraGroup.rotation.z = this.isToastedCrisp ? 0.36 : 0;
    }

    // 4c. Procedural Set Scene Choreography Poses (bipedal paw-tap, bows, knee slam, paw kiss, salute, speed_run, super_fly, look_up!)
    if (this.scenePose === 'superhero_knee' && this.characterId === 'kandy' && this.kandyHips && this.kandyTorso) {
      // Classic iconic Thor / Iron Man Three-Point Superhero One-Knee Slam Landing!
      this.kandyHips.position.set(0, 0.5, 0);
      this.kandyTorso.rotation.set(0.46, -0.22, 0.05);
      if (this.kandyHead) this.kandyHead.rotation.set(-0.42, 0.22, 0);
      if (this.kandyLegLThigh) this.kandyLegLThigh.rotation.set(-1.38, 0, 0.15);
      if (this.kandyLegLShin) this.kandyLegLShin.rotation.set(1.42, 0, 0);
      if (this.kandyLegRThigh) this.kandyLegRThigh.rotation.set(0.36, 0, -0.14);
      if (this.kandyLegRShin) this.kandyLegRShin.rotation.set(1.38, 0, 0);
      if (this.kandyArmLUpper) this.kandyArmLUpper.rotation.set(-1.02, 0, 0.16);
      if (this.kandyArmLFore) this.kandyArmLFore.rotation.set(-0.14, 0, 0);
      if (this.kandyArmRUpper) this.kandyArmRUpper.rotation.set(0.62, 0, -0.62);
      if (this.kandyArmRFore) this.kandyArmRFore.rotation.set(-0.34, 0, 0);
    } else if (this.scenePose === 'extend_paw' && this.quadBody && this.quadHead) {
      // Goddess Rani holds her head high and extends her royal creamy front-left paw to be kissed!
      this.quadBody.rotation.set(-0.14, 0, 0);
      this.quadHead.rotation.set(0.08, 0, Math.sin(this.elapsed * 2.2) * 0.04);
      if (this.quadLegFL) {
        this.quadLegFL.rotation.set(-1.12 + Math.sin(this.elapsed * 3.8) * 0.06, 0, 0.06);
      }
    } else if (this.scenePose === 'kiss_paw') {
      const dip = 0.5 + 0.5 * Math.sin(this.elapsed * 5.2);
      if (this.characterId === 'kandy' && this.kandyHips && this.kandyTorso) {
        // Kandy drops respectfully to one knee and leans forward to kiss Goddess Rani's royal paw!
        this.kandyHips.position.set(0, 0.62, 0);
        this.kandyTorso.rotation.set(0.58 + dip * 0.12, 0, 0);
        if (this.kandyHead) this.kandyHead.rotation.set(0.28 + dip * 0.1, 0, 0);
        if (this.kandyLegLThigh) this.kandyLegLThigh.rotation.set(-1.18, 0, 0.1);
        if (this.kandyLegLShin) this.kandyLegLShin.rotation.set(1.22, 0, 0);
        if (this.kandyLegRThigh) this.kandyLegRThigh.rotation.set(0.32, 0, -0.1);
        if (this.kandyLegRShin) this.kandyLegRShin.rotation.set(1.22, 0, 0);
        if (this.kandyArmRUpper) this.kandyArmRUpper.rotation.set(-0.85, 0.12, -0.16);
        if (this.kandyArmRFore) this.kandyArmRFore.rotation.set(-0.62, 0, 0);
      } else if (this.quadBody && this.quadHead) {
        // Pets bow forward & dip their snout affectionately onto Goddess Rani's extended paw!
        this.quadBody.rotation.set(0.22 + dip * 0.12, 0, 0);
        this.quadHead.rotation.set(0.32 + dip * 0.14, 0, 0);
      }
    } else if (this.scenePose === 'bipedal_touch' && this.quadBody && this.quadHead) {
      // Stands gracefully onto two hind legs and taps Mjölnir with front-left paw!
      this.quadBody.position.y = this.characterId === 'milo' ? 0.35 : 0.43;
      this.quadBody.rotation.set(-1.12, 0, 0);
      this.quadHead.rotation.set(0.92, 0, Math.sin(this.elapsed * 2.8) * 0.06);
      if (this.quadLegBL) this.quadLegBL.rotation.set(1.12, 0, 0);
      if (this.quadLegBR) this.quadLegBR.rotation.set(1.12, 0, 0);
      if (this.quadLegFL) {
        this.quadLegFL.rotation.set(-0.34 + Math.sin(this.elapsed * 7.2) * 0.16, 0, -0.08);
      }
      if (this.quadLegFR) {
        this.quadLegFR.rotation.set(0.55, 0, 0.14);
      }
    } else if (this.scenePose === 'speed_run' && this.quadBody && this.quadHead) {
      // Hyper-speed Flash blur sprint — streamlined forward lean & super-rapid pumping legs!
      const sprint = this.elapsed * 28.0;
      this.quadBody.rotation.set(0.08, 0, Math.sin(sprint * 0.5) * 0.08);
      this.quadHead.rotation.set(-0.14, 0, 0);
      if (this.quadLegFL) this.quadLegFL.rotation.set(Math.sin(sprint) * 1.12, 0, 0);
      if (this.quadLegFR) this.quadLegFR.rotation.set(Math.sin(sprint + 0.5) * 1.12, 0, 0);
      if (this.quadLegBL) this.quadLegBL.rotation.set(Math.sin(sprint + Math.PI) * 1.12, 0, 0);
      if (this.quadLegBR) this.quadLegBR.rotation.set(Math.sin(sprint + Math.PI + 0.5) * 1.12, 0, 0);
    } else if (this.scenePose === 'super_fly' && this.quadBody && this.quadHead) {
      // Classic Superdog flight pose: front paws stretched heroically forward, hind legs trailing straight back!
      const hoverBob = Math.sin(this.elapsed * 6.5) * 0.025;
      this.quadBody.position.y += hoverBob;
      this.quadBody.rotation.set(-0.08, 0, 0);
      this.quadHead.rotation.set(-0.22, 0, Math.sin(this.elapsed * 3.5) * 0.05);
      if (this.quadLegFL) this.quadLegFL.rotation.set(-1.35 + Math.sin(this.elapsed * 8) * 0.08, 0, 0.08);
      if (this.quadLegFR) this.quadLegFR.rotation.set(-1.35 - Math.sin(this.elapsed * 8) * 0.08, 0, -0.08);
      if (this.quadLegBL) this.quadLegBL.rotation.set(1.28, 0, 0.05);
      if (this.quadLegBR) this.quadLegBR.rotation.set(1.28, 0, -0.05);
    } else if (this.scenePose === 'salute') {
      if (
        this.characterId === 'kandy' &&
        this.kandyArmRUpper &&
        this.kandyArmRFore &&
        this.kandyTorso
      ) {
        this.kandyTorso.rotation.set(-0.04, 0, 0);
        this.kandyArmRUpper.rotation.set(-1.72, 0.25, -0.58);
        this.kandyArmRFore.rotation.set(-1.35, 0, 0.42);
      } else if (this.quadBody && this.quadHead) {
        // Pets stand briskly at attention with one paw raised in a cute salute!
        this.quadBody.rotation.set(-0.22, 0, 0);
        this.quadHead.rotation.set(0.14, 0, 0);
        if (this.quadLegFL) this.quadLegFL.rotation.set(-1.05, 0, -0.16);
      }
    } else if (this.scenePose === 'look_up') {
      // Everyone cranes their head skyward to watch Super Milo soaring 2m high (or Raja wall-running)!
      if (this.characterId === 'kandy' && this.kandyHead) {
        this.kandyHead.rotation.set(-0.56, Math.sin(this.elapsed * 2.5) * 0.1, 0);
      } else if (this.quadHead && this.quadBody) {
        this.quadBody.rotation.set(-0.18, 0, 0);
        this.quadHead.rotation.set(-0.54, Math.sin(this.elapsed * 2.8) * 0.1, 0);
      }
    } else if (this.scenePose === 'bow' || this.scenePose === 'bow_and_toss') {
      const bowWave = (1 - Math.cos(this.elapsed * 3.1)) * 0.5; // Smooth continuous bowing rhythm!
      const tossWave = Math.max(0, Math.sin(this.elapsed * 3.1 + 0.65));
      const isTossing = this.scenePose === 'bow_and_toss';

      if (this.characterId === 'kandy' && this.kandyTorso) {
        this.kandyTorso.rotation.x = 0.14 + bowWave * 0.62;
        if (this.kandyHead) {
          this.kandyHead.rotation.x = 0.14 + bowWave * 0.24;
        }
        if (this.kandyArmLUpper && this.kandyArmRUpper && this.kandyArmLFore && this.kandyArmRFore) {
          if (isTossing) {
            this.kandyArmRUpper.rotation.set(-0.55 - tossWave * 1.15, 0, -0.22);
            this.kandyArmLUpper.rotation.set(-0.45 - tossWave * 0.95, 0, 0.22);
            this.kandyArmRFore.rotation.set(-0.45 - tossWave * 0.35, 0, 0);
            this.kandyArmLFore.rotation.set(-0.45 - tossWave * 0.35, 0, 0);
          } else {
            this.kandyArmRUpper.rotation.set(0.15, 0, -0.25);
            this.kandyArmLUpper.rotation.set(0.15, 0, 0.25);
          }
        }
      } else if (this.quadBody && this.quadHead) {
        // Adorable pet royal court bow (front shoulders dip low, head reverently bowed, paw tosses flowers!)
        this.quadBody.rotation.x = 0.08 + bowWave * 0.42;
        this.quadBody.position.y -= bowWave * 0.045;
        this.quadHead.rotation.x = 0.14 + bowWave * 0.26;
        if (this.quadLegFL) {
          this.quadLegFL.rotation.x = isTossing ? -0.42 - tossWave * 0.85 : -0.32 * bowWave;
        }
        if (this.quadLegFR) {
          this.quadLegFR.rotation.x = -0.35 * bowWave;
        }
      }
    }
    } // end if (!glbActive) Classic procedural rig animation block

    // 5. Gently bob carried item while walking & apply expressive emotion offsets (Angry / Startled / Awe / Tucked)!
    if (this.carriedItem !== 'none') {
      const baseCarryY =
        this.characterId === 'kandy' ? (state === 'sitting' ? 0.72 : 0.88) : this.characterId === 'milo' ? 0.2 : 0.28;
      this.carrySocket.position.y = baseCarryY + (isMoving ? Math.sin(this.elapsed * 11) * 0.018 : 0);
    }

    let rigOffsetX = 0;
    let rigOffsetY = this.tuckedUnderBlanket ? -0.045 : 0;
    let rigRotZ = 0;

    if (this.isStartled) {
      // Smooth, gentle nervous shiver & subtle startled bob (never violent seizure-jitter!)
      rigOffsetX = Math.sin(this.elapsed * 20) * 0.011;
      rigOffsetY += Math.abs(Math.sin(this.elapsed * 11)) * 0.015;
      rigRotZ = Math.sin(this.elapsed * 18) * 0.028;
      // Kandy raises both hands slightly in mild surprise (Classic rig only when GLB is inactive)!
      if (!glbActive && this.kandyArmLUpper && this.kandyArmRUpper && this.kandyArmLFore && this.kandyArmRFore && this.mjolnirMode === 'none') {
        this.kandyArmLUpper.rotation.set(-1.15, 0, 0.36);
        this.kandyArmRUpper.rotation.set(-1.15, 0, -0.36);
        this.kandyArmLFore.rotation.set(-0.82, 0, 0);
        this.kandyArmRFore.rotation.set(-0.82, 0, 0);
      }
    } else if (this.isAngry) {
      // Fierce furious Terrier bounce & head-shake!
      rigOffsetY += Math.abs(Math.sin(this.elapsed * 24)) * 0.07;
      rigRotZ = Math.sin(this.elapsed * 32) * 0.11;
    } else if (this.isInAwe) {
      // Starry-eyed admiring upward gaze & happy bounce while watching Thor!
      rigOffsetY += Math.abs(Math.sin(this.elapsed * 7.5)) * 0.032;
      rigRotZ = Math.sin(this.elapsed * 4.5) * 0.05;
    }

    const attK = instantSnap ? 1 : 1 - Math.exp(-12.0 * dt);
    this.smoothedPitch += (this.scenePitch - this.smoothedPitch) * attK;
    this.smoothedRoll += (this.sceneRoll - this.smoothedRoll) * attK;

    this.rigContainer.position.set(rigOffsetX, rigOffsetY, 0);
    this.rigContainer.rotation.x = this.smoothedPitch;
    this.rigContainer.rotation.z = rigRotZ + this.smoothedRoll;

    // 5b. Sync active skinned 3D GLB adapter (everyday Kandy, sculpted 3D Thor Kandy, or 3D Queen Rani!)
    const activeHumanoid = this.activeHumanoidAdapter;
    if (activeHumanoid && this.glbPilotEnabled) {
      activeHumanoid.update({
        dt,
        elapsed: this.elapsed,
        state,
        clip: this.currentClip,
        speed,
        playBoost,
        stepOverProgress,
        carriedItem: this.carriedItem,
        kandyAction: this.kandyAction,
        kandyActionElapsed: this.kandyActionElapsed,
        isSmoking: this.isSmoking,
        smokePhase,
        smokeLiftAmt,
        smokeInhaling,
        isThorCostume: this.isThorCostume,
        mjolnirMode: this.mjolnirMode,
        mjolnirRaiseBlend: this.mjolnirRaiseBlend,
        scenePose: this.scenePose,
        isStartled: this.isStartled,
        isInAwe: this.isInAwe,
        trousersDown: this.kandyTrousersDown,
        instantSnap,
      });
    } else if (this.activeQuadGlbAdapter && this.glbPilotEnabled) {
      const quadAdapter = this.activeQuadGlbAdapter;
      quadAdapter.update({
        dt,
        elapsed: this.elapsed,
        state,
        clip: this.currentClip,
        speed,
        playBoost,
        leapProgress,
        catAction: this.catAction,
        catActionElapsed: this.catActionElapsed,
        miloAction: this.miloAction,
        miloActionElapsed: this.miloActionElapsed,
        scenePose: this.scenePose,
        isGreekGoddess: this.isGreekGoddess,
        isToastedCrisp: this.isToastedCrisp,
        isSpeedster: this.isSpeedster,
        isCommander: this.isCommander,
        isSuperdog: this.isSuperdog,
        isSecurityMode: this.isSecurityMode,
        isLaserEyes: this.isLaserEyes,
        instantSnap,
      });

      // Keep carried pet toys (Milo's blanket/ball/teddy) locked right in their 3D muzzle!
      if (this.carriedItem !== 'none') {
        this.root.updateWorldMatrix(true, false);
        const muzzleWorld = quadAdapter.getMuzzleWorldPosition(_tmpCarryWorld);
        this.carrySocket.position.copy(this.root.worldToLocal(muzzleWorld));
      }
    }

    // Floating red spiky anger mark (`💢`) above Milo when defending his items!
    if (this.angerGroup) {
      this.angerGroup.visible = this.isAngry;
      if (this.isAngry) {
        const pulse = 0.88 + Math.sin(this.elapsed * 20) * 0.24;
        this.angerGroup.scale.setScalar(pulse);
        this.angerGroup.position.y = this.headSocket.position.y + 0.14 + Math.sin(this.elapsed * 16) * 0.025;
        this.angerGroup.rotation.y = this.elapsed * 3.2;
      }
    }

    // Floating royal-blue & gold Security Shield badge ONLY in Commander Set Scene (during Police Halo chase, let the spinning red/blue Police Halo shine cleanly!)
    if (this.securityShieldGroup) {
      const showShield = this.isSecurityMode && this.isCommander;
      this.securityShieldGroup.visible = showShield;
      if (showShield) {
        this.securityShieldGroup.position.y =
          this.headSocket.position.y + 0.2 + Math.sin(this.elapsed * 7) * 0.028;
        this.securityShieldGroup.rotation.y = this.elapsed * 2.4;
        const s = 0.94 + Math.sin(this.elapsed * 12) * 0.1;
        this.securityShieldGroup.scale.setScalar(s);
      }
    }

    // Floating twinkling golden-blue awe stars above pets watching Thor!
    if (this.aweStars.length > 0) {
      for (let i = 0; i < this.aweStars.length; i++) {
        const sp = this.aweStars[i];
        sp.visible = this.isInAwe;
        if (this.isInAwe) {
          const ang = this.elapsed * 2.4 + (i * Math.PI * 2) / this.aweStars.length;
          sp.position.set(
            Math.cos(ang) * 0.19,
            this.headSocket.position.y + 0.1 + Math.sin(this.elapsed * 5 + i) * 0.04,
            Math.sin(ang) * 0.19
          );
          const s = 0.08 + Math.abs(Math.sin(this.elapsed * 6 + i * 1.4)) * 0.07;
          sp.scale.set(s, s, 1);
          (sp.material as THREE.SpriteMaterial).opacity = 0.88;
        }
      }
    }
  }

  private spawnSmokeRing(delaySec: number): void {
    const slot = this.smokeRings.find((r) => !r.active) ?? this.smokeRings[0];
    if (!slot) return;

    // Position right in front of Kandy's mouth in this.root local coordinates
    const origin = new THREE.Vector3(0, 1.05, 0.2);
    const activeHumanoid = this.activeHumanoidAdapter;
    if (this.isGlbPilotActive && activeHumanoid) {
      this.root.updateMatrixWorld(true);
      const mouthWorld = activeHumanoid.getMouthWorldPosition(new THREE.Vector3());
      origin.copy(this.root.worldToLocal(mouthWorld));
      origin.z += 0.07;
    } else if (this.kandyMouthSocket) {
      this.root.updateMatrixWorld(true);
      const mouthWorld = this.kandyMouthSocket.getWorldPosition(new THREE.Vector3());
      origin.copy(this.root.worldToLocal(mouthWorld));
      origin.z += 0.07;
    }

    slot.origin.copy(origin);
    slot.vel.set((Math.random() - 0.5) * 0.03, 0.18 + Math.random() * 0.04, 0.24 + Math.random() * 0.05);
    slot.age = -delaySec;
    slot.maxAge = 1.85;
    slot.active = true;
    slot.mesh.visible = delaySec <= 0;
  }

  private buildSmokingEffect(): void {
    const g = new THREE.Group();
    g.name = 'Kandy_SmokingVFX';
    g.visible = false;

    // White cigarette rod + filter + glowing orange ember tip held cleanly in Kandy's right hand!
    const filter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.005, 0.024, 6),
      stdMat(0xd99b52, 0.8)
    );
    filter.rotation.x = Math.PI / 2;
    filter.position.set(0, 0, 0.024);
    const paper = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0048, 0.0048, 0.055, 6),
      stdMat(0xf8fafc, 0.85)
    );
    paper.rotation.x = Math.PI / 2;
    paper.position.set(0, 0, 0.062);
    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xff5a1f,
      emissive: 0xff4500,
      emissiveIntensity: 2.0,
      roughness: 0.4,
    });
    this.cigaretteEmberMat = emberMat;
    const ember = new THREE.Mesh(new THREE.SphereGeometry(0.0068, 8, 8), emberMat);
    ember.position.set(0, 0, 0.092);
    g.add(filter, paper, ember);

    for (let i = 0; i < 3; i++) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.024, 8, 8),
        new THREE.MeshBasicMaterial({
          color: 0xe2e8f0,
          transparent: true,
          opacity: 0.3,
          depthWrite: false,
        })
      );
      g.add(puff);
      this.smokePuffs.push(puff);
    }

    this.smokingGroup = g;
    if (this.kandyRightHand) {
      g.position.set(-0.015, -0.02, 0.035);
      this.kandyRightHand.add(g);
    } else {
      this.root.add(g);
    }

    // Pre-allocate 4 expanding translucent 3D torus smoke rings emitted from Kandy's mouth!
    const ringGeo = new THREE.TorusGeometry(0.032, 0.0075, 8, 22);
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.name = `Kandy_SmokeRing_${i}`;
      mesh.visible = false;
      this.root.add(mesh);
      this.smokeRings.push({
        mesh,
        mat,
        age: 0,
        maxAge: 1.85,
        active: false,
        origin: new THREE.Vector3(),
        vel: new THREE.Vector3(),
      });
    }
  }

  private buildPetEmotionEffects(): void {
    // Cartoon red spiky anger burst (`💢`) above Milo when defending his toys/blanket
    const anger = new THREE.Group();
    anger.name = `${this.characterId}_AngerVFX`;
    anger.visible = false;
    const redMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.024, 0.024), redMat);
      bar.position.set(Math.cos(a) * 0.04, 0, Math.sin(a) * 0.04);
      bar.rotation.y = -a;
      anger.add(bar);
    }
    anger.position.set(0, this.headSocket.position.y + 0.14, 0);
    this.root.add(anger);
    this.angerGroup = anger;

    // Glowing Royal-Blue & Gold Security Shield emblem above Billie during Intruder Security Mode!
    if (this.characterId === 'billie') {
      const shield = new THREE.Group();
      shield.name = 'Billie_SecurityShieldVFX';
      shield.visible = false;
      const rimMat = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.75,
        metalness: 0.6,
        roughness: 0.25,
      });
      const coreMat = new THREE.MeshStandardMaterial({
        color: 0x2563eb,
        emissive: 0x3b82f6,
        emissiveIntensity: 0.65,
        metalness: 0.35,
        roughness: 0.3,
      });
      const outerBody = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.15, 0.026), rimMat);
      const innerFace = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.12, 0.032), coreMat);
      const bottomPoint = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.075, 4), rimMat);
      bottomPoint.rotation.x = Math.PI;
      bottomPoint.rotation.y = Math.PI / 4;
      bottomPoint.position.set(0, -0.108, 0);
      const starCross = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), rimMat);
      starCross.position.set(0, 0.005, 0.02);
      shield.add(outerBody, innerFace, bottomPoint, starCross);
      shield.position.set(0, this.headSocket.position.y + 0.2, 0);
      this.root.add(shield);
      this.securityShieldGroup = shield;
    }

    // Twinkling golden-blue awe star sprites when admiring Thor!
    const tex = getSparkleTexture();
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.SpriteMaterial({
        ...(tex ? { map: tex } : {}),
        color: i % 2 === 0 ? 0x7dd3fc : 0xfde047,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      this.root.add(sp);
      this.aweStars.push(sp);
    }
  }

  setCarriedItem(item: CarriedPropKind): void {
    if (this.carriedItem === item) return;
    this.carriedItem = item;
    for (const [key, mesh] of Object.entries(this.carriedMeshes)) {
      if (mesh) mesh.visible = key === item;
    }
    if (this.kandyHeldKettle) {
      this.kandyHeldKettle.visible = item === 'kettle';
    }
    if (this.kandyHeldMug) {
      this.kandyHeldMug.visible = item === 'coffee_mug';
    }
    if (this.kandyHeldSprayBottle) {
      this.kandyHeldSprayBottle.visible =
        item === 'spray_bottle' || this.kandyAction === 'spray_bottle';
    }
    if (this.kandyHeldLaserPointer) {
      this.kandyHeldLaserPointer.visible =
        item === 'laser_pointer' || this.kandyAction === 'laser_pointer';
    }
    // Kandy holds kettle, coffee mug, spray bottle & laser pointer directly in his articulated right hand!
    if (
      item === 'none' ||
      (this.characterId === 'kandy' &&
        (item === 'kettle' ||
          item === 'coffee_mug' ||
          item === 'spray_bottle' ||
          item === 'laser_pointer'))
    ) {
      return;
    }

    let mesh = this.carriedMeshes[item];
    if (!mesh) {
      mesh =
        item === 'milo_blanket'
          ? buildMiloBlanketMesh()
          : item === 'milo_ball'
            ? buildMiloBallMesh()
            : item === 'milo_teddy'
              ? buildMiloTeddyMesh()
              : item === 'kettle'
                ? buildKettleMesh()
                : buildCoffeeMugMesh(0xd97706);
      const scale =
        item === 'milo_blanket'
          ? 0.62
          : item === 'milo_teddy'
            ? 0.82
            : item === 'coffee_mug' || item === 'kettle'
              ? 1.0
              : 0.92;
      mesh.scale.setScalar(scale);
      this.carriedMeshes[item] = mesh;
      this.carrySocket.add(mesh);
    }
    mesh.visible = true;
  }

  /** Toggles Kandy's trousers down around ankles showing modest bare legs (zero genitals!) while on the loo */
  setKandyTrousersDown(down: boolean): void {
    if (this.characterId !== 'kandy' || this.kandyTrousersDown === down) return;
    this.kandyTrousersDown = down;
    this.syncKandyLegVisibility();
  }

  private syncKandyLegVisibility(): void {
    if (this.characterId !== 'kandy') return;
    const showBare = this.kandyTrousersDown && !this.isThorCostume;
    for (const part of this.kandyJeansParts) {
      part.visible = !showBare && !this.isThorCostume;
    }
    for (const part of this.kandyBareLegParts) {
      part.visible = showBare;
    }
  }

  setKandyAction(action: KandyRoutineAction): void {
    if (this.kandyAction === action) return;
    if (this.kandyAction !== 'none' && action === 'none' && this.kandyHead) {
      this.kandyHead.rotation.set(0, 0, 0);
    }
    this.kandyAction = action;
    this.kandyActionElapsed = 0;
    if (this.kandyToiletPaperMesh) {
      this.kandyToiletPaperMesh.visible = action === 'toilet_wipe';
    }
    if (this.kandyHeldSprayBottle) {
      this.kandyHeldSprayBottle.visible =
        action === 'spray_bottle' || this.carriedItem === 'spray_bottle';
    }
    if (this.kandyHeldLaserPointer) {
      this.kandyHeldLaserPointer.visible =
        action === 'laser_pointer' || this.carriedItem === 'laser_pointer';
    }
  }

  getLaserPointerTipWorldPosition(out = new THREE.Vector3()): THREE.Vector3 {
    this.root.updateMatrixWorld(true);
    const activeHumanoid = this.activeHumanoidAdapter;
    if (this.isGlbPilotActive && activeHumanoid) {
      return activeHumanoid.getLaserPointerTipWorldPosition(out);
    }
    if (this.kandyLaserTipSocket) {
      return this.kandyLaserTipSocket.getWorldPosition(out);
    }
    return this.getHeadWorldPosition(out).add(new THREE.Vector3(0, -0.55, 0));
  }

  setMiloAction(action: MiloRoutineAction): void {
    if (this.miloAction === action) return;
    if (this.miloAction !== 'none' && action === 'none' && this.quadBody && this.quadHead) {
      this.quadBody.rotation.set(0, 0, 0);
      this.quadHead.rotation.set(0, 0, 0);
    }
    this.miloAction = action;
    this.miloActionElapsed = 0;
  }

  setCatAction(action: CatRoutineAction): void {
    if (this.catAction === action) return;
    if (this.catAction !== 'none' && action === 'none' && this.quadBody && this.quadHead) {
      this.quadBody.rotation.set(0, 0, 0);
      this.quadHead.rotation.set(0, 0, 0);
    }
    this.catAction = action;
    this.catActionElapsed = 0;
  }

  setSmoking(active: boolean): void {
    if (active && !this.isSmoking) {
      this.smokeCycleTimer = 0;
      this.exhaledInCycle = false;
    }
    if (!active && this.isSmoking && this.kandyHead) {
      this.kandyHead.rotation.set(0, 0, 0);
    }
    this.isSmoking = active;
    if (this.smokingGroup) {
      this.smokingGroup.visible = active;
    }
  }

  setThorCostume(active: boolean): void {
    if (active) this.preloadCostumeGlb();
    if (this.isThorCostume === active) return;
    this.isThorCostume = active;
    for (const part of this.kandyCasualParts) {
      part.visible = !active;
    }
    for (const part of this.thorCostumeParts) {
      part.visible = active;
    }
    this.syncKandyLegVisibility();
    this.syncGlbPilotVisibility();
  }

  setGreekGoddessCostume(active: boolean): void {
    if (active) this.preloadCostumeGlb();
    if (this.isGreekGoddess === active) return;
    this.isGreekGoddess = active;
    for (const part of this.goddessCostumeParts) {
      part.visible = active;
    }
    this.syncGlbPilotVisibility();
  }

  setToastedCrispCostume(active: boolean): void {
    if (this.isToastedCrisp === active) return;
    this.isToastedCrisp = active;
    for (const part of this.toastedCrispParts) {
      part.visible = active;
    }
    if (!active && this.raniTiaraGroup) {
      this.raniTiaraGroup.rotation.z = 0;
    }
  }

  setLaserEyes(active: boolean): void {
    this.isLaserEyes = active;
    if (this.miloLaserEyeGlow) {
      this.miloLaserEyeGlow.visible = active;
    }
  }

  get isLaserEyesActive(): boolean {
    return this.isLaserEyes;
  }

  getLaserEyeWorldPositions(): [THREE.Vector3, THREE.Vector3] {
    const activeQuad = this.activeQuadGlbAdapter;
    if (this.isGlbPilotActive && activeQuad) {
      const glbEyes = activeQuad.getLaserEyeWorldPositions();
      if (glbEyes) return glbEyes;
    }
    if (this.miloEyeSocketL && this.miloEyeSocketR) {
      this.miloEyeSocketL.updateWorldMatrix(true, false);
      this.miloEyeSocketR.updateWorldMatrix(true, false);
      return [
        this.miloEyeSocketL.getWorldPosition(new THREE.Vector3()),
        this.miloEyeSocketR.getWorldPosition(new THREE.Vector3()),
      ];
    }
    const base = this.getHeadWorldPosition();
    return [
      base.clone().add(new THREE.Vector3(-0.04, -0.05, 0)),
      base.clone().add(new THREE.Vector3(0.04, -0.05, 0)),
    ];
  }

  setSpeedsterCostume(active: boolean): void {
    if (active) this.preloadCostumeGlb();
    if (this.isSpeedster === active) return;
    this.isSpeedster = active;
    for (const part of this.speedsterCostumeParts) {
      part.visible = active;
    }
    this.syncGlbPilotVisibility();
  }

  setCommanderCostume(active: boolean): void {
    if (active) this.preloadCostumeGlb();
    if (this.isCommander === active) return;
    this.isCommander = active;
    for (const part of this.commanderCostumeParts) {
      part.visible = active;
    }
    this.syncGlbPilotVisibility();
  }

  setSuperdogCostume(active: boolean): void {
    if (active) this.preloadCostumeGlb();
    if (this.isSuperdog === active) return;
    this.isSuperdog = active;
    for (const part of this.superdogCostumeParts) {
      part.visible = active;
    }
    this.syncGlbPilotVisibility();
  }

  setCostume(costume: CostumeKind): void {
    if (this.characterId === 'kandy') {
      this.setThorCostume(costume === 'thor');
    } else if (this.characterId === 'rani') {
      this.setGreekGoddessCostume(costume === 'greek_goddess');
      this.setToastedCrispCostume(costume === 'toasted_crisp');
    } else if (this.characterId === 'raja') {
      this.setSpeedsterCostume(costume === 'speedster');
    } else if (this.characterId === 'billie') {
      this.setCommanderCostume(costume === 'security_commander');
    } else if (this.characterId === 'milo') {
      this.setSuperdogCostume(costume === 'superdog');
    }
  }

  setSceneAttitude(pitch: number, roll: number): void {
    this.scenePitch = pitch;
    this.sceneRoll = roll;
  }

  setScenePose(pose: ScenePose): void {
    if (this.scenePose !== 'none' && pose === 'none') {
      // Cleanly reset any procedural bone overrides back to neutral!
      if (this.kandyHips) this.kandyHips.position.set(0, 0.88, 0);
      if (this.kandyTorso) this.kandyTorso.rotation.set(0, 0, 0);
      if (this.kandyHead) this.kandyHead.rotation.set(0, 0, 0);
      if (this.kandyLegLThigh) this.kandyLegLThigh.rotation.set(0, 0, 0);
      if (this.kandyLegLShin) this.kandyLegLShin.rotation.set(0, 0, 0);
      if (this.kandyLegRThigh) this.kandyLegRThigh.rotation.set(0, 0, 0);
      if (this.kandyLegRShin) this.kandyLegRShin.rotation.set(0, 0, 0);
      if (this.quadBody) this.quadBody.rotation.set(0, 0, 0);
      if (this.quadHead) this.quadHead.rotation.set(0, 0, 0);
    }
    this.scenePose = pose;
  }

  setTargetScale(scale: number): void {
    this.targetScale = Math.max(0.4, Math.min(3.0, scale));
  }

  getCurrentScale(): number {
    return this.currentScale;
  }

  setMjolnirMode(mode: MjolnirMode): void {
    this.mjolnirMode = mode;
    if (this.kandyMjolnirGroup) {
      this.kandyMjolnirGroup.visible = mode !== 'none';
    }
    if (mode === 'none') {
      this.mjolnirRaiseBlend = 0;
      if (this.kandyHead) {
        this.kandyHead.rotation.set(0, 0, 0);
      }
    }
  }

  setAngry(active: boolean): void {
    this.isAngry = active;
  }

  setStartled(active: boolean): void {
    this.isStartled = active;
  }

  setInAwe(active: boolean): void {
    this.isInAwe = active;
  }

  setSecurityMode(active: boolean): void {
    this.isSecurityMode = active;
    if (this.characterId === 'billie' && this.policeHaloGroup) {
      this.policeHaloGroup.visible = active;
      if (this.haloNormalRing) this.haloNormalRing.visible = !active;
      if (this.haloAuraMesh) this.haloAuraMesh.visible = !active;
    }
  }

  getHaloSpinRate(): number {
    return this.haloSpinRate;
  }

  setTuckedUnderBlanket(active: boolean): void {
    this.tuckedUnderBlanket = active;
  }

  getHeadWorldPosition(out = new THREE.Vector3()): THREE.Vector3 {
    const activeHumanoid = this.activeHumanoidAdapter;
    if (this.isGlbPilotActive && activeHumanoid) {
      return activeHumanoid.getHeadWorldPosition(out);
    }
    const activeQuad = this.activeQuadGlbAdapter;
    if (this.isGlbPilotActive && activeQuad) {
      return activeQuad.getHeadWorldPosition(out);
    }
    this.headSocket.updateWorldMatrix(true, false);
    return this.headSocket.getWorldPosition(out);
  }

  /** Returns the exact 3D world position of Mjölnir's raised Uru head (origin for lightning bolts!) */
  getMjolnirHeadWorldPosition(out = new THREE.Vector3()): THREE.Vector3 {
    const activeHumanoid = this.activeHumanoidAdapter;
    if (this.isGlbPilotActive && activeHumanoid) {
      return activeHumanoid.getMjolnirHeadWorldPosition(out);
    }
    if (this.mjolnirHeadSocket) {
      this.mjolnirHeadSocket.updateWorldMatrix(true, false);
      return this.mjolnirHeadSocket.getWorldPosition(out);
    }
    this.headSocket.updateWorldMatrix(true, false);
    return this.headSocket.getWorldPosition(out).add(new THREE.Vector3(0.28, 0.42, 0));
  }
}
