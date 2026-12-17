import * as THREE from 'three';
import lacyMirrorFaceUrl from '../../assets/lacy_mirror_face.webp';
import { FLOOR_HEIGHT } from '../../config/houseLayout';
import {
  buildGardenBirdMesh,
  buildGardenSquirrelMesh,
  buildInstancedGardenFlowerTemplates,
} from '../models/gardenLife';
import {
  LACY_PARCEL_STACK_DEFAULT_POS,
  buildLacyParcelStackMesh,
  updateLacyParcelStackMesh,
} from '../models/lacyParcel';
import { buildCoffeeMugMesh, buildMiloTugRopeMesh } from '../models/householdProps';
import { buildOpenBookMesh, type BookGenre } from '../models/arcadeAndBookshelf';
import {
  buildBreadLoafMesh,
  buildBreakfastPlateMesh,
  buildCerealBowlMesh,
  buildCerealBoxMesh,
  buildCheeseBlockMesh,
  buildChickenVegTrayMesh,
  buildDinnerPlateMesh,
  buildEggsAndSausagesMesh,
  buildFryingPanMesh,
  buildHamPackMesh,
  buildLunchSandwichPlateMesh,
  buildMilkJugMesh,
} from '../models/breakfastAndSinkProps';
import type {
  DirtySinkItem,
  DirtySinkVfxState,
  KitchenMealVfxState,
  KitchenPropItem,
} from '../../sim/activities/types';

export type GardenFlowerKind = 'yellow_flower' | 'red_rose' | 'candy_stick';
export type VfxFloorViewMode = 'downstairs' | 'upstairs' | 'both';

const MAX_GARDEN_FLOWERS = 64;
const _tmpFlowerDummy = new THREE.Object3D();

const _tmpBeamDir = new THREE.Vector3();
const _tmpBeamUp = new THREE.Vector3(0, 1, 0);
const _tmpLaserL = new THREE.Vector3();
const _tmpLaserR = new THREE.Vector3();
const _tmpLaserTgt = new THREE.Vector3();
const _tmpBeamOrigin = new THREE.Vector3();
const _tmpMirrorLightWorld = new THREE.Vector3();

/**
 * Owns all procedural 3D dollhouse & Set Scene VFX subsystems (Thor lightning & slam shockwave,
 * Olympus sunbeam & petals, Raja speedster ribbon & flames, Billie shield/radar/capture cage,
 * Super Milo flight & heat-vision lasers, bathroom/kitchen water taps, toilet pee & flush,
 * water spray mist, TP unravel mess, red laser pointer, Magic Bathroom Mirror + Lacey portrait,
 * garden flowers/robin/squirrel, and the zero-shader-recompile 2-light VFX pool).
 */
export class DollhouseVfxController {
  private readonly scene: THREE.Scene;
  private readonly vfxLightPrimary: THREE.PointLight;
  private readonly vfxLightSecondary: THREE.PointLight;
  private floorMode: VfxFloorViewMode = 'both';

  private policeLightActive = false;
  private policeLightPos = new THREE.Vector3();
  private policeLightBlueHot = true;
  private policeLightElapsed = 0;

  // Thor's Hammer (Mjölnir) room-wide 3D lightning storm & thunder flash VFX!
  private thorLightningGroup = new THREE.Group();
  private thorOriginGlow: THREE.Mesh;
  private thorShockwaveRing: THREE.Mesh;
  private thorBolts: Array<{
    outer: THREE.Line;
    inner: THREE.Line;
    outerPositions: Float32Array;
    innerPositions: Float32Array;
  }> = [];
  private thorLightningActive = false;
  private thorOrigin = new THREE.Vector3(8.5, 2.0, 2.8);
  private thorBoltRefreshTimer = 0;
  private thorStormElapsed = 0;

  // Outdoor Garden Life VFX: instanced yellow flowers / Rani's red roses / Milo candy sticks + robin & squirrel!
  private gardenFlowersGroup = new THREE.Group();
  private gardenFlowers: Array<{
    x: number;
    z: number;
    yaw: number;
    age: number;
    kind: GardenFlowerKind;
  }> = [];
  private gardenFlowerYellowInst: THREE.InstancedMesh;
  private gardenFlowerRoseInst: THREE.InstancedMesh;
  private gardenFlowerCandyStickInst: THREE.InstancedMesh;
  private gardenFlowerCandyAccentInst: THREE.InstancedMesh;
  private gardenFlowersDirty = false;
  private gardenBird: THREE.Group;
  private gardenBirdWingL: THREE.Object3D | null = null;
  private gardenBirdWingR: THREE.Object3D | null = null;
  private gardenBirdFlapping = false;
  private gardenBirdElapsed = 0;
  private gardenSquirrel: THREE.Group;
  private gardenSquirrelTail: THREE.Object3D | null = null;
  private gardenSquirrelLegsF: THREE.Object3D | null = null;
  private gardenSquirrelLegsB: THREE.Object3D | null = null;
  private gardenSquirrelBounding = false;
  private gardenSquirrelElapsed = 0;

  // Goddess Rani Olympus VFX: warm golden sunbeam pillar, glowing floor ring & tossed 3D flower petals!
  private olympusGroup = new THREE.Group();
  private olympusBeam: THREE.Mesh;
  private olympusFloorRing: THREE.Mesh;
  private olympusPetals: Array<{
    mesh: THREE.Mesh;
    phase: number;
    speed: number;
    throwerIdx: number;
    arcHeight: number;
    landOffsetX: number;
    landOffsetZ: number;
    spinX: number;
    spinY: number;
  }> = [];
  private olympusActive = false;
  private olympusCenter = new THREE.Vector3(8.75, 0, 2.75);
  private olympusThrowers: THREE.Vector3[] = [];
  private olympusElapsed = 0;

  // Raja Speedster VFX: electric gold + cyan 3D lightning ribbon trail & crackling speed sparks!
  private rajaSpeedGroup = new THREE.Group();
  private rajaTrailHistory: THREE.Vector3[] = [];
  private rajaTrailOuter: THREE.Line;
  private rajaTrailOuterPos: Float32Array;
  private rajaTrailInner: THREE.Line;
  private rajaTrailInnerPos: Float32Array;
  private rajaSpeedSparks: THREE.Mesh[] = [];
  private rajaSpeedActive = false;
  private rajaSpeedPos = new THREE.Vector3(8.75, 0.25, 2.75);
  private rajaSpeedElapsed = 0;

  // Billie Supreme Security Commander VFX: translucent cobalt-cyan dome + 360° rotating radar scan beam!
  private billieShieldGroup = new THREE.Group();
  private billieShieldDome: THREE.Mesh;
  private billieShieldWire: THREE.Mesh;
  private billieRadarSweep: THREE.Mesh;
  private billieRadarRing: THREE.Mesh;
  private billieShieldActive = false;
  private billieRedAlert = false;
  private billieCaptureActive = false;
  private billieShieldCenter = new THREE.Vector3(8.75, 0, 2.75);
  private billieCapturePos = new THREE.Vector3(8.75, 1.15, 2.75);
  private billieCaptureCage: THREE.Group;
  private billieTractorBeam: THREE.Mesh;
  private billieShieldElapsed = 0;

  // Super Milo 2m Aerial Flight VFX: sky-blue & gold stardust comet ribbon + ground launch halo!
  private miloFlightGroup = new THREE.Group();
  private miloFlightHistory: THREE.Vector3[] = [];
  private miloFlightLine: THREE.Line;
  private miloFlightLinePos: Float32Array;
  private miloFlightStars: THREE.Mesh[] = [];
  private miloLaunchRing: THREE.Mesh;
  private miloFlightActive = false;
  private miloFlightPos = new THREE.Vector3(8.75, 2.0, 2.75);
  private miloFlightCenter = new THREE.Vector3(8.75, 0, 2.75);
  private miloFlightElapsed = 0;

  // Super Milo Twin Heat-Vision Red Eye Lasers + Impact Flare!
  private miloLaserGroup = new THREE.Group();
  private miloLaserBeamL: THREE.Mesh;
  private miloLaserBeamR: THREE.Mesh;
  private miloLaserCoreL: THREE.Mesh;
  private miloLaserCoreR: THREE.Mesh;
  private miloLaserImpactFlare: THREE.Mesh;
  private miloLaserImpactPos = new THREE.Vector3();
  private miloLaserActive = false;
  private miloLaserElapsed = 0;

  // Kandy Superhero One-Knee Slam Shockwave Blast!
  private thorSlamGroup = new THREE.Group();
  private thorSlamRing: THREE.Mesh;
  private thorSlamShards: THREE.Mesh[] = [];
  private thorSlamTimer = 0;
  private thorSlamCenter = new THREE.Vector3(8.75, 0, 2.75);

  // Goddess Rani Royal Paw-Kiss Floating Hearts Burst!
  private pawKissGroup = new THREE.Group();
  private pawKissHearts: THREE.Mesh[] = [];
  private pawKissTimer = 0;
  private pawKissOrigin = new THREE.Vector3(8.75, 0.7, 2.75);

  // Raja Speedster Friction Flames STRICTLY on Living Room Pictures & Trading Card Displays (+ per-zone steam puffs on Reverse Run!)
  private rajaFlamesGroup = new THREE.Group();
  private rajaFlameClusters: Array<{
    group: THREE.Group;
    outer: THREE.Mesh;
    mid: THREE.Mesh;
    core: THREE.Mesh;
    ember: THREE.Mesh;
    steam: THREE.Mesh;
    stage: 1 | 2 | 3;
    lit: boolean;
    steamTimer: number;
    phase: number;
    basePos: THREE.Vector3;
  }> = [];
  private rajaFlamesLevel: 0 | 1 | 2 | 3 = 0;
  private rajaFlamesElapsed = 0;

  // Kandy Bathroom & Kitchen Water VFX (Bathroom Tap + Soap Bubbles, Kitchen Tap into Kettle, Toilet Pee Arc & Flush Swirl!)
  private bathTapGroup = new THREE.Group();
  private bathTapStream: THREE.Mesh | null = null;
  private bathTapSplash: THREE.Mesh | null = null;
  private bathSoapBubbles: THREE.Mesh[] = [];
  private bathTapActive = false;

  private kitchenTapGroup = new THREE.Group();
  private kitchenTapStream: THREE.Mesh | null = null;
  private kitchenTapSplash: THREE.Mesh | null = null;
  private kitchenTapActive = false;

  private peeStreamGroup = new THREE.Group();
  private peeStreamSplash: THREE.Mesh | null = null;
  private peeStreamActive = false;

  private toiletFlushGroup = new THREE.Group();
  private toiletFlushVortex: THREE.Mesh | null = null;
  private toiletFlushTimer = 0;
  private waterVfxElapsed = 0;

  // V2.63 Over-Bath Shower Spray Droplets, Wet Tub Ripple & Rising Warm Steam Puffs (0 PointLights!)
  private showerGroup = new THREE.Group();
  private showerDrops: Array<{
    mesh: THREE.Mesh;
    phase: number;
    spreadX: number;
    spreadZ: number;
    speed: number;
  }> = [];
  private showerSteamPuffs: Array<{
    mesh: THREE.Mesh;
    phase: number;
    baseX: number;
    baseZ: number;
    driftSpeed: number;
  }> = [];
  private showerRipple: THREE.Mesh | null = null;
  private showerActive = false;

  // Kandy Water Spray Bottle Mist Droplets VFX (for gently squirting cheeky Milo!)
  private waterSprayGroup = new THREE.Group();
  private waterSprayDrops: Array<{
    mesh: THREE.Mesh;
    spreadX: number;
    spreadY: number;
    phaseOffset: number;
  }> = [];
  private waterSprayTimer = 0;
  private waterSprayOrigin = new THREE.Vector3();
  private waterSprayTarget = new THREE.Vector3();

  // Raja Bathroom Toilet Paper Unravel Ribbon + Fluttering Tissue Confetti VFX!
  private tpMessGroup = new THREE.Group();
  private tpCascadeStrip: THREE.Mesh | null = null;
  private tpFloorSheets: THREE.Mesh[] = [];
  private tpScraps: Array<{
    mesh: THREE.Mesh;
    restX: number;
    restZ: number;
    phase: number;
    rotY: number;
  }> = [];
  private tpMessAmount = 0;
  private tpMessFluttering = false;
  private tpMessElapsed = 0;

  // Raja Red Laser Pointer Dot + Faint Laser Beam VFX!
  private redLaserGroup = new THREE.Group();
  private redLaserDot: THREE.Mesh | null = null;
  private redLaserHalo: THREE.Mesh | null = null;
  private redLaserDotPos = new THREE.Vector3();
  private redLaserBeam: THREE.Line | null = null;
  private redLaserBeamPos = new Float32Array(6);
  private redLaserActive = false;
  private redLaserElapsed = 0;

  // Queen Rani Enchanted Magic Bathroom Mirror VFX (Glowing Aura + High-Detail Lacy Portrait + Mirror Pee Stream & Drips!)
  private magicMirrorGroup = new THREE.Group();
  private magicMirrorBackdrop: THREE.Mesh | null = null;
  private magicMirrorBorderBars: THREE.Mesh[] = [];
  private magicMirrorLacyPlane: THREE.Mesh | null = null;
  private magicMirrorLacyLoaded = false;
  private magicMirrorLacyHalo: THREE.Mesh | null = null;
  private magicMirrorSparkles: Array<{ mesh: THREE.Mesh; ang: number; radX: number; radY: number; speed: number }> = [];
  private magicMirrorPeeGroup = new THREE.Group();
  private magicMirrorPeeSplash: THREE.Mesh | null = null;
  private magicMirrorPeeDrips: Array<{ mesh: THREE.Mesh; x: number; startY: number; phase: number }> = [];
  private magicMirrorGlow = 0;
  private magicMirrorLacyOpacity = 0;
  private magicMirrorPeeActive = false;
  private magicMirrorDripTimer = 0;
  private magicMirrorElapsed = 0;

  // V2.61 Brisk Sims Spin-Change Puff & Sparkle Cloud VFX (0 PointLights!)
  private outfitPuffGroup = new THREE.Group();
  private outfitPuffParticles: Array<{
    mesh: THREE.Mesh;
    dirX: number;
    dirY: number;
    dirZ: number;
    baseScale: number;
    isSparkle: boolean;
  }> = [];
  private outfitPuffTimer = 0;
  private outfitPuffFloor: 0 | 1 = 1;

  // Live stretched Rainbow Tug Rope prop between Milo & his cat partner during Living Room Tug-of-War!
  private tugRopeVfxGroup = new THREE.Group();
  private tugRopeVfxMesh: THREE.Group;
  private tugRopeActive = false;
  private tugRopeElapsed = 0;

  // Coffee Table parked open book VFX while Kandy handles an interruption mid-reading (V2.51)!
  private parkedBookVfxGroup = new THREE.Group();
  private parkedBookMeshes: Record<BookGenre, THREE.Group>;
  private parkedBookGenre: BookGenre | null = null;

  // V2.52 Kitchen Breakfast Prep, Hob Sizzling Pan + Steam, Coffee Table Meal & Dirty Sink Dish Stack + Suds (0 PointLights!)
  private kitchenCounterVfxGroup = new THREE.Group();
  private kitchenCounterMeshes: Partial<Record<KitchenPropItem, THREE.Group>> = {};
  private kitchenCounterActive = false;

  private kitchenHobPanVfxGroup = new THREE.Group();
  private hobPanEmptyMesh: THREE.Group;
  private hobPanSizzlingMesh: THREE.Group;
  private hobSteamPuffs: THREE.Mesh[] = [];
  private kitchenHobState: 'none' | 'empty' | 'cooking' | 'cooked' = 'none';
  private kitchenHobElapsed = 0;

  private kitchenOvenGlowGroup = new THREE.Group();
  private ovenGlowWindowMat: THREE.MeshBasicMaterial;
  private ovenSteamPuffs: THREE.Mesh[] = [];
  private kitchenOvenActive = false;
  private kitchenOvenElapsed = 0;

  private tableBreakfastVfxGroup = new THREE.Group();
  private tableBreakfastMeshes: Partial<Record<KitchenPropItem, THREE.Group>> = {};
  private tableBreakfastActive = false;

  private diningLunchVfxGroup = new THREE.Group();
  private diningLunchMeshes: Partial<Record<KitchenPropItem, THREE.Group>> = {};
  private diningLunchActive = false;

  private dirtySinkVfxGroup = new THREE.Group();
  private dirtySinkMeshes: Record<DirtySinkItem, THREE.Group>;
  private sinkSudsGroup = new THREE.Group();
  private sinkSudsBubbles: THREE.Mesh[] = [];
  private dirtySinkActive = false;
  private dirtySinkWashing = false;
  private dirtySinkElapsed = 0;

  // V2.65 Neighbour Lacy's Stacked Courier Parcels (0..3 boxes inside NE Front Door corner, 0 PointLights!)
  private lacyParcelStackGroup: THREE.Group;
  private lacyParcelStackCount = 0;

  constructor(
    scene: THREE.Scene,
    vfxLightPrimary: THREE.PointLight,
    vfxLightSecondary: THREE.PointLight
  ) {
    this.scene = scene;
    this.vfxLightPrimary = vfxLightPrimary;
    this.vfxLightSecondary = vfxLightSecondary;

    // Pre-allocate Thor Mjölnir lightning bolts & expanding shockwave ring (lit via pooled vfxLightPrimary)!
    this.thorLightningGroup.name = 'Thor_LightningStormVFX';
    this.thorLightningGroup.visible = false;

    this.thorOriginGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 12, 12),
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.88,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.thorLightningGroup.add(this.thorOriginGlow);

    const shockGeo = new THREE.RingGeometry(0.24, 0.42, 32);
    shockGeo.rotateX(-Math.PI / 2);
    this.thorShockwaveRing = new THREE.Mesh(
      shockGeo,
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.thorLightningGroup.add(this.thorShockwaveRing);

    const SEGMENTS = 10;
    const outerMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
    });
    const innerMat = new THREE.LineBasicMaterial({
      color: 0xf8fafc,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
    });
    for (let b = 0; b < 12; b++) {
      const outerPositions = new Float32Array(SEGMENTS * 3);
      const innerPositions = new Float32Array(SEGMENTS * 3);
      const outerGeo = new THREE.BufferGeometry();
      outerGeo.setAttribute('position', new THREE.BufferAttribute(outerPositions, 3));
      const innerGeo = new THREE.BufferGeometry();
      innerGeo.setAttribute('position', new THREE.BufferAttribute(innerPositions, 3));
      const outer = new THREE.Line(outerGeo, outerMat);
      const inner = new THREE.Line(innerGeo, innerMat);
      outer.frustumCulled = false;
      inner.frustumCulled = false;
      this.thorLightningGroup.add(outer, inner);
      this.thorBolts.push({ outer, inner, outerPositions, innerPositions });
    }
    this.scene.add(this.thorLightningGroup);

    // Pre-allocate live Rainbow Tug Rope stretched between Milo & Raja/Billie/Rani during Tug-of-War!
    this.tugRopeVfxGroup.name = 'Milo_LiveTugRopeVFX';
    this.tugRopeVfxGroup.visible = false;
    this.tugRopeVfxMesh = buildMiloTugRopeMesh();
    this.tugRopeVfxMesh.position.set(0, -0.028, -0.022); // Center rope shaft cleanly on local origin!
    this.tugRopeVfxGroup.add(this.tugRopeVfxMesh);
    this.scene.add(this.tugRopeVfxGroup);

    // Pre-allocate parked open books (Comic / IT Manual / Sport Book) for Coffee Table reading interruptions (0 PointLights!)
    this.parkedBookVfxGroup.name = 'CoffeeTable_ParkedBookVFX';
    this.parkedBookVfxGroup.visible = false;
    this.parkedBookMeshes = {
      comic_book: buildOpenBookMesh('comic_book'),
      it_manual: buildOpenBookMesh('it_manual'),
      sport_book: buildOpenBookMesh('sport_book'),
    };
    for (const genre of ['comic_book', 'it_manual', 'sport_book'] as const) {
      const m = this.parkedBookMeshes[genre];
      m.visible = false;
      this.parkedBookVfxGroup.add(m);
    }
    this.scene.add(this.parkedBookVfxGroup);

    // Pre-allocate V2.52 Kitchen Counter Prep, Hob Sizzling Pan + Steam, Coffee Table Breakfast & Dirty Sink VFX (0 PointLights!)
    this.kitchenCounterVfxGroup.name = 'KitchenMeal_CounterVFX';
    this.kitchenCounterVfxGroup.visible = false;
    // Open front-middle worktop strip strictly clear of kitchen_mug_2 (-0.14, 0.26) & Prop_MaggieTeapot (0.20, -0.10)!
    const counterSpecs: Array<[KitchenPropItem, () => THREE.Group, [number, number, number], number]> = [
      ['milk_jug', buildMilkJugMesh, [-0.14, 0.908, -0.24], 0],
      ['cereal_box', buildCerealBoxMesh, [-0.12, 0.908, 0.06], 0.12],
      ['cereal_bowl', () => buildCerealBowlMesh(true), [0.02, 0.908, -0.02], 0],
      ['eggs_and_sausages', buildEggsAndSausagesMesh, [-0.04, 0.908, 0.12], 0],
      ['frying_pan_empty', () => buildFryingPanMesh('empty'), [-0.04, 0.908, -0.12], Math.PI],
      ['breakfast_plate', () => buildBreakfastPlateMesh(true), [-0.02, 0.908, -0.04], 0],
      ['ham_pack', buildHamPackMesh, [-0.16, 0.908, -0.22], 0.12],
      ['cheese_block', buildCheeseBlockMesh, [-0.16, 0.908, -0.22], -0.15],
      ['bread_loaf', buildBreadLoafMesh, [-0.12, 0.908, 0.08], 0.08],
      ['lunch_plate_ham', () => buildLunchSandwichPlateMesh('ham', true), [0.02, 0.908, -0.04], 0],
      ['lunch_plate_cheese', () => buildLunchSandwichPlateMesh('cheese', true), [0.02, 0.908, -0.04], 0],
      ['lunch_coffee_mug', () => buildCoffeeMugMesh(0xd97706), [-0.16, 0.908, -0.04], 0],
      ['roast_tray_raw', () => buildChickenVegTrayMesh('raw'), [-0.04, 0.908, -0.02], 0.1],
      ['roast_tray_cooked', () => buildChickenVegTrayMesh('cooked'), [-0.04, 0.908, -0.02], 0.1],
      ['dinner_plate', () => buildDinnerPlateMesh(true), [0.04, 0.908, 0.1], 0],
    ];
    for (const [key, build, pos, ry] of counterSpecs) {
      const m = build();
      m.name = `CounterProp_${key}`;
      m.position.set(pos[0], pos[1], pos[2]);
      m.rotation.y = ry;
      m.visible = false;
      this.kitchenCounterVfxGroup.add(m);
      this.kitchenCounterMeshes[key] = m;
    }
    this.scene.add(this.kitchenCounterVfxGroup);

    this.kitchenHobPanVfxGroup.name = 'KitchenMeal_HobPanVFX';
    this.kitchenHobPanVfxGroup.visible = false;
    this.hobPanEmptyMesh = buildFryingPanMesh('empty');
    this.hobPanSizzlingMesh = buildFryingPanMesh('sizzling');
    this.hobPanEmptyMesh.visible = false;
    this.hobPanSizzlingMesh.visible = false;
    this.kitchenHobPanVfxGroup.add(this.hobPanEmptyMesh, this.hobPanSizzlingMesh);
    const hobSteamGeo = new THREE.SphereGeometry(0.036, 8, 8);
    for (let i = 0; i < 4; i++) {
      const puff = new THREE.Mesh(
        hobSteamGeo,
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        })
      );
      puff.visible = false;
      this.kitchenHobPanVfxGroup.add(puff);
      this.hobSteamPuffs.push(puff);
    }
    this.scene.add(this.kitchenHobPanVfxGroup);

    // V2.54 Built-in Double Oven Warm Emissive Glow + Vent Steam (strictly 0 PointLights!)
    this.kitchenOvenGlowGroup.name = 'KitchenMeal_OvenGlowVFX';
    this.kitchenOvenGlowGroup.visible = false;
    this.ovenGlowWindowMat = new THREE.MeshBasicMaterial({
      color: 0xff8c24,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const ovenGlassGlow = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.3), this.ovenGlowWindowMat);
    ovenGlassGlow.name = 'OvenGlow_WindowPane';
    ovenGlassGlow.position.set(-0.15, 0.27, 0.358);
    const ovenInnerBar = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 0.06),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    ovenInnerBar.position.set(-0.15, 0.36, 0.36);
    this.kitchenOvenGlowGroup.add(ovenGlassGlow, ovenInnerBar);
    const ovenSteamGeo = new THREE.SphereGeometry(0.042, 8, 8);
    for (let i = 0; i < 3; i++) {
      const puff = new THREE.Mesh(
        ovenSteamGeo,
        new THREE.MeshBasicMaterial({
          color: 0xfff7ed,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        })
      );
      puff.visible = false;
      this.kitchenOvenGlowGroup.add(puff);
      this.ovenSteamPuffs.push(puff);
    }
    this.scene.add(this.kitchenOvenGlowGroup);

    this.tableBreakfastVfxGroup.name = 'CoffeeTable_BreakfastVFX';
    this.tableBreakfastVfxGroup.visible = false;
    // Sofa-side centered zone strictly clear of ashtray (0.06, 0.14), cigarettes (0.30, 0.08), mug (-0.36, -0.14), & parked book (-0.02, -0.18)!
    const tableSpecs: Array<[KitchenPropItem, () => THREE.Group, [number, number, number], number]> = [
      ['breakfast_plate', () => buildBreakfastPlateMesh(true), [-0.14, 0.458, 0.22], 0],
      ['cereal_bowl', () => buildCerealBowlMesh(true), [-0.14, 0.458, 0.22], 0],
      ['milk_jug', buildMilkJugMesh, [-0.38, 0.458, 0.16], 0],
      ['eggs_and_sausages', buildEggsAndSausagesMesh, [-0.22, 0.458, 0.14], 0],
      ['frying_pan_empty', () => buildFryingPanMesh('empty'), [-0.22, 0.458, 0.14], Math.PI],
      ['cereal_box', buildCerealBoxMesh, [-0.38, 0.458, 0.14], 0.15],
      ['lunch_plate_ham', () => buildLunchSandwichPlateMesh('ham', true), [-0.14, 0.458, 0.22], 0],
      ['lunch_plate_cheese', () => buildLunchSandwichPlateMesh('cheese', true), [-0.14, 0.458, 0.22], 0],
      ['lunch_coffee_mug', () => buildCoffeeMugMesh(0xd97706), [-0.34, 0.458, 0.22], 0],
      ['dinner_plate', () => buildDinnerPlateMesh(true), [-0.14, 0.458, 0.22], 0],
      ['roast_tray_raw', () => buildChickenVegTrayMesh('raw'), [-0.22, 0.458, 0.14], 0],
      ['roast_tray_cooked', () => buildChickenVegTrayMesh('cooked'), [-0.22, 0.458, 0.14], 0],
    ];
    for (const [key, build, pos, ry] of tableSpecs) {
      const m = build();
      m.name = `TableBreakfast_${key}`;
      m.position.set(pos[0], pos[1], pos[2]);
      m.rotation.y = ry;
      m.visible = false;
      this.tableBreakfastVfxGroup.add(m);
      this.tableBreakfastMeshes[key] = m;
    }
    this.scene.add(this.tableBreakfastVfxGroup);

    // V2.54 Round Oak Pedestal Table Lunch VFX: open front wooden edge (`z = 0.40..0.43`, radius < 0.56 < 0.62m),
    // strictly clear of sage desk mat (`z <= 0.30`), keyboard, mouse, and `desk_mug` (`x = 0.45, z = 0.12`)!
    this.diningLunchVfxGroup.name = 'DiningTable_LunchVFX';
    this.diningLunchVfxGroup.visible = false;
    const diningSpecs: Array<[KitchenPropItem, () => THREE.Group, [number, number, number], number]> = [
      ['lunch_plate_ham', () => buildLunchSandwichPlateMesh('ham', true), [-0.08, 0.742, 0.47], 0],
      ['lunch_plate_cheese', () => buildLunchSandwichPlateMesh('cheese', true), [-0.08, 0.742, 0.47], 0],
      ['lunch_coffee_mug', () => buildCoffeeMugMesh(0xd97706), [0.18, 0.742, 0.42], -0.4],
      ['ham_pack', buildHamPackMesh, [-0.14, 0.742, 0.45], 0],
      ['cheese_block', buildCheeseBlockMesh, [-0.14, 0.742, 0.45], 0],
      ['bread_loaf', buildBreadLoafMesh, [0.12, 0.742, 0.45], 0],
      ['dinner_plate', () => buildDinnerPlateMesh(true), [-0.08, 0.742, 0.47], 0],
      ['breakfast_plate', () => buildBreakfastPlateMesh(true), [-0.08, 0.742, 0.47], 0],
      ['cereal_bowl', () => buildCerealBowlMesh(true), [-0.08, 0.742, 0.47], 0],
    ];
    for (const [key, build, pos, ry] of diningSpecs) {
      const m = build();
      m.name = `DiningLunch_${key}`;
      m.position.set(pos[0], pos[1], pos[2]);
      m.rotation.y = ry;
      m.visible = false;
      this.diningLunchVfxGroup.add(m);
      this.diningLunchMeshes[key] = m;
    }
    this.scene.add(this.diningLunchVfxGroup);

    this.dirtySinkVfxGroup.name = 'KitchenSink_DirtyDishesVFX';
    this.dirtySinkVfxGroup.visible = false;
    const dirtyBowl = buildCerealBowlMesh(false);
    dirtyBowl.name = 'SinkDirty_cereal_bowl';
    dirtyBowl.position.set(-0.02, 0.922, -0.02);
    dirtyBowl.visible = false;
    const dirtyPan = buildFryingPanMesh('dirty');
    dirtyPan.name = 'SinkDirty_frying_pan';
    dirtyPan.position.set(0.02, 0.928, 0.06);
    dirtyPan.rotation.set(-0.18, 0.5, 0.14); // Negative X tilts +Z handle UP resting cleanly on the sink rim!
    dirtyPan.visible = false;
    const dirtyPlate = buildBreakfastPlateMesh(false);
    dirtyPlate.name = 'SinkDirty_breakfast_plate';
    dirtyPlate.position.set(0.0, 0.935, -0.08);
    dirtyPlate.rotation.set(0.12, -0.35, -0.1);
    dirtyPlate.visible = false;
    const dirtyLunchPlate = buildLunchSandwichPlateMesh('ham', false);
    dirtyLunchPlate.name = 'SinkDirty_lunch_plate';
    dirtyLunchPlate.position.set(-0.03, 0.942, 0.04);
    dirtyLunchPlate.rotation.set(0.08, 0.25, 0.08);
    dirtyLunchPlate.visible = false;
    const dirtyRoastTray = buildChickenVegTrayMesh('dirty');
    dirtyRoastTray.name = 'SinkDirty_roast_tray';
    dirtyRoastTray.position.set(0.01, 0.926, 0.0);
    dirtyRoastTray.rotation.set(0.1, 0.3, -0.06);
    dirtyRoastTray.visible = false;
    const dirtyDinnerPlate = buildDinnerPlateMesh(false, false);
    dirtyDinnerPlate.name = 'SinkDirty_dinner_plate';
    dirtyDinnerPlate.position.set(0.02, 0.948, -0.04);
    dirtyDinnerPlate.rotation.set(0.14, -0.25, -0.08);
    dirtyDinnerPlate.visible = false;
    this.dirtySinkMeshes = {
      cereal_bowl: dirtyBowl,
      frying_pan: dirtyPan,
      breakfast_plate: dirtyPlate,
      lunch_plate: dirtyLunchPlate,
      roast_tray: dirtyRoastTray,
      dinner_plate: dirtyDinnerPlate,
    };
    this.dirtySinkVfxGroup.add(
      dirtyBowl,
      dirtyPan,
      dirtyPlate,
      dirtyLunchPlate,
      dirtyRoastTray,
      dirtyDinnerPlate
    );

    this.sinkSudsGroup.name = 'SinkWashingSuds';
    this.sinkSudsGroup.visible = false;
    const sudGeo = new THREE.SphereGeometry(0.026, 8, 8);
    for (let i = 0; i < 8; i++) {
      const bub = new THREE.Mesh(
        sudGeo,
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xe0f2fe : 0xffffff,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
        })
      );
      bub.position.set(
        ((i % 3) - 1) * 0.075,
        0.95 + (i % 4) * 0.025,
        (Math.floor(i / 3) - 1) * 0.075
      );
      this.sinkSudsGroup.add(bub);
      this.sinkSudsBubbles.push(bub);
    }
    this.dirtySinkVfxGroup.add(this.sinkSudsGroup);
    this.scene.add(this.dirtySinkVfxGroup);

    // V2.61 Brisk Sims Spin-Change Pastel Puff & Sparkle Cloud VFX (strictly 0 PointLights!)
    this.outfitPuffGroup.name = 'OutfitChangePuffVFX';
    this.outfitPuffGroup.visible = false;
    const cloudGeo = new THREE.IcosahedronGeometry(0.16, 1);
    const sparkleGeo = new THREE.OctahedronGeometry(0.055, 0);
    const cloudPalette = [0xf8fafc, 0xe0f2fe, 0xfef3c7, 0xfce7f3];
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const mat = new THREE.MeshBasicMaterial({
        color: cloudPalette[i % cloudPalette.length],
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      });
      const m = new THREE.Mesh(cloudGeo, mat);
      this.outfitPuffGroup.add(m);
      this.outfitPuffParticles.push({
        mesh: m,
        dirX: Math.cos(ang) * (0.48 + (i % 3) * 0.14),
        dirY: ((i % 4) - 1.5) * 0.24,
        dirZ: Math.sin(ang) * (0.48 + ((i + 1) % 3) * 0.14),
        baseScale: 0.72 + (i % 3) * 0.24,
        isSparkle: false,
      });
    }
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + 0.35;
      const mat = new THREE.MeshBasicMaterial({
        color: i % 2 === 0 ? 0xfde047 : 0x38bdf8,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      });
      const m = new THREE.Mesh(sparkleGeo, mat);
      this.outfitPuffGroup.add(m);
      this.outfitPuffParticles.push({
        mesh: m,
        dirX: Math.cos(ang) * 0.74,
        dirY: 0.15 + ((i % 3) - 1) * 0.36,
        dirZ: Math.sin(ang) * 0.74,
        baseScale: 0.85,
        isSparkle: true,
      });
    }
    this.scene.add(this.outfitPuffGroup);

    // Outdoor garden flowers (4 instanced pools for up to 64 yellow flowers, red roses & Milo candy sticks!)
    this.gardenFlowersGroup.name = 'Outdoor_GardenFlowers';
    const flowerTpls = buildInstancedGardenFlowerTemplates();
    const makeFlowerPool = (
      name: string,
      geo: THREE.BufferGeometry,
      mat: THREE.Material
    ): THREE.InstancedMesh => {
      const inst = new THREE.InstancedMesh(geo, mat, MAX_GARDEN_FLOWERS);
      inst.name = name;
      inst.count = 0;
      inst.castShadow = false;
      inst.receiveShadow = true;
      inst.frustumCulled = false;
      inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.gardenFlowersGroup.add(inst);
      return inst;
    };
    this.gardenFlowerYellowInst = makeFlowerPool(
      'GardenFlowers_YellowInstanced',
      flowerTpls.yellowGeo,
      flowerTpls.vertexColorMat
    );
    this.gardenFlowerRoseInst = makeFlowerPool(
      'GardenFlowers_RedRoseInstanced',
      flowerTpls.roseGeo,
      flowerTpls.vertexColorMat
    );
    this.gardenFlowerCandyStickInst = makeFlowerPool(
      'GardenFlowers_CandyStickInstanced',
      flowerTpls.candyStickGeo,
      flowerTpls.candyStripeMat
    );
    this.gardenFlowerCandyAccentInst = makeFlowerPool(
      'GardenFlowers_CandyAccentInstanced',
      flowerTpls.candyAccentGeo,
      flowerTpls.vertexColorMat
    );
    this.scene.add(this.gardenFlowersGroup);

    this.gardenBird = buildGardenBirdMesh();
    this.gardenBird.visible = false;
    this.gardenBirdWingL = this.gardenBird.getObjectByName('BirdWingL') ?? null;
    this.gardenBirdWingR = this.gardenBird.getObjectByName('BirdWingR') ?? null;
    this.scene.add(this.gardenBird);

    this.gardenSquirrel = buildGardenSquirrelMesh();
    this.gardenSquirrel.visible = false;
    this.gardenSquirrelTail = this.gardenSquirrel.getObjectByName('SquirrelTail') ?? null;
    this.gardenSquirrelLegsF = this.gardenSquirrel.getObjectByName('SquirrelLegsFront') ?? null;
    this.gardenSquirrelLegsB = this.gardenSquirrel.getObjectByName('SquirrelLegsBack') ?? null;
    this.scene.add(this.gardenSquirrel);

    // Pre-allocate Goddess Rani's Olympus Golden Sunbeam + 28 Tossed 3D Rose & Flower Petals!
    this.olympusGroup.name = 'Olympus_GoldenVFX';
    this.olympusGroup.visible = false;

    const beamGeo = new THREE.CylinderGeometry(0.45, 1.35, 3.6, 24, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.olympusBeam = new THREE.Mesh(beamGeo, beamMat);
    this.olympusBeam.position.set(0, 1.8, 0);
    this.olympusGroup.add(this.olympusBeam);

    const floorRingGeo = new THREE.RingGeometry(0.75, 1.12, 36);
    floorRingGeo.rotateX(-Math.PI / 2);
    const floorRingMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.olympusFloorRing = new THREE.Mesh(floorRingGeo, floorRingMat);
    this.olympusFloorRing.position.set(0, 0.04, 0);
    this.olympusGroup.add(this.olympusFloorRing);

    const petalPalette = [0xe11d48, 0xf43f5e, 0xfacc15, 0xfde047, 0xfff1f2, 0xfb7185];
    const petalGeo = new THREE.SphereGeometry(0.048, 8, 6);
    petalGeo.scale(1.25, 0.24, 0.85);
    for (let i = 0; i < 28; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: petalPalette[i % petalPalette.length],
        emissive: petalPalette[i % petalPalette.length],
        emissiveIntensity: 0.28,
        roughness: 0.45,
      });
      const mesh = new THREE.Mesh(petalGeo, mat);
      mesh.castShadow = false;
      this.olympusGroup.add(mesh);
      const ang = (i / 28) * Math.PI * 2;
      const rad = 0.28 + ((i * 37) % 10) * 0.085;
      this.olympusPetals.push({
        mesh,
        phase: (i / 28) % 1,
        speed: 0.52 + (i % 5) * 0.065,
        throwerIdx: i % 4,
        arcHeight: 1.05 + (i % 4) * 0.28,
        landOffsetX: Math.cos(ang) * rad,
        landOffsetZ: Math.sin(ang) * rad,
        spinX: 3.2 + (i % 3) * 1.4,
        spinY: 4.1 + (i % 4) * 1.1,
      });
    }
    this.scene.add(this.olympusGroup);

    // Pre-allocate Raja Speedster 3D Lightning Ribbon Trail & Sparks!
    this.rajaSpeedGroup.name = 'Raja_SpeedsterVFX';
    this.rajaSpeedGroup.visible = false;
    const TRAIL_PTS = 32;
    this.rajaTrailOuterPos = new Float32Array(TRAIL_PTS * 3);
    this.rajaTrailInnerPos = new Float32Array(TRAIL_PTS * 3);
    const rajaOuterGeo = new THREE.BufferGeometry();
    rajaOuterGeo.setAttribute('position', new THREE.BufferAttribute(this.rajaTrailOuterPos, 3));
    const rajaInnerGeo = new THREE.BufferGeometry();
    rajaInnerGeo.setAttribute('position', new THREE.BufferAttribute(this.rajaTrailInnerPos, 3));
    this.rajaTrailOuter = new THREE.Line(
      rajaOuterGeo,
      new THREE.LineBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
      })
    );
    this.rajaTrailInner = new THREE.Line(
      rajaInnerGeo,
      new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
      })
    );
    this.rajaTrailOuter.frustumCulled = false;
    this.rajaTrailInner.frustumCulled = false;
    this.rajaSpeedGroup.add(this.rajaTrailOuter, this.rajaTrailInner);
    const sparkGeo = new THREE.OctahedronGeometry(0.048, 0);
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(
        sparkGeo,
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xfef08a : 0x38bdf8,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      this.rajaSpeedGroup.add(m);
      this.rajaSpeedSparks.push(m);
    }
    this.scene.add(this.rajaSpeedGroup);

    // Pre-allocate Billie Supreme Security Commander Holographic Shield Dome & Radar Sweep!
    this.billieShieldGroup.name = 'Billie_SecurityDomeVFX';
    this.billieShieldGroup.visible = false;
    const domeGeo = new THREE.SphereGeometry(2.15, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
    this.billieShieldDome = new THREE.Mesh(
      domeGeo,
      new THREE.MeshBasicMaterial({
        color: 0x0ea5e9,
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const wireGeo = new THREE.IcosahedronGeometry(2.18, 2);
    this.billieShieldWire = new THREE.Mesh(
      wireGeo,
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        wireframe: true,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const radarSectorGeo = new THREE.CircleGeometry(2.85, 24, 0, Math.PI * 0.28);
    radarSectorGeo.rotateX(-Math.PI / 2);
    this.billieRadarSweep = new THREE.Mesh(
      radarSectorGeo,
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const radarRingGeo = new THREE.RingGeometry(0.45, 0.58, 36);
    radarRingGeo.rotateX(-Math.PI / 2);
    this.billieRadarRing = new THREE.Mesh(
      radarRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.6,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.billieShieldGroup.add(
      this.billieShieldDome,
      this.billieShieldWire,
      this.billieRadarSweep,
      this.billieRadarRing
    );

    // Commander Billie Holographic Containment Cage Sphere + Tractor Beam Ray for capturing Ginger Intruder!
    this.billieCaptureCage = new THREE.Group();
    this.billieCaptureCage.name = 'Billie_ContainmentCage';
    this.billieCaptureCage.visible = false;
    const cageShell = new THREE.Mesh(
      new THREE.SphereGeometry(0.48, 16, 12),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    const cageWire = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.51, 1),
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        wireframe: true,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const cageRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.53, 0.018, 8, 28),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    cageRing.rotation.x = Math.PI / 2;
    this.billieCaptureCage.add(cageShell, cageWire, cageRing);
    this.billieShieldGroup.add(this.billieCaptureCage);

    const beamCyl = new THREE.CylinderGeometry(0.14, 0.04, 1.0, 12, 1, true);
    this.billieTractorBeam = new THREE.Mesh(
      beamCyl,
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.billieTractorBeam.visible = false;
    this.billieShieldGroup.add(this.billieTractorBeam);

    this.scene.add(this.billieShieldGroup);

    // Pre-allocate Super Milo 2m Aerial Flight Stardust Comet Ribbon & Launch Halo!
    this.miloFlightGroup.name = 'Milo_SuperFlightVFX';
    this.miloFlightGroup.visible = false;
    const FLIGHT_PTS = 28;
    this.miloFlightLinePos = new Float32Array(FLIGHT_PTS * 3);
    const flightGeo = new THREE.BufferGeometry();
    flightGeo.setAttribute('position', new THREE.BufferAttribute(this.miloFlightLinePos, 3));
    this.miloFlightLine = new THREE.Line(
      flightGeo,
      new THREE.LineBasicMaterial({
        color: 0x60a5fa,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
      })
    );
    this.miloFlightLine.frustumCulled = false;
    this.miloFlightGroup.add(this.miloFlightLine);
    const starGeo = new THREE.OctahedronGeometry(0.055, 0);
    for (let i = 0; i < 18; i++) {
      const m = new THREE.Mesh(
        starGeo,
        new THREE.MeshBasicMaterial({
          color: i % 3 === 0 ? 0xfacc15 : i % 3 === 1 ? 0x93c5fd : 0xffffff,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      this.miloFlightGroup.add(m);
      this.miloFlightStars.push(m);
    }
    const launchRingGeo = new THREE.RingGeometry(0.5, 0.72, 32);
    launchRingGeo.rotateX(-Math.PI / 2);
    this.miloLaunchRing = new THREE.Mesh(
      launchRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0x60a5fa,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.miloFlightGroup.add(this.miloLaunchRing);
    this.scene.add(this.miloFlightGroup);

    // Pre-allocate Super Milo Twin Crimson Heat-Vision Eye Lasers + Impact Flare!
    this.miloLaserGroup.name = 'Milo_LaserEyesVFX';
    this.miloLaserGroup.visible = false;
    const laserOuterGeo = new THREE.CylinderGeometry(0.036, 0.052, 1.0, 10, 1, true);
    const laserCoreGeo = new THREE.CylinderGeometry(0.014, 0.02, 1.0, 8, 1, true);
    const laserOuterMat = new THREE.MeshBasicMaterial({
      color: 0xff1e42,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const laserCoreMat = new THREE.MeshBasicMaterial({
      color: 0xfff1f2,
      transparent: true,
      opacity: 0.98,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.miloLaserBeamL = new THREE.Mesh(laserOuterGeo, laserOuterMat);
    this.miloLaserBeamR = new THREE.Mesh(laserOuterGeo, laserOuterMat);
    this.miloLaserCoreL = new THREE.Mesh(laserCoreGeo, laserCoreMat);
    this.miloLaserCoreR = new THREE.Mesh(laserCoreGeo, laserCoreMat);
    this.miloLaserImpactFlare = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 1),
      new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.miloLaserGroup.add(
      this.miloLaserBeamL,
      this.miloLaserBeamR,
      this.miloLaserCoreL,
      this.miloLaserCoreR,
      this.miloLaserImpactFlare
    );
    this.scene.add(this.miloLaserGroup);

    // Pre-allocate Kandy Superhero One-Knee Slam Shockwave Blast!
    this.thorSlamGroup.name = 'Thor_SlamBlastVFX';
    this.thorSlamGroup.visible = false;
    const slamRingGeo = new THREE.RingGeometry(0.28, 0.62, 36);
    slamRingGeo.rotateX(-Math.PI / 2);
    this.thorSlamRing = new THREE.Mesh(
      slamRingGeo,
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.thorSlamGroup.add(this.thorSlamRing);
    const shardGeo = new THREE.OctahedronGeometry(0.075, 0);
    for (let i = 0; i < 10; i++) {
      const sh = new THREE.Mesh(
        shardGeo,
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xe0f2fe : 0xfacc15,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      this.thorSlamGroup.add(sh);
      this.thorSlamShards.push(sh);
    }
    this.scene.add(this.thorSlamGroup);

    // Pre-allocate Goddess Rani Royal Paw-Kiss Floating Pink/Gold Hearts Burst!
    this.pawKissGroup.name = 'PawKiss_HeartVFX';
    this.pawKissGroup.visible = false;
    const heartGeo = new THREE.OctahedronGeometry(0.062, 0);
    heartGeo.scale(1.1, 1.0, 0.55);
    const heartColors = [0xf43f8e, 0xfb7185, 0xfacc15, 0xf472b6, 0xfff1f2, 0xe11d48];
    for (let i = 0; i < 6; i++) {
      const hm = new THREE.Mesh(
        heartGeo,
        new THREE.MeshBasicMaterial({
          color: heartColors[i % heartColors.length],
          transparent: true,
          opacity: 0.95,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      this.pawKissGroup.add(hm);
      this.pawKissHearts.push(hm);
    }
    this.scene.add(this.pawKissGroup);

    // Pre-allocate Raja's 9 Small Stylized 3D Friction Flames STRICTLY on Living Room Pictures & Trading Card Displays!
    // (No blank walls or furniture — ordered cleanly along Raja's forward path so reverse run extinguishes 3 -> 2 -> 1 -> 0!)
    this.rajaFlamesGroup.name = 'Raja_FrictionFlamesVFX';
    this.rajaFlamesGroup.visible = false;

    const flameSpecs: Array<{ pos: [number, number, number]; stage: 1 | 2 | 3 }> = [
      // Stage 1: West Wall Kraven Comic Pictures & 3 Marvel Trading Card Display Cases
      { pos: [5.16, 1.56, 1.76], stage: 1 },  // West Wall — Kraven's Last Hunt Framed Comic Pictures
      { pos: [5.18, 0.88, 1.37], stage: 1 },  // West Wall — Moon Girl 5-Shelf Trading Card Display
      { pos: [5.18, 1.92, 1.08], stage: 1 },  // West Wall — Upper 39-Card Marvel Trading Card Display
      { pos: [5.18, 0.88, 0.55], stage: 1 },  // West Wall — Devil Dinosaur 5-Shelf Trading Card Display
      // Stage 2: North Stair Corner 2 Trading Card Display Cases
      { pos: [5.5, 1.24, 0.16], stage: 2 },   // North Stair Corner — Lower Autographed Trading Card Display
      { pos: [5.49, 2.08, 0.16], stage: 2 },  // North Stair Corner — Upper Parallel & ICONS Trading Card Display
      // Stage 3: North-East Living Room Pet Portrait Gallery Pictures
      { pos: [10.49, 2.12, 0.14], stage: 3 }, // NE Gallery — Raja Close-Up Portrait Picture
      { pos: [10.97, 1.54, 0.14], stage: 3 }, // NE Gallery — Multi-Cat Photo Collage Picture
      { pos: [11.52, 2.08, 0.14], stage: 3 }, // NE Gallery — Queen Rani in Grass Portrait Picture
    ];

    const outerFlameGeo = new THREE.ConeGeometry(0.115, 0.34, 7);
    const midFlameGeo = new THREE.ConeGeometry(0.075, 0.24, 6);
    const coreFlameGeo = new THREE.ConeGeometry(0.042, 0.14, 5);
    const emberGeo = new THREE.OctahedronGeometry(0.028, 0);
    const steamGeo = new THREE.SphereGeometry(0.085, 8, 8);

    const outerFlameMat = new THREE.MeshBasicMaterial({
      color: 0xff5a1f,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const midFlameMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const coreFlameMat = new THREE.MeshBasicMaterial({
      color: 0xfffbeb,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    flameSpecs.forEach((spec, idx) => {
      const grp = new THREE.Group();
      grp.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);

      const outer = new THREE.Mesh(outerFlameGeo, outerFlameMat);
      outer.position.y = 0.16;
      const mid = new THREE.Mesh(midFlameGeo, midFlameMat);
      mid.position.set(0.015, 0.12, 0.01);
      const core = new THREE.Mesh(coreFlameGeo, coreFlameMat);
      core.position.y = 0.075;
      const ember = new THREE.Mesh(emberGeo, midFlameMat);
      ember.position.y = 0.32;
      const steam = new THREE.Mesh(
        steamGeo,
        new THREE.MeshBasicMaterial({
          color: 0xe2e8f0,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        })
      );
      steam.visible = false;

      grp.add(outer, mid, core, ember, steam);
      grp.visible = false;
      this.rajaFlamesGroup.add(grp);
      this.rajaFlameClusters.push({
        group: grp,
        outer,
        mid,
        core,
        ember,
        steam,
        stage: spec.stage,
        lit: false,
        steamTimer: 0,
        phase: idx * 0.93,
        basePos: new THREE.Vector3(spec.pos[0], spec.pos[1], spec.pos[2]),
      });
    });
    this.scene.add(this.rajaFlamesGroup);

    // Pre-allocate Kandy Bathroom & Kitchen 3D Water Streams, Soap Bubbles, Pee Stream & Toilet Flush Swirl!
    const waterStreamMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const splashRingMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // 1. Bathroom Sink Running Tap Stream + Rising Iridescent Soap Bubbles
    this.bathTapGroup.name = 'Bathroom_RunningTapVFX';
    this.bathTapGroup.visible = false;
    const bathStream = new THREE.Mesh(
      new THREE.CylinderGeometry(0.0085, 0.0115, 0.125, 10),
      waterStreamMat
    );
    bathStream.position.set(-0.04, 0.92, -0.14);
    this.bathTapStream = bathStream;
    const bathSplash = new THREE.Mesh(new THREE.RingGeometry(0.012, 0.036, 16), splashRingMat);
    bathSplash.rotation.x = -Math.PI / 2;
    bathSplash.position.set(-0.04, 0.875, -0.14);
    this.bathTapSplash = bathSplash;
    this.bathTapGroup.add(bathStream, bathSplash);

    const bubbleGeo = new THREE.SphereGeometry(0.018, 10, 8);
    for (let i = 0; i < 6; i++) {
      const b = new THREE.Mesh(
        bubbleGeo,
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xe0f2fe : 0xf5d0fe,
          transparent: true,
          opacity: 0.65,
          depthWrite: false,
        })
      );
      b.position.set(-0.04, 0.93, -0.14);
      this.bathTapGroup.add(b);
      this.bathSoapBubbles.push(b);
    }
    this.scene.add(this.bathTapGroup);

    // 1b. V2.63 Over-Bath Shower Falling Spray Streaks, Wet Ripple & Rising Warm Steam Puffs (0 PointLights!)
    this.showerGroup.name = 'Bathroom_OverBathShowerVFX';
    this.showerGroup.visible = false;
    const dropGeo = new THREE.CylinderGeometry(0.0058, 0.0072, 0.16, 5);
    const dropMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });
    for (let i = 0; i < 28; i++) {
      const m = new THREE.Mesh(dropGeo, dropMat);
      m.rotation.z = -0.14; // Slant gently inward from shower head (+0.69) toward tub center (+0.44)
      const angle = (i / 28) * Math.PI * 2 * 3;
      const radius = 0.04 + ((i * 37) % 100) / 100 * 0.17;
      this.showerGroup.add(m);
      this.showerDrops.push({
        mesh: m,
        phase: (i / 28) % 1,
        spreadX: Math.cos(angle) * radius,
        spreadZ: Math.sin(angle) * radius,
        speed: 1.55 + ((i * 19) % 7) * 0.09,
      });
    }
    const rippleMesh = new THREE.Mesh(new THREE.RingGeometry(0.08, 0.24, 20), splashRingMat);
    rippleMesh.rotation.x = -Math.PI / 2;
    rippleMesh.position.set(0.46, 0.232, 0.0);
    this.showerRipple = rippleMesh;
    this.showerGroup.add(rippleMesh);

    const showerSteamGeo = new THREE.SphereGeometry(0.11, 9, 8);
    for (let i = 0; i < 14; i++) {
      const puff = new THREE.Mesh(
        showerSteamGeo,
        new THREE.MeshBasicMaterial({
          color: 0xf1f5f9,
          transparent: true,
          opacity: 0.28,
          depthWrite: false,
        })
      );
      const baseX = 0.18 + ((i * 29) % 10) * 0.068;
      const baseZ = -0.22 + ((i * 41) % 9) * 0.055;
      puff.position.set(baseX, 1.55, baseZ);
      this.showerGroup.add(puff);
      this.showerSteamPuffs.push({
        mesh: puff,
        phase: (i / 14) % 1,
        baseX,
        baseZ,
        driftSpeed: 0.28 + (i % 4) * 0.055,
      });
    }
    this.scene.add(this.showerGroup);

    // 2. Kitchen Sink Swan-Neck Running Tap Stream Pouring Into Kettle!
    this.kitchenTapGroup.name = 'Kitchen_RunningTapVFX';
    this.kitchenTapGroup.visible = false;
    const kitStream = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.013, 0.24, 10),
      waterStreamMat
    );
    kitStream.position.set(-0.05, 1.03, 0.3);
    this.kitchenTapStream = kitStream;
    const kitSplash = new THREE.Mesh(new THREE.RingGeometry(0.014, 0.042, 16), splashRingMat);
    kitSplash.rotation.x = -Math.PI / 2;
    kitSplash.position.set(-0.05, 0.92, 0.3);
    this.kitchenTapSplash = kitSplash;
    this.kitchenTapGroup.add(kitStream, kitSplash);
    this.scene.add(this.kitchenTapGroup);

    // 3. Standing Toilet 3-Second Arched Golden Stream Into Bowl!
    this.peeStreamGroup.name = 'Toilet_PeeStreamVFX';
    this.peeStreamGroup.visible = false;
    const peeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.47, 0.74, 0),
      new THREE.Vector3(0.32, 0.71, 0),
      new THREE.Vector3(0.16, 0.6, 0),
      new THREE.Vector3(0.03, 0.43, 0),
    ]);
    const peeTube = new THREE.Mesh(
      new THREE.TubeGeometry(peeCurve, 18, 0.0085, 8, false),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
      })
    );
    const peeSplash = new THREE.Mesh(
      new THREE.RingGeometry(0.014, 0.048, 16),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    peeSplash.rotation.x = -Math.PI / 2;
    peeSplash.position.set(0.03, 0.44, 0);
    this.peeStreamSplash = peeSplash;
    this.peeStreamGroup.add(peeTube, peeSplash);
    this.scene.add(this.peeStreamGroup);

    // 4. Toilet Flush Swirling Water Vortex Disc Inside Bowl!
    this.toiletFlushGroup.name = 'Toilet_FlushSwirlVFX';
    this.toiletFlushGroup.visible = false;
    const vortex = new THREE.Mesh(
      new THREE.RingGeometry(0.025, 0.13, 20),
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.76,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    vortex.rotation.x = -Math.PI / 2;
    vortex.position.set(0.03, 0.442, 0);
    const innerSwirl = new THREE.Mesh(
      new THREE.RingGeometry(0.015, 0.068, 16),
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    innerSwirl.rotation.x = -Math.PI / 2;
    innerSwirl.position.set(0.03, 0.445, 0);
    this.toiletFlushVortex = vortex;
    this.toiletFlushGroup.add(vortex, innerSwirl);
    this.scene.add(this.toiletFlushGroup);

    // 5. Kandy Water Spray Bottle Sparkling Mist Droplets Cone (for gently correcting cheeky Milo!)
    this.waterSprayGroup.name = 'Kandy_WaterSprayVFX';
    this.waterSprayGroup.visible = false;
    const sprayDropGeo = new THREE.SphereGeometry(0.022, 8, 8);
    for (let i = 0; i < 16; i++) {
      const m = new THREE.Mesh(
        sprayDropGeo,
        new THREE.MeshBasicMaterial({
          color: i % 3 === 0 ? 0xf0f9ff : 0x7dd3fc,
          transparent: true,
          opacity: 0.84,
          depthWrite: false,
        })
      );
      this.waterSprayGroup.add(m);
      const ang = (i / 16) * Math.PI * 2;
      const rad = 0.06 + (i % 4) * 0.048;
      this.waterSprayDrops.push({
        mesh: m,
        spreadX: Math.cos(ang) * rad,
        spreadY: Math.sin(ang) * rad * 0.85,
        phaseOffset: (i % 8) * 0.09,
      });
    }
    this.scene.add(this.waterSprayGroup);

    // 6. Raja Bathroom Toilet-Paper Unravel 3D Ribbon & Fluttering Tissue Scraps VFX!
    this.tpMessGroup.name = 'Raja_BathroomTPMessVFX';
    this.tpMessGroup.visible = false;
    const tpMat = new THREE.MeshStandardMaterial({
      color: 0xfbfbfa,
      roughness: 0.92,
      metalness: 0.01,
      side: THREE.DoubleSide,
    });
    // Vertical ribbon cascading down from the South-wall chrome toilet roll holder (0.72, FLOOR_HEIGHT+0.72, 4.91)
    const cascade = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.72, 0.008), tpMat);
    cascade.position.set(0.74, FLOOR_HEIGHT + 0.36, 4.86);
    cascade.rotation.x = -0.18;
    this.tpCascadeStrip = cascade;
    this.tpMessGroup.add(cascade);

    // 10 sequential wavy white floor sheets snaking across the Bathroom floor as Raja unravels!
    const ribbonPoints: Array<[number, number, number]> = [
      [0.82, 4.74, 0.25],
      [1.04, 4.64, 0.42],
      [1.26, 4.5, 0.52],
      [1.48, 4.34, 0.35],
      [1.68, 4.18, 0.15],
      [1.86, 4.02, -0.25],
      [2.02, 3.82, -0.58],
      [2.08, 3.58, -0.95],
      [1.94, 3.38, -1.45],
      [1.72, 3.28, -1.95],
    ];
    const sheetGeo = new THREE.BoxGeometry(0.125, 0.007, 0.27);
    for (let i = 0; i < ribbonPoints.length; i++) {
      const [rx, rz, ry] = ribbonPoints[i];
      const sh = new THREE.Mesh(sheetGeo, tpMat);
      sh.position.set(rx, FLOOR_HEIGHT + 0.012 + (i % 2) * 0.004, rz);
      sh.rotation.set((i % 2 === 0 ? 1 : -1) * 0.03, ry, 0);
      sh.visible = false;
      this.tpMessGroup.add(sh);
      this.tpFloorSheets.push(sh);
    }

    // 14 fluttering shredded white tissue confetti scraps!
    const scrapGeo = new THREE.BoxGeometry(0.088, 0.006, 0.072);
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2;
      const rad = 0.24 + (i % 4) * 0.2;
      const restX = 1.48 + Math.cos(ang) * rad;
      const restZ = 4.05 + Math.sin(ang) * rad;
      const sc = new THREE.Mesh(scrapGeo, tpMat);
      sc.position.set(restX, FLOOR_HEIGHT + 0.014, restZ);
      sc.rotation.y = ang;
      this.tpMessGroup.add(sc);
      this.tpScraps.push({ mesh: sc, restX, restZ, phase: i * 0.67, rotY: ang });
    }
    this.scene.add(this.tpMessGroup);

    // 7. Raja Glowing Red Laser Pointer Dot + Additive Halo + Faint Red Aiming Beam VFX!
    this.redLaserGroup.name = 'Raja_RedLaserDotVFX';
    this.redLaserGroup.visible = false;
    const dotMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.034, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xff1e38 })
    );
    const haloMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.036, 0.095, 22),
      new THREE.MeshBasicMaterial({
        color: 0xff2244,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    haloMesh.rotation.x = -Math.PI / 2;
    const redLaserBeamGeo = new THREE.BufferGeometry();
    redLaserBeamGeo.setAttribute('position', new THREE.BufferAttribute(this.redLaserBeamPos, 3));
    const beamLine = new THREE.Line(
      redLaserBeamGeo,
      new THREE.LineBasicMaterial({
        color: 0xff2244,
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
      })
    );
    beamLine.frustumCulled = false;
    this.redLaserDot = dotMesh;
    this.redLaserHalo = haloMesh;
    this.redLaserBeam = beamLine;
    this.redLaserGroup.add(dotMesh, haloMesh, beamLine);
    this.scene.add(this.redLaserGroup);

    // 8. Queen Rani Enchanted Magic Bathroom Mirror VFX (Violet/Gold Glow + High-Detail Lacy Face + Mirror Pee Stream!)
    this.magicMirrorGroup.name = 'Rani_MagicMirrorVFX';
    this.magicMirrorGroup.visible = false;

    const mirrorX = -0.11;
    const mirrorY = 1.47;
    const mirrorZ = -0.376; // 1.1cm proud of bathroom_sink mirror glass (-0.387) — zero z-fighting!

    // Enchanted shimmering mystic backdrop over the mirror glass
    const backdropMat = new THREE.MeshBasicMaterial({
      color: 0x3b1d6e,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 1.15), backdropMat);
    backdrop.name = 'MagicMirror_GlowBackdrop';
    backdrop.position.set(mirrorX, mirrorY, mirrorZ);
    this.magicMirrorBackdrop = backdrop;
    this.magicMirrorGroup.add(backdrop);

    // Glowing enchanted gold-lavender mirror perimeter border bars
    const borderMat = new THREE.MeshBasicMaterial({
      color: 0xe9d5ff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const borderSpecs: Array<[number, number, number, number]> = [
      [0.98, 0.032, mirrorX, mirrorY + 0.575], // Top
      [0.98, 0.032, mirrorX, mirrorY - 0.575], // Bottom
      [0.032, 1.18, mirrorX - 0.475, mirrorY], // Left
      [0.032, 1.18, mirrorX + 0.475, mirrorY], // Right
    ];
    for (const [bw, bh, bx, by] of borderSpecs) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), borderMat.clone());
      bar.position.set(bx, by, mirrorZ + 0.004);
      this.magicMirrorGroup.add(bar);
      this.magicMirrorBorderBars.push(bar);
    }

    // Soft golden radiant beauty halo directly behind Lacy's glowing face
    const lacyHaloMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const lacyHalo = new THREE.Mesh(new THREE.CircleGeometry(0.46, 28), lacyHaloMat);
    lacyHalo.position.set(mirrorX, mirrorY + 0.02, mirrorZ + 0.005);
    this.magicMirrorLacyHalo = lacyHalo;
    this.magicMirrorGroup.add(lacyHalo);

    // Lazy-load compact WebP Lacey mirror portrait on first Magic Mirror activation (saves boot download & GPU texture!)
    const lacyMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const lacyPlane = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 1.06), lacyMat);
    lacyPlane.name = 'MagicMirror_LacyFace';
    lacyPlane.position.set(mirrorX, mirrorY, mirrorZ + 0.01);
    this.magicMirrorLacyPlane = lacyPlane;
    this.magicMirrorGroup.add(lacyPlane);

    // 14 twinkling fairy-tale beauty sparkles orbiting around the enchanted mirror & Lacy's face!
    const mSparkGeo = new THREE.OctahedronGeometry(0.026, 0);
    for (let i = 0; i < 14; i++) {
      const sp = new THREE.Mesh(
        mSparkGeo,
        new THREE.MeshBasicMaterial({
          color: i % 3 === 0 ? 0xffffff : i % 2 === 0 ? 0xfde047 : 0xe879f9,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      sp.position.set(mirrorX, mirrorY, mirrorZ + 0.025);
      this.magicMirrorGroup.add(sp);
      this.magicMirrorSparkles.push({
        mesh: sp,
        ang: (i / 14) * Math.PI * 2,
        radX: 0.32 + (i % 3) * 0.08,
        radY: 0.38 + (i % 4) * 0.075,
        speed: 1.05 + (i % 3) * 0.38,
      });
    }

    // Rani's outraged arched golden pee spray directly onto the mirror glass + sliding droplets!
    this.magicMirrorPeeGroup.name = 'Rani_MirrorPeeVFX';
    this.magicMirrorPeeGroup.visible = false;
    const mirrorPeeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.08, 1.05, -0.02),
      new THREE.Vector3(-0.09, 1.15, -0.14),
      new THREE.Vector3(-0.1, 1.18, -0.26),
      new THREE.Vector3(mirrorX, 1.13, mirrorZ + 0.015),
    ]);
    const mirrorPeeTube = new THREE.Mesh(
      new THREE.TubeGeometry(mirrorPeeCurve, 16, 0.0085, 8, false),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.84,
        depthWrite: false,
      })
    );
    const mirrorPeeSplash = new THREE.Mesh(
      new THREE.RingGeometry(0.014, 0.052, 16),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    mirrorPeeSplash.position.set(mirrorX, 1.13, mirrorZ + 0.018);
    this.magicMirrorPeeSplash = mirrorPeeSplash;
    this.magicMirrorPeeGroup.add(mirrorPeeTube, mirrorPeeSplash);
    this.magicMirrorGroup.add(this.magicMirrorPeeGroup);

    // 4 glistening golden droplets sliding downward on the mirror glass!
    const dripGeo = new THREE.SphereGeometry(0.016, 8, 8);
    dripGeo.scale(0.85, 1.45, 0.5);
    for (let i = 0; i < 4; i++) {
      const dr = new THREE.Mesh(
        dripGeo,
        new THREE.MeshBasicMaterial({
          color: 0xfde047,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        })
      );
      const dx = mirrorX + (i - 1.5) * 0.065;
      const startY = 1.14 - (i % 2) * 0.03;
      dr.position.set(dx, startY, mirrorZ + 0.019);
      dr.visible = false;
      this.magicMirrorGroup.add(dr);
      this.magicMirrorPeeDrips.push({ mesh: dr, x: dx, startY, phase: i * 0.25 });
    }

    this.scene.add(this.magicMirrorGroup);

    // V2.65 Neighbour Lacy's Stacked Courier Parcels (0..3 boxes at NE Front Door hallway corner, 0 PointLights!)
    this.lacyParcelStackGroup = buildLacyParcelStackMesh();
    this.lacyParcelStackGroup.position.set(
      LACY_PARCEL_STACK_DEFAULT_POS.x,
      LACY_PARCEL_STACK_DEFAULT_POS.y,
      LACY_PARCEL_STACK_DEFAULT_POS.z
    );
    this.lacyParcelStackGroup.visible = false;
    this.scene.add(this.lacyParcelStackGroup);
  }

  setFloorMode(mode: VfxFloorViewMode): void {
    this.floorMode = mode;
    const showDownstairs = mode !== 'upstairs';
    if (this.parkedBookGenre) {
      this.parkedBookVfxGroup.visible = showDownstairs;
    }
    if (this.kitchenCounterActive) {
      this.kitchenCounterVfxGroup.visible = showDownstairs;
    }
    if (this.kitchenHobState !== 'none') {
      this.kitchenHobPanVfxGroup.visible = showDownstairs;
    }
    if (this.kitchenOvenActive) {
      this.kitchenOvenGlowGroup.visible = showDownstairs;
    }
    if (this.tableBreakfastActive) {
      this.tableBreakfastVfxGroup.visible = showDownstairs;
    }
    if (this.diningLunchActive) {
      this.diningLunchVfxGroup.visible = showDownstairs;
    }
    if (this.dirtySinkActive) {
      this.dirtySinkVfxGroup.visible = showDownstairs;
    }
    if (this.lacyParcelStackCount > 0) {
      this.lacyParcelStackGroup.visible = showDownstairs;
    }
    if (this.showerActive) {
      this.showerGroup.visible = mode !== 'downstairs';
    }
    if (this.bathTapActive) {
      this.bathTapGroup.visible = mode !== 'downstairs';
    }
    if (this.peeStreamActive) {
      this.peeStreamGroup.visible = mode !== 'downstairs';
    }
    if (
      this.magicMirrorGlow > 0.01 ||
      this.magicMirrorLacyOpacity > 0.01 ||
      this.magicMirrorPeeActive ||
      this.magicMirrorDripTimer > 0
    ) {
      this.magicMirrorGroup.visible = mode !== 'downstairs';
      this.magicMirrorPeeGroup.visible = this.magicMirrorPeeActive && mode !== 'downstairs';
    }
  }

  /**
   * Pops up a cute 3D yellow flower (Raja/Billie), small red rose (Queen Rani), or
   * red-and-white striped candy stick (Milo!) right on the green grass lawn (`y = -0.11m`)!
   */
  spawnGardenFlower(kind: GardenFlowerKind, x: number, z: number): void {
    this.gardenFlowers.push({
      kind,
      x,
      z,
      yaw: Math.random() * Math.PI * 2,
      age: 0,
    });

    // Generous meadow cap of 64 lawn flowers & roses so blooms noticeably accumulate over time!
    while (this.gardenFlowers.length > MAX_GARDEN_FLOWERS) {
      this.gardenFlowers.shift();
    }
    this.gardenFlowersDirty = true;
    this.syncGardenFlowerInstances();
  }

  clearGardenFlowers(): void {
    this.gardenFlowers = [];
    this.gardenFlowersDirty = false;
    this.gardenFlowerYellowInst.count = 0;
    this.gardenFlowerRoseInst.count = 0;
    this.gardenFlowerCandyStickInst.count = 0;
    this.gardenFlowerCandyAccentInst.count = 0;
    this.gardenFlowerYellowInst.instanceMatrix.needsUpdate = true;
    this.gardenFlowerRoseInst.instanceMatrix.needsUpdate = true;
    this.gardenFlowerCandyStickInst.instanceMatrix.needsUpdate = true;
    this.gardenFlowerCandyAccentInst.instanceMatrix.needsUpdate = true;
  }

  private syncGardenFlowerInstances(): void {
    let yIdx = 0;
    let rIdx = 0;
    let cIdx = 0;

    for (const f of this.gardenFlowers) {
      let scale = 1.0;
      if (f.age <= 0) {
        scale = 0.01;
      } else if (f.age < 0.55) {
        const t = Math.min(1, f.age / 0.45);
        const pop = t < 0.72 ? (t / 0.72) * 1.22 : 1.22 - ((t - 0.72) / 0.28) * 0.22;
        scale = Math.max(0.01, pop);
      }
      _tmpFlowerDummy.position.set(f.x, -0.11, f.z);
      _tmpFlowerDummy.rotation.set(0, f.yaw, 0);
      _tmpFlowerDummy.scale.setScalar(scale);
      _tmpFlowerDummy.updateMatrix();

      if (f.kind === 'red_rose') {
        this.gardenFlowerRoseInst.setMatrixAt(rIdx++, _tmpFlowerDummy.matrix);
      } else if (f.kind === 'candy_stick') {
        this.gardenFlowerCandyStickInst.setMatrixAt(cIdx, _tmpFlowerDummy.matrix);
        this.gardenFlowerCandyAccentInst.setMatrixAt(cIdx, _tmpFlowerDummy.matrix);
        cIdx++;
      } else {
        this.gardenFlowerYellowInst.setMatrixAt(yIdx++, _tmpFlowerDummy.matrix);
      }
    }

    this.gardenFlowerYellowInst.count = yIdx;
    this.gardenFlowerRoseInst.count = rIdx;
    this.gardenFlowerCandyStickInst.count = cIdx;
    this.gardenFlowerCandyAccentInst.count = cIdx;
    this.gardenFlowerYellowInst.instanceMatrix.needsUpdate = true;
    this.gardenFlowerRoseInst.instanceMatrix.needsUpdate = true;
    this.gardenFlowerCandyStickInst.instanceMatrix.needsUpdate = true;
    this.gardenFlowerCandyAccentInst.instanceMatrix.needsUpdate = true;
    this.gardenFlowersDirty = false;
  }

  /** Updates the 3D outdoor garden robin chased by cats across the green grass! */
  setGardenBirdState(
    active: boolean,
    pos?: { x: number; y: number; z: number },
    yaw = 0,
    flapping = false
  ): void {
    this.gardenBird.visible = active;
    this.gardenBirdFlapping = flapping;
    if (active && pos) {
      this.gardenBird.position.set(pos.x, pos.y, pos.z);
      this.gardenBird.rotation.y = yaw;
    }
  }

  /** Updates the 3D cheeky outdoor garden squirrel chased by cats across the green grass! */
  setGardenSquirrelState(
    active: boolean,
    pos?: { x: number; y: number; z: number },
    yaw = 0,
    bounding = false
  ): void {
    this.gardenSquirrel.visible = active;
    this.gardenSquirrelBounding = bounding;
    if (active && pos) {
      this.gardenSquirrel.position.set(pos.x, pos.y, pos.z);
      this.gardenSquirrel.rotation.y = yaw;
    }
  }

  /** Updates Officer Billie's pooled Police Halo red/blue strobe PointLight (zero shader recompiles!). */
  setPoliceLightState(
    active: boolean,
    pos?: { x: number; y: number; z: number },
    blueHot?: boolean
  ): void {
    this.policeLightActive = active;
    if (pos) {
      this.policeLightPos.set(pos.x, pos.y + 0.52, pos.z);
    }
    if (blueHot !== undefined) {
      this.policeLightBlueHot = blueHot;
    }
  }

  /**
   * Activates or stops the room-wide 3D electric lightning storm shooting from Mjölnir!
   */
  setThorLightning(active: boolean, origin?: { x: number; y: number; z: number }): void {
    if (origin) {
      this.thorOrigin.set(origin.x, origin.y, origin.z);
    }
    if (active && !this.thorLightningActive) {
      this.thorStormElapsed = 0;
      this.thorBoltRefreshTimer = 0;
      this.regenerateThorBolts();
    }
    this.thorLightningActive = active;
    this.thorLightningGroup.visible = active;
  }

  /**
   * Activates or stops Goddess Rani's golden Olympus sunbeam & continuous flower/rose petal shower
   * tossed in parabolic arcs from every bowing devotee toward center stage!
   */
  setOlympusVFX(
    active: boolean,
    center?: { x: number; y: number; z: number },
    throwers?: ReadonlyArray<{ x: number; y: number; z: number }>
  ): void {
    if (center) {
      this.olympusCenter.set(center.x, center.y, center.z);
    }
    if (throwers && throwers.length > 0) {
      this.olympusThrowers = throwers.map((p) => new THREE.Vector3(p.x, p.y + 0.55, p.z));
    }
    if (active && !this.olympusActive) {
      this.olympusElapsed = 0;
    }
    this.olympusActive = active;
    this.olympusGroup.visible = active;
  }

  /** Toggles Raja's electric gold & cyan Speedster Lightning Trail following his 3D wall/furniture run! */
  setRajaSpeedVFX(active: boolean, pos?: { x: number; y: number; z: number }): void {
    if (pos) {
      this.rajaSpeedPos.set(pos.x, pos.y + 0.22, pos.z);
    }
    if (active && !this.rajaSpeedActive) {
      this.rajaSpeedElapsed = 0;
      this.rajaTrailHistory = [];
      for (let i = 0; i < 32; i++) {
        this.rajaTrailHistory.push(this.rajaSpeedPos.clone());
      }
    }
    this.rajaSpeedActive = active;
    this.rajaSpeedGroup.visible = active;
  }

  /**
   * Toggles Billie's holographic Security Commander Shield Dome & 360° Radar Sweep!
   * Supports flashing RED ALERT mode and a glowing cyan Tractor-Beam Containment Cage
   * lifting the Ginger Intruder Cat right into mid-air!
   */
  setBillieShieldVFX(
    active: boolean,
    center?: { x: number; y: number; z: number },
    redAlert = false,
    capturePos?: { x: number; y: number; z: number }
  ): void {
    if (center) {
      this.billieShieldCenter.set(center.x, center.y, center.z);
    }
    if (active && !this.billieShieldActive) {
      this.billieShieldElapsed = 0;
    }
    this.billieShieldActive = active;
    this.billieRedAlert = active && redAlert;
    this.billieCaptureActive = active && Boolean(capturePos);
    if (capturePos) {
      this.billieCapturePos.set(capturePos.x, capturePos.y + 0.25, capturePos.z);
    }
    this.billieShieldGroup.visible = active;
    this.billieCaptureCage.visible = this.billieCaptureActive;
    this.billieTractorBeam.visible = this.billieCaptureActive;
  }

  /** Fires Super Milo's blazing twin crimson heat-vision laser beams straight from his two eyes onto Queen Rani! */
  setMiloLaserVFX(
    active: boolean,
    eyeL?: { x: number; y: number; z: number },
    eyeR?: { x: number; y: number; z: number },
    target?: { x: number; y: number; z: number }
  ): void {
    this.miloLaserActive = active;
    this.miloLaserGroup.visible = active;
    if (!active) {
      return;
    }
    if (eyeL && eyeR && target) {
      _tmpLaserL.set(eyeL.x, eyeL.y, eyeL.z);
      _tmpLaserR.set(eyeR.x, eyeR.y, eyeR.z);
      _tmpLaserTgt.set(target.x, target.y, target.z);
      this.orientBeamMesh(this.miloLaserBeamL, _tmpLaserL, _tmpLaserTgt);
      this.orientBeamMesh(this.miloLaserCoreL, _tmpLaserL, _tmpLaserTgt);
      this.orientBeamMesh(this.miloLaserBeamR, _tmpLaserR, _tmpLaserTgt);
      this.orientBeamMesh(this.miloLaserCoreR, _tmpLaserR, _tmpLaserTgt);
      this.miloLaserImpactFlare.position.copy(_tmpLaserTgt);
      this.miloLaserImpactPos.set(_tmpLaserTgt.x, _tmpLaserTgt.y + 0.35, _tmpLaserTgt.z);
    }
  }

  private orientBeamMesh(mesh: THREE.Mesh, from: THREE.Vector3, to: THREE.Vector3): void {
    _tmpBeamDir.subVectors(to, from);
    const len = Math.max(0.05, _tmpBeamDir.length());
    mesh.position.copy(from).addScaledVector(_tmpBeamDir, 0.5);
    mesh.scale.set(1, len, 1);
    mesh.quaternion.setFromUnitVectors(_tmpBeamUp, _tmpBeamDir.normalize());
  }

  /** Triggers an expanding superhero one-knee impact shockwave blast along the Living Room floor! */
  triggerThorSlamShockwave(pos: { x: number; y: number; z: number }): void {
    this.thorSlamCenter.set(pos.x, 0.05, pos.z);
    this.thorSlamTimer = 1.1;
    this.thorSlamGroup.visible = true;
  }

  /** Triggers a cute floating pink-gold 3D hearts burst when a subject kisses Goddess Rani's extended paw! */
  triggerPawKissHeart(pos: { x: number; y: number; z: number }): void {
    this.pawKissOrigin.set(pos.x, Math.max(0.55, pos.y + 0.55), pos.z);
    this.pawKissTimer = 1.15;
    this.pawKissGroup.visible = true;
  }

  /**
   * Controls Raja's small cartoon friction flames STRICTLY on Living Room Pictures & Trading Card Displays:
   * - `0`: all extinguished (triggers rising white steam puffs on any just-extinguished stage!)
   * - `1`: Stage 1 — West Wall Kraven Comic Pictures & 3 Trading Card Displays
   * - `2`: Stages 1..2 — adds North Stair Corner 2 Trading Card Displays
   * - `3`: Stages 1..3 — adds NE Living Room Pet Portrait Gallery Pictures (all 9!)
   * Stepping down (`3 -> 2 -> 1 -> 0`) during Raja's reverse run extinguishes each zone in reverse order with steam!
   */
  setRajaFlamesLevel(level: 0 | 1 | 2 | 3): void {
    if (level === this.rajaFlamesLevel) return;
    this.rajaFlamesLevel = level;
    let anyVisible = false;

    for (const c of this.rajaFlameClusters) {
      const shouldBeLit = c.stage <= level;
      if (shouldBeLit) {
        c.lit = true;
        c.steamTimer = 0;
        c.group.visible = true;
        c.outer.visible = true;
        c.mid.visible = true;
        c.core.visible = true;
        c.ember.visible = true;
        c.steam.visible = false;
        anyVisible = true;
      } else if (c.lit) {
        // Just extinguished by Raja's reverse speed-force pass — puff white steam right off this picture/display!
        c.lit = false;
        c.steamTimer = 1.1;
        c.outer.visible = false;
        c.mid.visible = false;
        c.core.visible = false;
        c.ember.visible = false;
        c.steam.visible = true;
        c.steam.position.set(0, 0.1, 0);
        c.steam.scale.setScalar(0.55);
        (c.steam.material as THREE.MeshBasicMaterial).opacity = 0.52;
        c.group.visible = true;
        anyVisible = true;
      } else if (c.steamTimer > 0) {
        anyVisible = true;
      } else {
        c.group.visible = false;
      }
    }

    this.rajaFlamesGroup.visible = anyVisible;
  }

  /** Updates Kandy's Bathroom Sink running tap + soap bubbles (respects Downstairs cutaway mode!) */
  setBathroomTapVFX(
    active: boolean,
    sinkCenter?: { x: number; y: number; z: number },
    rotationDeg = 0
  ): void {
    this.bathTapActive = active;
    if (sinkCenter) {
      this.bathTapGroup.position.set(sinkCenter.x, sinkCenter.y, sinkCenter.z);
      this.bathTapGroup.rotation.y = (-rotationDeg * Math.PI) / 180;
    }
    this.bathTapGroup.visible = active && this.floorMode !== 'downstairs';
  }

  /** Updates Kandy's Kitchen Sink swan-neck running tap pouring straight into his held kettle! */
  setKitchenTapVFX(
    active: boolean,
    sinkCenter?: { x: number; y: number; z: number },
    rotationDeg = 0
  ): void {
    this.kitchenTapActive = active;
    if (sinkCenter) {
      this.kitchenTapGroup.position.set(sinkCenter.x, sinkCenter.y, sinkCenter.z);
      this.kitchenTapGroup.rotation.y = (-rotationDeg * Math.PI) / 180;
    }
    this.kitchenTapGroup.visible = active && this.floorMode !== 'upstairs';
  }

  /** Toggles Kandy's Over-Bath Shower sparkling spray streaks, wet tub ripple & rising warm steam puffs (0 PointLights)! */
  setShowerVFX(
    active: boolean,
    tubCenter?: { x: number; y: number; z: number },
    rotationDeg = 0
  ): void {
    this.showerActive = active;
    if (tubCenter) {
      this.showerGroup.position.set(tubCenter.x, tubCenter.y, tubCenter.z);
      this.showerGroup.rotation.y = (-rotationDeg * Math.PI) / 180;
    }
    this.showerGroup.visible = active && this.floorMode !== 'downstairs';
  }

  /** Toggles Kandy's 3-second arched golden stream into the upstairs toilet bowl! */
  setToiletPeeVFX(
    active: boolean,
    toiletCenter?: { x: number; y: number; z: number },
    rotationDeg = 0
  ): void {
    this.peeStreamActive = active;
    if (toiletCenter) {
      this.peeStreamGroup.position.set(toiletCenter.x, toiletCenter.y, toiletCenter.z);
      this.peeStreamGroup.rotation.y = (-rotationDeg * Math.PI) / 180;
    }
    this.peeStreamGroup.visible = active && this.floorMode !== 'downstairs';
  }

  /** Triggers a 1.65s swirling water vortex inside the toilet bowl when Kandy flushes! */
  triggerToiletFlushVFX(
    toiletCenter: { x: number; y: number; z: number },
    rotationDeg = 0
  ): void {
    this.toiletFlushGroup.position.set(toiletCenter.x, toiletCenter.y, toiletCenter.z);
    this.toiletFlushGroup.rotation.y = (-rotationDeg * Math.PI) / 180;
    this.toiletFlushTimer = 1.65;
    this.toiletFlushGroup.visible = this.floorMode !== 'downstairs';
  }

  /** Triggers a crisp cone of sparkling water-bottle mist droplets from Kandy's bottle toward Milo! */
  triggerWaterSprayVFX(
    origin: { x: number; y: number; z: number },
    target: { x: number; y: number; z: number }
  ): void {
    this.waterSprayOrigin.set(origin.x, origin.y, origin.z);
    this.waterSprayTarget.set(target.x, target.y, target.z);
    this.waterSprayTimer = 1.05;
    this.waterSprayGroup.visible = this.floorMode !== 'upstairs';
  }

  /** Controls Raja's Bathroom 3D toilet-paper unravel ribbon & fluttering tissue confetti (amount 0..1)! */
  setBathroomTPMessVFX(amount: number, fluttering = false): void {
    this.tpMessAmount = Math.max(0, Math.min(1, amount));
    this.tpMessFluttering = fluttering;
    this.tpMessGroup.visible = this.tpMessAmount > 0.01 && this.floorMode !== 'downstairs';
    if (this.tpCascadeStrip) {
      const cScale = Math.min(1, this.tpMessAmount * 3.5);
      this.tpCascadeStrip.visible = cScale > 0.02;
      this.tpCascadeStrip.scale.set(1, Math.max(0.05, cScale), 1);
      this.tpCascadeStrip.position.y = FLOOR_HEIGHT + 0.72 - 0.36 * cScale;
    }
    const visibleSheets = Math.round(this.tpMessAmount * this.tpFloorSheets.length);
    for (let i = 0; i < this.tpFloorSheets.length; i++) {
      this.tpFloorSheets[i].visible = i < visibleSheets;
      const sheetScale = i < visibleSheets ? Math.min(1, this.tpMessAmount * 1.4) : 0.01;
      this.tpFloorSheets[i].scale.setScalar(sheetScale);
    }
    const visibleScraps = Math.round(this.tpMessAmount * this.tpScraps.length);
    for (let i = 0; i < this.tpScraps.length; i++) {
      this.tpScraps[i].mesh.visible = i < visibleScraps;
    }
  }

  /** Updates Kandy's glowing Red Laser Pointer dot & faint aiming beam for Raja's laser frenzy! */
  setRedLaserDotVFX(
    active: boolean,
    origin?: { x: number; y: number; z: number },
    dotPos?: { x: number; y: number; z: number }
  ): void {
    this.redLaserActive = active;
    this.redLaserGroup.visible = active && this.floorMode !== 'upstairs';
    if (!active) {
      return;
    }
    if (dotPos && this.redLaserDot && this.redLaserHalo) {
      this.redLaserDot.position.set(dotPos.x, dotPos.y + 0.022, dotPos.z);
      this.redLaserHalo.position.set(dotPos.x, dotPos.y + 0.018, dotPos.z);
      this.redLaserDotPos.set(dotPos.x, dotPos.y + 0.14, dotPos.z);
    }
    if (origin && dotPos && this.redLaserBeam) {
      this.redLaserBeamPos[0] = origin.x;
      this.redLaserBeamPos[1] = origin.y;
      this.redLaserBeamPos[2] = origin.z;
      this.redLaserBeamPos[3] = dotPos.x;
      this.redLaserBeamPos[4] = dotPos.y + 0.022;
      this.redLaserBeamPos[5] = dotPos.z;
      (this.redLaserBeam.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  /**
   * Controls Queen Rani's Enchanted Magic Bathroom Mirror VFX:
   * - `glow` (0..1): violet/gold fairy-tale mirror shimmer & orbiting sparkles
   * - `lacyOpacity` (0..1): high-detail glowing face of Lacy fading in & out inside the mirror
   * - `peeActive`: Queen Rani's arched golden spray onto the mirror glass + sliding droplets!
   */
  private ensureMagicMirrorPortraitLoaded(): void {
    if (this.magicMirrorLacyLoaded || !this.magicMirrorLacyPlane) return;
    if (typeof document === 'undefined' || !lacyMirrorFaceUrl) return;
    this.magicMirrorLacyLoaded = true;

    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 774;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 640, 774);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 16;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    const mat = this.magicMirrorLacyPlane.material as THREE.MeshBasicMaterial;
    mat.map = tex;
    mat.needsUpdate = true;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      ctx.clearRect(0, 0, 640, 774);
      ctx.drawImage(img, 0, 0, 640, 774);
      tex.needsUpdate = true;
    };
    img.src = lacyMirrorFaceUrl;
  }

  setMagicMirrorVFX(
    glow: number,
    lacyOpacity: number,
    peeActive: boolean,
    sinkCenter?: { x: number; y: number; z: number },
    rotationDeg = 0
  ): void {
    this.magicMirrorGlow = Math.max(0, Math.min(1, glow));
    this.magicMirrorLacyOpacity = Math.max(0, Math.min(1, lacyOpacity));
    if (this.magicMirrorGlow > 0.01 || this.magicMirrorLacyOpacity > 0.01) {
      this.ensureMagicMirrorPortraitLoaded();
    }
    if (peeActive) {
      this.magicMirrorDripTimer = 2.6;
    }
    this.magicMirrorPeeActive = peeActive;
    if (sinkCenter) {
      this.magicMirrorGroup.position.set(sinkCenter.x, sinkCenter.y, sinkCenter.z);
      this.magicMirrorGroup.rotation.y = (-rotationDeg * Math.PI) / 180;
    }
    const anyActive =
      this.magicMirrorGlow > 0.01 ||
      this.magicMirrorLacyOpacity > 0.01 ||
      this.magicMirrorPeeActive ||
      this.magicMirrorDripTimer > 0;
    this.magicMirrorGroup.visible = anyActive && this.floorMode !== 'downstairs';
    this.magicMirrorPeeGroup.visible = this.magicMirrorPeeActive && this.floorMode !== 'downstairs';
  }

  /** Toggles Super Milo's sky-blue & gold 2m Aerial Flight Stardust Comet Trail & Launch Halo! */
  setMiloFlightVFX(
    active: boolean,
    pos?: { x: number; y: number; z: number },
    center?: { x: number; y: number; z: number }
  ): void {
    if (pos) {
      this.miloFlightPos.set(pos.x, pos.y + 0.16, pos.z);
    }
    if (center) {
      this.miloFlightCenter.set(center.x, center.y, center.z);
    }
    if (active && !this.miloFlightActive) {
      this.miloFlightElapsed = 0;
      this.miloFlightHistory = [];
      for (let i = 0; i < 28; i++) {
        this.miloFlightHistory.push(this.miloFlightPos.clone());
      }
    }
    this.miloFlightActive = active;
    this.miloFlightGroup.visible = active;
  }

  private regenerateThorBolts(): void {
    const ox = this.thorOrigin.x;
    const oy = this.thorOrigin.y;
    const oz = this.thorOrigin.z;

    // 10 bolts shooting all across the Living Room (walls, ceiling, sofa, desk, floor) + 2 sky bolts straight up!
    const roomTargets: Array<[number, number, number]> = [
      [5.4 + Math.random() * 1.2, 0.3 + Math.random() * 2.1, 0.4 + Math.random() * 5.8], // West living room / kitchen doorway
      [12.1, 0.5 + Math.random() * 2.0, 1.0 + Math.random() * 5.0], // East window & desk wall
      [6.0 + Math.random() * 5.8, 0.5 + Math.random() * 2.1, 0.35], // North Marvel wall
      [6.0 + Math.random() * 5.8, 0.4 + Math.random() * 1.9, 6.45], // South navy sofa & chimney
      [5.8 + Math.random() * 6.0, 0.12, 0.8 + Math.random() * 5.4], // Living room floor strike 1
      [6.2 + Math.random() * 5.6, 0.12, 1.0 + Math.random() * 5.0], // Living room floor strike 2
      [7.5 + Math.random() * 3.8, 2.75, 0.9 + Math.random() * 4.8], // Upper ceiling arc 1
      [6.0 + Math.random() * 5.2, 2.65, 1.2 + Math.random() * 4.6], // Upper ceiling arc 2
      [ox + (Math.random() - 0.5) * 3.6, 0.6 + Math.random() * 1.8, oz + (Math.random() - 0.5) * 3.6], // Mid-room crackle 1
      [ox + (Math.random() - 0.5) * 4.2, 0.5 + Math.random() * 2.0, oz + (Math.random() - 0.5) * 4.2], // Mid-room crackle 2
      [ox + (Math.random() - 0.5) * 0.9, oy + 4.4, oz + (Math.random() - 0.5) * 0.9], // Skyward thunderbolt pillar 1!
      [ox + (Math.random() - 0.5) * 1.3, oy + 4.8, oz + (Math.random() - 0.5) * 1.3], // Skyward thunderbolt pillar 2!
    ];

    for (let b = 0; b < this.thorBolts.length; b++) {
      const bolt = this.thorBolts[b];
      const [tx, ty, tz] = roomTargets[b % roomTargets.length];
      const count = bolt.outerPositions.length / 3;
      for (let i = 0; i < count; i++) {
        const frac = i / (count - 1);
        const jitter = frac > 0 && frac < 1 ? Math.sin(frac * Math.PI) * 0.34 : 0;
        const px = THREE.MathUtils.lerp(ox, tx, frac) + (Math.random() - 0.5) * jitter;
        const py = Math.max(0.06, THREE.MathUtils.lerp(oy, ty, frac) + (Math.random() - 0.5) * jitter * 0.85);
        const pz = THREE.MathUtils.lerp(oz, tz, frac) + (Math.random() - 0.5) * jitter;

        const idx = i * 3;
        bolt.outerPositions[idx] = px;
        bolt.outerPositions[idx + 1] = py;
        bolt.outerPositions[idx + 2] = pz;

        // Slightly offset razor-bright white inner core along the same jagged lightning spine
        bolt.innerPositions[idx] = px + (Math.random() - 0.5) * 0.035;
        bolt.innerPositions[idx + 1] = py + (Math.random() - 0.5) * 0.035;
        bolt.innerPositions[idx + 2] = pz + (Math.random() - 0.5) * 0.035;
      }
      (bolt.outer.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (bolt.inner.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  update(dt: number): void {
    // Track active VFX light emitters for this frame (allocated onto our 2-light pool at the end of update!)
    let primaryUsed = false;
    let secondaryUsed = false;
    const claimVfxLight = (
      preferSecondary: boolean,
      colorHex: number,
      intensity: number,
      distance: number,
      decay: number,
      x: number,
      y: number,
      z: number
    ): void => {
      if (intensity <= 0.001) return;
      let target: THREE.PointLight | null = null;
      if (preferSecondary) {
        if (!secondaryUsed) {
          secondaryUsed = true;
          target = this.vfxLightSecondary;
        } else if (!primaryUsed) {
          primaryUsed = true;
          target = this.vfxLightPrimary;
        }
      } else {
        if (!primaryUsed) {
          primaryUsed = true;
          target = this.vfxLightPrimary;
        } else if (!secondaryUsed) {
          secondaryUsed = true;
          target = this.vfxLightSecondary;
        }
      }
      if (!target) return;
      target.color.setHex(colorHex);
      target.intensity = intensity;
      target.distance = distance;
      target.decay = decay;
      target.position.set(x, y, z);
    };

    if (this.thorLightningActive) {
      this.thorStormElapsed += dt;
      this.thorBoltRefreshTimer -= dt;
      if (this.thorBoltRefreshTimer <= 0) {
        this.thorBoltRefreshTimer = 0.065;
        this.regenerateThorBolts();
      }
      this.thorOriginGlow.position.copy(this.thorOrigin);
      const initialBlast = Math.max(0, 1 - this.thorStormElapsed / 0.45);
      const flicker = 0.6 + Math.random() * 0.85;
      claimVfxLight(
        false,
        0x7dd3fc,
        10 * flicker + initialBlast * 20,
        14,
        1.35,
        this.thorOrigin.x,
        this.thorOrigin.y,
        this.thorOrigin.z
      );
      const glowScale = 0.9 + Math.random() * 0.65 + initialBlast * 1.4;
      this.thorOriginGlow.scale.setScalar(glowScale);

      // Pulsing electric shockwave ring radiating along the Living Room floor beneath Kandy!
      const wavePhase = (this.thorStormElapsed * 1.35) % 1;
      this.thorShockwaveRing.position.set(this.thorOrigin.x, 0.05, this.thorOrigin.z);
      this.thorShockwaveRing.scale.setScalar(0.8 + wavePhase * 8.2);
      (this.thorShockwaveRing.material as THREE.MeshBasicMaterial).opacity =
        Math.sin(wavePhase * Math.PI) * 0.55;
    }

    // Animate bouncy pop-up growth for instanced lawn flowers (zero GPU uploads once settled!)
    let anyPopping = false;
    for (const f of this.gardenFlowers) {
      if (f.age < 0.55) {
        f.age += dt;
        anyPopping = true;
      }
    }
    if (anyPopping || this.gardenFlowersDirty) {
      this.syncGardenFlowerInstances();
    }

    // Flap garden robin wings rapidly while hopping/flying away!
    if (this.gardenBird.visible) {
      this.gardenBirdElapsed += dt;
      const flapAngle = this.gardenBirdFlapping
        ? Math.sin(this.gardenBirdElapsed * 38) * 0.95
        : Math.sin(this.gardenBirdElapsed * 5) * 0.08;
      if (this.gardenBirdWingL) this.gardenBirdWingL.rotation.z = flapAngle;
      if (this.gardenBirdWingR) this.gardenBirdWingR.rotation.z = -flapAngle;
    }

    // Animate garden squirrel's fluffy tail flicking & brisk bounding stride across the lawn!
    if (this.gardenSquirrel.visible) {
      this.gardenSquirrelElapsed += dt;
      const t = this.gardenSquirrelElapsed;
      if (this.gardenSquirrelTail) {
        this.gardenSquirrelTail.rotation.x = this.gardenSquirrelBounding
          ? Math.sin(t * 22) * 0.28 - 0.14
          : Math.sin(t * 14) * 0.22;
        this.gardenSquirrelTail.rotation.z = Math.cos(t * 16) * 0.16;
      }
      if (this.gardenSquirrelLegsF && this.gardenSquirrelLegsB) {
        const stride = this.gardenSquirrelBounding ? Math.sin(t * 26) * 0.65 : 0;
        this.gardenSquirrelLegsF.rotation.x = stride;
        this.gardenSquirrelLegsB.rotation.x = -stride;
      }
    }

    // Animate Goddess Rani's Olympus golden sunbeam, shimmering floor halo & tossed flower petals!
    if (this.olympusActive) {
      this.olympusElapsed += dt;
      const cx = this.olympusCenter.x;
      const cz = this.olympusCenter.z;
      this.olympusBeam.position.set(cx, 1.85, cz);
      this.olympusBeam.rotation.y = this.olympusElapsed * 0.45;
      (this.olympusBeam.material as THREE.MeshBasicMaterial).opacity =
        0.18 + Math.sin(this.olympusElapsed * 3.6) * 0.05;

      this.olympusFloorRing.position.set(cx, 0.045, cz);
      const ringPulse = 1 + Math.sin(this.olympusElapsed * 3.2) * 0.09;
      this.olympusFloorRing.scale.setScalar(ringPulse);

      claimVfxLight(
        false,
        0xfde68a,
        5.5 + Math.sin(this.olympusElapsed * 4.5) * 1.4,
        10,
        1.3,
        cx,
        2.35,
        cz
      );

      const throwerCount = this.olympusThrowers.length;
      for (let i = 0; i < this.olympusPetals.length; i++) {
        const p = this.olympusPetals[i];
        p.phase = (p.phase + dt * p.speed) % 1;
        const t = p.phase;
        const from =
          throwerCount > 0
            ? this.olympusThrowers[p.throwerIdx % throwerCount]
            : new THREE.Vector3(cx + Math.cos(i) * 1.6, 0.6, cz + Math.sin(i) * 1.6);
        const tx = cx + p.landOffsetX;
        const tz = cz + p.landOffsetZ;
        // Parabolic launch from devotee -> high flutter arc -> gently landing around Goddess Rani!
        const x = THREE.MathUtils.lerp(from.x, tx, t) + Math.sin(t * Math.PI * 3 + i) * 0.08;
        const z = THREE.MathUtils.lerp(from.z, tz, t) + Math.cos(t * Math.PI * 2.5 + i) * 0.08;
        const baseY = THREE.MathUtils.lerp(from.y, 0.05, t);
        const y = baseY + Math.sin(t * Math.PI) * p.arcHeight;
        p.mesh.position.set(x, Math.max(0.03, y), z);
        p.mesh.rotation.set(
          this.olympusElapsed * p.spinX + i,
          this.olympusElapsed * p.spinY,
          Math.sin(this.olympusElapsed * 5 + i) * 0.6
        );
        const s = t > 0.88 ? Math.max(0.15, (1 - t) / 0.12) : 1.0;
        p.mesh.scale.setScalar(s);
      }
    }

    // Animate Raja's Speedster golden-cyan lightning ribbon trail across walls & furniture!
    if (this.rajaSpeedActive && this.rajaTrailHistory.length > 0) {
      this.rajaSpeedElapsed += dt;
      this.rajaTrailHistory.unshift(this.rajaSpeedPos.clone());
      if (this.rajaTrailHistory.length > 32) this.rajaTrailHistory.pop();

      for (let i = 0; i < this.rajaTrailHistory.length; i++) {
        const pt = this.rajaTrailHistory[i];
        const frac = i / Math.max(1, this.rajaTrailHistory.length - 1);
        const jitter = frac > 0.05 ? Math.sin(frac * Math.PI) * 0.16 : 0;
        const jx = (Math.random() - 0.5) * jitter;
        const jy = (Math.random() - 0.5) * jitter;
        const jz = (Math.random() - 0.5) * jitter;
        const idx = i * 3;
        this.rajaTrailOuterPos[idx] = pt.x + jx;
        this.rajaTrailOuterPos[idx + 1] = Math.max(0.06, pt.y + jy);
        this.rajaTrailOuterPos[idx + 2] = pt.z + jz;
        this.rajaTrailInnerPos[idx] = pt.x - jx * 0.65;
        this.rajaTrailInnerPos[idx + 1] = Math.max(0.06, pt.y + 0.06 - jy * 0.65);
        this.rajaTrailInnerPos[idx + 2] = pt.z - jz * 0.65;
      }
      (this.rajaTrailOuter.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (this.rajaTrailInner.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

      claimVfxLight(
        false,
        0xfacc15,
        4.8 + Math.random() * 2.4,
        7,
        1.4,
        this.rajaSpeedPos.x,
        this.rajaSpeedPos.y,
        this.rajaSpeedPos.z
      );

      for (let i = 0; i < this.rajaSpeedSparks.length; i++) {
        const sp = this.rajaSpeedSparks[i];
        const histIdx = Math.min(this.rajaTrailHistory.length - 1, Math.floor((i / 12) * 26) + 1);
        const base = this.rajaTrailHistory[histIdx];
        const swirl = this.rajaSpeedElapsed * 14 + i * 1.1;
        sp.position.set(
          base.x + Math.cos(swirl) * 0.18,
          Math.max(0.06, base.y + Math.sin(swirl * 1.3) * 0.15),
          base.z + Math.sin(swirl) * 0.18
        );
        sp.rotation.set(swirl, swirl * 1.4, 0);
        sp.scale.setScalar(Math.max(0.25, 1.15 - i * 0.07));
      }
    }

    // Animate Billie's Holographic Security Commander Dome, Red Alert Flash & Tractor-Beam Capture Cage!
    if (this.billieShieldActive) {
      this.billieShieldElapsed += dt;
      const cx = this.billieShieldCenter.x;
      const cz = this.billieShieldCenter.z;
      const openScale = Math.min(1, this.billieShieldElapsed / 0.45);
      const pulse = openScale * (1 + Math.sin(this.billieShieldElapsed * 4.0) * 0.025);

      const alertPulse = Math.sin(this.billieShieldElapsed * 14.0) > 0;
      const domeColor = this.billieRedAlert ? (alertPulse ? 0xef4444 : 0xf97316) : 0x0ea5e9;
      const wireColor = this.billieRedAlert ? (alertPulse ? 0xfca5a5 : 0xfb923c) : 0x38bdf8;
      (this.billieShieldDome.material as THREE.MeshBasicMaterial).color.setHex(domeColor);
      (this.billieShieldWire.material as THREE.MeshBasicMaterial).color.setHex(wireColor);
      (this.billieRadarSweep.material as THREE.MeshBasicMaterial).color.setHex(
        this.billieRedAlert ? 0xf97316 : 0x22d3ee
      );
      (this.billieRadarRing.material as THREE.MeshBasicMaterial).color.setHex(wireColor);

      this.billieShieldDome.position.set(cx, 0.02, cz);
      this.billieShieldDome.scale.setScalar(pulse);
      this.billieShieldWire.position.set(cx, 0.18, cz);
      this.billieShieldWire.scale.set(pulse, pulse * 0.62, pulse);
      this.billieShieldWire.rotation.y = this.billieShieldElapsed * (this.billieRedAlert ? 1.2 : 0.42);

      this.billieRadarSweep.position.set(cx, 0.055, cz);
      this.billieRadarSweep.rotation.y = -this.billieShieldElapsed * (this.billieRedAlert ? 4.4 : 2.15);

      const wave = (this.billieShieldElapsed * (this.billieRedAlert ? 1.35 : 0.72)) % 1;
      this.billieRadarRing.position.set(cx, 0.045, cz);
      this.billieRadarRing.scale.setScalar(0.6 + wave * 4.8);
      (this.billieRadarRing.material as THREE.MeshBasicMaterial).opacity =
        Math.sin(wave * Math.PI) * 0.62;

      claimVfxLight(
        false,
        domeColor,
        (this.billieRedAlert ? 6.5 : 4.6) + Math.sin(this.billieShieldElapsed * 5.2) * 1.4,
        9,
        1.35,
        cx,
        1.55,
        cz
      );

      if (this.billieCaptureActive) {
        this.billieCaptureCage.position.copy(this.billieCapturePos);
        this.billieCaptureCage.rotation.set(
          this.billieShieldElapsed * 1.4,
          this.billieShieldElapsed * 2.6,
          Math.sin(this.billieShieldElapsed * 3.0) * 0.35
        );
        const cScale = 1 + Math.sin(this.billieShieldElapsed * 8) * 0.05;
        this.billieCaptureCage.scale.setScalar(cScale);
        _tmpBeamOrigin.set(cx, 0.48, cz);
        this.orientBeamMesh(this.billieTractorBeam, _tmpBeamOrigin, this.billieCapturePos);
      }
    }

    // Animate Super Milo's blazing twin crimson heat-vision laser flare!
    if (this.miloLaserActive) {
      this.miloLaserElapsed += dt;
      const flareScale = 0.85 + Math.random() * 0.65;
      this.miloLaserImpactFlare.scale.setScalar(flareScale);
      this.miloLaserImpactFlare.rotation.set(
        this.miloLaserElapsed * 12,
        this.miloLaserElapsed * 15,
        0
      );
      claimVfxLight(
        false,
        0xff2a44,
        9.0 + Math.random() * 5.0,
        8,
        1.4,
        this.miloLaserImpactPos.x,
        this.miloLaserImpactPos.y,
        this.miloLaserImpactPos.z
      );
    }

    // Animate Kandy's Superhero One-Knee Slam expanding shockwave & sparks!
    if (this.thorSlamTimer > 0) {
      this.thorSlamTimer -= dt;
      const p = 1 - Math.max(0, this.thorSlamTimer / 1.1);
      this.thorSlamRing.position.copy(this.thorSlamCenter);
      this.thorSlamRing.scale.setScalar(0.8 + p * 6.8);
      (this.thorSlamRing.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - p) * 0.9);
      for (let i = 0; i < this.thorSlamShards.length; i++) {
        const ang = (i / this.thorSlamShards.length) * Math.PI * 2;
        const rad = 0.35 + p * 2.8;
        const y = 0.1 + Math.sin(p * Math.PI) * (0.65 + (i % 3) * 0.25);
        this.thorSlamShards[i].position.set(
          this.thorSlamCenter.x + Math.cos(ang) * rad,
          y,
          this.thorSlamCenter.z + Math.sin(ang) * rad
        );
        this.thorSlamShards[i].rotation.set(p * 8 + i, p * 10, 0);
        this.thorSlamShards[i].scale.setScalar(Math.max(0.05, 1 - p));
      }
      if (this.thorSlamTimer <= 0) {
        this.thorSlamGroup.visible = false;
      }
    }

    // Animate Goddess Rani's floating Paw-Kiss Hearts!
    if (this.pawKissTimer > 0) {
      this.pawKissTimer -= dt;
      const p = 1 - Math.max(0, this.pawKissTimer / 1.15);
      for (let i = 0; i < this.pawKissHearts.length; i++) {
        const ang = (i / this.pawKissHearts.length) * Math.PI * 2 + p * 2.0;
        const rad = 0.12 + p * 0.42;
        this.pawKissHearts[i].position.set(
          this.pawKissOrigin.x + Math.cos(ang) * rad,
          this.pawKissOrigin.y + p * (0.75 + (i % 3) * 0.18),
          this.pawKissOrigin.z + Math.sin(ang) * rad
        );
        this.pawKissHearts[i].rotation.y = p * 5 + i;
        const s = p < 0.25 ? p * 4 : Math.max(0.05, (1 - p) / 0.75);
        this.pawKissHearts[i].scale.setScalar(s);
      }
      if (this.pawKissTimer <= 0) {
        this.pawKissGroup.visible = false;
      }
    }

    // Animate Super Milo's 2m Aerial Flight Stardust Comet Ribbon & Launch Halo!
    if (this.miloFlightActive && this.miloFlightHistory.length > 0) {
      this.miloFlightElapsed += dt;
      this.miloFlightHistory.unshift(this.miloFlightPos.clone());
      if (this.miloFlightHistory.length > 28) this.miloFlightHistory.pop();

      for (let i = 0; i < this.miloFlightHistory.length; i++) {
        const pt = this.miloFlightHistory[i];
        const idx = i * 3;
        this.miloFlightLinePos[idx] = pt.x;
        this.miloFlightLinePos[idx + 1] = pt.y;
        this.miloFlightLinePos[idx + 2] = pt.z;
      }
      (this.miloFlightLine.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;

      claimVfxLight(
        this.miloLaserActive,
        0x93c5fd,
        5.2 + Math.sin(this.miloFlightElapsed * 6.5) * 1.1,
        8,
        1.3,
        this.miloFlightPos.x,
        this.miloFlightPos.y,
        this.miloFlightPos.z
      );

      this.miloLaunchRing.position.set(this.miloFlightCenter.x, 0.045, this.miloFlightCenter.z);
      const rScale = 1.0 + Math.sin(this.miloFlightElapsed * 3.8) * 0.14;
      this.miloLaunchRing.scale.setScalar(rScale);

      for (let i = 0; i < this.miloFlightStars.length; i++) {
        const st = this.miloFlightStars[i];
        const histIdx = Math.min(this.miloFlightHistory.length - 1, Math.floor((i / 18) * 25) + 1);
        const base = this.miloFlightHistory[histIdx];
        const ang = this.miloFlightElapsed * 5.5 + i * 0.85;
        st.position.set(
          base.x + Math.cos(ang) * 0.24,
          base.y + Math.sin(ang * 1.4) * 0.18,
          base.z + Math.sin(ang) * 0.24
        );
        st.rotation.set(ang, ang * 1.2, ang * 0.7);
        const twinkle = 0.45 + Math.abs(Math.sin(this.miloFlightElapsed * 8 + i)) * 0.65;
        st.scale.setScalar(twinkle * Math.max(0.25, 1.0 - i * 0.04));
      }
    }

    // Animate Raja's flickering small picture & trading-card flames + per-zone steam puffs on Reverse Run!
    if (this.rajaFlamesGroup.visible) {
      this.rajaFlamesElapsed += dt;
      if (this.rajaFlamesLevel > 0) {
        const baseGlow = this.rajaFlamesLevel === 3 ? 4.4 : this.rajaFlamesLevel === 2 ? 3.2 : 2.2;
        claimVfxLight(
          true,
          0xff7a18,
          baseGlow + Math.sin(this.rajaFlamesElapsed * 19.0) * 0.75,
          12,
          1.35,
          8.35,
          1.65,
          1.4
        );
      }

      let anyActive = false;
      for (const c of this.rajaFlameClusters) {
        if (c.lit) {
          anyActive = true;
          const t = this.rajaFlamesElapsed * 11.5 + c.phase;
          const swayX = Math.sin(t) * 0.16;
          const swayZ = Math.cos(t * 1.25) * 0.14;
          const flickerY = 0.82 + Math.sin(t * 1.8) * 0.28;
          c.outer.scale.set(0.92 + Math.cos(t * 1.4) * 0.12, flickerY, 0.92 + Math.sin(t * 1.3) * 0.12);
          c.outer.rotation.set(swayX, t * 0.7, swayZ);
          c.mid.scale.set(0.9 + Math.sin(t * 1.6) * 0.14, 0.85 + Math.cos(t * 2.1) * 0.3, 0.9);
          c.mid.rotation.set(-swayX * 0.8, -t * 0.9, swayZ * 0.9);
          c.core.scale.setScalar(0.85 + Math.abs(Math.sin(t * 2.4)) * 0.3);

          const emberPhase = (this.rajaFlamesElapsed * 1.45 + c.phase * 0.37) % 1;
          c.ember.position.set(
            Math.sin(t * 0.6) * 0.09,
            0.16 + emberPhase * 0.48,
            Math.cos(t * 0.5) * 0.09
          );
          c.ember.scale.setScalar(Math.max(0.15, (1 - emberPhase) * 1.1));
        } else if (c.steamTimer > 0) {
          c.steamTimer -= dt;
          if (c.steamTimer <= 0) {
            c.steamTimer = 0;
            c.steam.visible = false;
            c.group.visible = false;
          } else {
            anyActive = true;
            const p = 1 - Math.max(0, c.steamTimer / 1.1);
            c.steam.position.set(Math.sin(p * 4 + c.phase) * 0.05, 0.1 + p * 0.55, 0);
            c.steam.scale.setScalar(0.55 + p * 1.45);
            (c.steam.material as THREE.MeshBasicMaterial).opacity = Math.max(0, (1 - p) * 0.52);
          }
        }
      }

      if (!anyActive) {
        this.rajaFlamesGroup.visible = false;
      }
    }

    // Animate Kandy's Bathroom/Kitchen Running Water Streams, Soap Bubbles, Pee Splash & Toilet Flush Swirl!
    if (
      this.bathTapActive ||
      this.kitchenTapActive ||
      this.peeStreamActive ||
      this.toiletFlushTimer > 0 ||
      this.showerActive
    ) {
      this.waterVfxElapsed += dt;
      const t = this.waterVfxElapsed;

      if (this.bathTapActive) {
        this.bathTapGroup.visible = this.floorMode !== 'downstairs';
        if (this.bathTapStream) {
          this.bathTapStream.scale.set(0.92 + Math.sin(t * 28) * 0.14, 1, 0.92 + Math.cos(t * 24) * 0.14);
        }
        if (this.bathTapSplash) {
          const sp = 0.78 + Math.abs(Math.sin(t * 16)) * 0.45;
          this.bathTapSplash.scale.setScalar(sp);
        }
        for (let i = 0; i < this.bathSoapBubbles.length; i++) {
          const b = this.bathSoapBubbles[i];
          const p = (t * 0.85 + i / this.bathSoapBubbles.length) % 1;
          const ang = t * 2.2 + i * 1.15;
          b.position.set(
            -0.04 + Math.cos(ang) * (0.04 + p * 0.09),
            0.91 + p * 0.34,
            -0.14 + Math.sin(ang) * (0.04 + p * 0.08)
          );
          b.scale.setScalar(0.55 + Math.sin(p * Math.PI) * 0.75);
          (b.material as THREE.MeshBasicMaterial).opacity = Math.sin(p * Math.PI) * 0.72;
        }
      }

      if (this.kitchenTapActive) {
        this.kitchenTapGroup.visible = this.floorMode !== 'upstairs';
        if (this.kitchenTapStream) {
          this.kitchenTapStream.scale.set(0.9 + Math.sin(t * 26) * 0.15, 1, 0.9 + Math.cos(t * 22) * 0.15);
        }
        if (this.kitchenTapSplash) {
          this.kitchenTapSplash.scale.setScalar(0.82 + Math.abs(Math.sin(t * 18)) * 0.42);
        }
      }

      if (this.peeStreamActive) {
        this.peeStreamGroup.visible = this.floorMode !== 'downstairs';
        if (this.peeStreamSplash) {
          this.peeStreamSplash.scale.setScalar(0.76 + Math.abs(Math.sin(t * 22)) * 0.48);
        }
      }

      if (this.toiletFlushTimer > 0) {
        this.toiletFlushTimer -= dt;
        const alive = this.toiletFlushTimer > 0;
        this.toiletFlushGroup.visible = alive && this.floorMode !== 'downstairs';
        if (alive && this.toiletFlushVortex) {
          const p = Math.max(0, this.toiletFlushTimer / 1.65);
          this.toiletFlushVortex.rotation.z += dt * 11.5;
          this.toiletFlushVortex.scale.setScalar(0.4 + p * 0.65);
          (this.toiletFlushVortex.material as THREE.MeshBasicMaterial).opacity = p * 0.78;
        }
      }

      if (this.showerActive) {
        this.showerGroup.visible = this.floorMode !== 'downstairs';
        for (let i = 0; i < this.showerDrops.length; i++) {
          const d = this.showerDrops[i];
          const p = (t * d.speed + d.phase) % 1;
          // Cascade diagonally down from elevated 2.16m shower head (+0.69, 2.13, 0) onto bather/tub floor (+0.44, 0.25, 0)
          const x = THREE.MathUtils.lerp(0.68, 0.44, p) + d.spreadX * (0.22 + p * 0.95);
          const y = THREE.MathUtils.lerp(2.13, 0.24, p);
          const z = d.spreadZ * (0.25 + p * 0.95);
          d.mesh.position.set(x, y, z);
          d.mesh.scale.set(1, 0.8 + p * 0.55, 1);
        }
        if (this.showerRipple) {
          this.showerRipple.scale.setScalar(0.84 + Math.abs(Math.sin(t * 14)) * 0.34);
        }
        for (let i = 0; i < this.showerSteamPuffs.length; i++) {
          const sp = this.showerSteamPuffs[i];
          const p = (t * sp.driftSpeed + sp.phase) % 1;
          sp.mesh.position.set(
            sp.baseX + Math.sin(t * 1.4 + i) * 0.08,
            1.48 + p * 1.05,
            sp.baseZ + Math.cos(t * 1.2 + i) * 0.08
          );
          sp.mesh.scale.setScalar(0.65 + p * 1.45);
          (sp.mesh.material as THREE.MeshBasicMaterial).opacity = Math.sin(p * Math.PI) * 0.28;
        }
      }
    }

    // Animate Kandy's Water Spray Bottle mist cone spraying gently toward Milo!
    if (this.waterSprayTimer > 0) {
      this.waterSprayTimer -= dt;
      const alive = this.waterSprayTimer > 0;
      this.waterSprayGroup.visible = alive && this.floorMode !== 'upstairs';
      if (alive) {
        const elapsed = 1.05 - this.waterSprayTimer;
        const dir = this.waterSprayTarget.clone().sub(this.waterSprayOrigin);
        const len = Math.max(0.25, dir.length());
        const fwd = dir.normalize();
        const right = new THREE.Vector3(-fwd.z, 0, fwd.x).normalize();
        for (let i = 0; i < this.waterSprayDrops.length; i++) {
          const d = this.waterSprayDrops[i];
          const p = ((elapsed * 2.25 + d.phaseOffset) % 1);
          const pos = this.waterSprayOrigin
            .clone()
            .addScaledVector(fwd, p * len)
            .addScaledVector(right, d.spreadX * (0.2 + p * 1.45));
          pos.y += d.spreadY * (0.2 + p * 1.25) - p * p * 0.18;
          d.mesh.position.copy(pos);
          d.mesh.scale.setScalar(0.55 + Math.sin(p * Math.PI) * 0.95);
          (d.mesh.material as THREE.MeshBasicMaterial).opacity =
            Math.sin(p * Math.PI) * 0.85 * Math.min(1, this.waterSprayTimer / 0.25);
        }
      }
    }

    // Animate Raja's Bathroom Toilet-Paper fluttering tissue confetti & floor visibility!
    if (this.tpMessAmount > 0.01) {
      this.tpMessGroup.visible = this.floorMode !== 'downstairs';
      this.tpMessElapsed += dt;
      for (let i = 0; i < this.tpScraps.length; i++) {
        const sc = this.tpScraps[i];
        if (!sc.mesh.visible) continue;
        if (this.tpMessFluttering) {
          const fl = (this.tpMessElapsed * 1.35 + sc.phase) % 1;
          const airY = Math.sin(fl * Math.PI) * (0.34 + (i % 3) * 0.16);
          sc.mesh.position.set(
            sc.restX + Math.sin(this.tpMessElapsed * 4.5 + sc.phase) * 0.12,
            FLOOR_HEIGHT + 0.018 + airY,
            sc.restZ + Math.cos(this.tpMessElapsed * 4.0 + sc.phase) * 0.12
          );
          sc.mesh.rotation.set(
            Math.sin(this.tpMessElapsed * 8 + sc.phase) * 0.9,
            sc.rotY + this.tpMessElapsed * 3.5,
            Math.cos(this.tpMessElapsed * 7 + sc.phase) * 0.7
          );
        } else {
          sc.mesh.position.set(sc.restX, FLOOR_HEIGHT + 0.014, sc.restZ);
          sc.mesh.rotation.set(0, sc.rotY, 0);
        }
      }
    }

    // Pulse Raja's glowing Red Laser Pointer Dot halo & intensity!
    if (this.redLaserActive) {
      this.redLaserGroup.visible = this.floorMode !== 'upstairs';
      this.redLaserElapsed += dt;
      const pulse = 0.86 + Math.sin(this.redLaserElapsed * 22) * 0.22;
      if (this.redLaserHalo) {
        this.redLaserHalo.scale.setScalar(pulse);
      }
      if (this.redLaserDot) {
        this.redLaserDot.scale.setScalar(0.9 + Math.sin(this.redLaserElapsed * 18) * 0.16);
      }
    }

    // Animate Queen Rani's Enchanted Magic Bathroom Mirror (shimmering glow, Lacy face beauty radiance & pee drips!)
    if (
      this.magicMirrorGlow > 0.01 ||
      this.magicMirrorLacyOpacity > 0.01 ||
      this.magicMirrorPeeActive ||
      this.magicMirrorDripTimer > 0
    ) {
      this.magicMirrorElapsed += dt;
      const t = this.magicMirrorElapsed;
      if (!this.magicMirrorPeeActive && this.magicMirrorDripTimer > 0) {
        this.magicMirrorDripTimer = Math.max(0, this.magicMirrorDripTimer - dt);
      }
      const anyActive =
        this.magicMirrorGlow > 0.01 ||
        this.magicMirrorLacyOpacity > 0.01 ||
        this.magicMirrorPeeActive ||
        this.magicMirrorDripTimer > 0;
      this.magicMirrorGroup.visible = anyActive && this.floorMode !== 'downstairs';
      this.magicMirrorPeeGroup.visible = this.magicMirrorPeeActive && this.floorMode !== 'downstairs';

      const g = this.magicMirrorGlow;
      const l = this.magicMirrorLacyOpacity;

      if (this.magicMirrorBackdrop) {
        const bMat = this.magicMirrorBackdrop.material as THREE.MeshBasicMaterial;
        bMat.opacity = g * (0.42 + Math.sin(t * 4.2) * 0.08);
        bMat.color.setHex(l > 0.15 ? 0x4c1d95 : 0x3b1d6e);
      }
      for (let i = 0; i < this.magicMirrorBorderBars.length; i++) {
        const bm = this.magicMirrorBorderBars[i].material as THREE.MeshBasicMaterial;
        bm.opacity = g * (0.68 + Math.sin(t * 6.5 + i) * 0.24);
        bm.color.setHex(l > 0.15 ? 0xfde047 : 0xe9d5ff);
      }
      if (this.magicMirrorLacyPlane) {
        (this.magicMirrorLacyPlane.material as THREE.MeshBasicMaterial).opacity = l;
        const gentleFloat = 1.47 + Math.sin(t * 2.4) * 0.014;
        this.magicMirrorLacyPlane.position.y = gentleFloat;
      }
      if (this.magicMirrorLacyHalo) {
        (this.magicMirrorLacyHalo.material as THREE.MeshBasicMaterial).opacity =
          l * (0.38 + Math.sin(t * 5.0) * 0.12);
        this.magicMirrorLacyHalo.scale.setScalar(0.95 + Math.sin(t * 3.8) * 0.08);
      }
      if (g > 0.01) {
        this.magicMirrorGroup.updateWorldMatrix(true, false);
        _tmpMirrorLightWorld.set(-0.11, 1.47, 0.004);
        this.magicMirrorGroup.localToWorld(_tmpMirrorLightWorld);
        claimVfxLight(
          false,
          l > 0.15 ? 0xfde68a : 0xd8b4fe,
          g * (2.6 + l * 1.8 + Math.sin(t * 5.2) * 0.45),
          4.5,
          1.6,
          _tmpMirrorLightWorld.x,
          _tmpMirrorLightWorld.y,
          _tmpMirrorLightWorld.z
        );
      }
      for (let i = 0; i < this.magicMirrorSparkles.length; i++) {
        const sp = this.magicMirrorSparkles[i];
        const a = sp.ang + t * sp.speed;
        const sm = sp.mesh.material as THREE.MeshBasicMaterial;
        const vis = g > 0.02 || l > 0.02;
        sp.mesh.visible = vis;
        if (vis) {
          sp.mesh.position.set(
            -0.11 + Math.cos(a) * sp.radX,
            1.47 + Math.sin(a) * sp.radY,
            -0.35
          );
          sp.mesh.rotation.set(t * 2.5 + i, t * 3.1, 0);
          const tw = 0.55 + Math.abs(Math.sin(t * 7.0 + i * 1.3)) * 0.75;
          sp.mesh.scale.setScalar(tw * (0.7 + l * 0.55));
          sm.opacity = Math.max(g, l) * (0.55 + Math.abs(Math.sin(t * 6.0 + i)) * 0.45);
        }
      }
      if (this.magicMirrorPeeActive && this.magicMirrorPeeSplash) {
        this.magicMirrorPeeSplash.scale.setScalar(0.8 + Math.abs(Math.sin(t * 22)) * 0.45);
      }
      for (let i = 0; i < this.magicMirrorPeeDrips.length; i++) {
        const dr = this.magicMirrorPeeDrips[i];
        const showDrip = this.magicMirrorPeeActive || this.magicMirrorDripTimer > 0;
        dr.mesh.visible = showDrip;
        if (showDrip) {
          const p = (t * 0.75 + dr.phase) % 1;
          dr.mesh.position.set(dr.x, dr.startY - p * 0.28, -0.357);
          const fade = this.magicMirrorPeeActive ? 0.78 : Math.min(0.78, (this.magicMirrorDripTimer / 2.6) * 0.78);
          (dr.mesh.material as THREE.MeshBasicMaterial).opacity = fade * (1 - p * 0.4);
        }
      }
    }

    // Secondary/ambient VFX light emitters (Red Laser Dot + Officer Billie Police Halo Strobe)
    if (this.redLaserActive && this.redLaserGroup.visible) {
      claimVfxLight(
        false,
        0xff1122,
        2.2,
        2.4,
        1.8,
        this.redLaserDotPos.x,
        this.redLaserDotPos.y,
        this.redLaserDotPos.z
      );
    }
    if (this.policeLightActive) {
      this.policeLightElapsed += dt;
      const blueHot =
        this.policeLightElapsed > 0
          ? Math.sin(this.policeLightElapsed * 22.0) >= 0
          : this.policeLightBlueHot;
      claimVfxLight(
        true,
        blueHot ? 0x2563eb : 0xef4444,
        2.0 + Math.abs(Math.sin(this.policeLightElapsed * 22.0)) * 0.9,
        4.4,
        1.5,
        this.policeLightPos.x,
        this.policeLightPos.y,
        this.policeLightPos.z
      );
    }

    // V2.61 Brisk Sims Spin-Change Puff & Sparkle Cloud VFX
    if (this.outfitPuffTimer > 0) {
      this.outfitPuffTimer -= dt;
      const alive = this.outfitPuffTimer > 0;
      const floorOk =
        this.floorMode === 'both' ||
        (this.floorMode === 'downstairs' && this.outfitPuffFloor === 0) ||
        (this.floorMode === 'upstairs' && this.outfitPuffFloor === 1);
      this.outfitPuffGroup.visible = alive && floorOk;
      if (alive) {
        const p = 1 - Math.max(0, this.outfitPuffTimer / 0.95);
        const expand = 0.22 + Math.sin(p * Math.PI * 0.65) * 0.85;
        const fade = Math.max(0, 1 - p * p);
        for (let i = 0; i < this.outfitPuffParticles.length; i++) {
          const pt = this.outfitPuffParticles[i];
          pt.mesh.position.set(
            pt.dirX * expand,
            pt.dirY * expand + p * (pt.isSparkle ? 0.38 : 0.18),
            pt.dirZ * expand
          );
          const sc = pt.baseScale * (pt.isSparkle ? Math.sin(p * Math.PI) * 1.25 : 0.65 + p * 0.95);
          pt.mesh.scale.setScalar(Math.max(0.01, sc));
          if (pt.isSparkle) {
            pt.mesh.rotation.y += dt * 7.5;
            pt.mesh.rotation.x += dt * 5.2;
          }
          (pt.mesh.material as THREE.MeshBasicMaterial).opacity = fade * (pt.isSparkle ? 0.95 : 0.78);
        }
      }
    }

    // Live stretched Rainbow Tug Rope subtle energetic vibration while tugging!
    if (this.tugRopeActive && this.tugRopeVfxGroup.visible) {
      this.tugRopeElapsed += dt;
      this.tugRopeVfxMesh.rotation.x = Math.sin(this.tugRopeElapsed * 24) * 0.12;
    }

    // V2.52 Cooking steam wisps above sizzling frying pan on Hob!
    if (this.kitchenHobState === 'cooking' && this.kitchenHobPanVfxGroup.visible) {
      this.kitchenHobElapsed += dt;
      for (let i = 0; i < this.hobSteamPuffs.length; i++) {
        const puff = this.hobSteamPuffs[i];
        const phase = (this.kitchenHobElapsed * 0.65 + i * 0.25) % 1;
        puff.visible = true;
        puff.position.set(
          Math.sin(this.kitchenHobElapsed * 2.2 + i * 1.4) * 0.045,
          0.06 + phase * 0.34,
          Math.cos(this.kitchenHobElapsed * 1.9 + i) * 0.035
        );
        puff.scale.setScalar(0.55 + phase * 1.25);
        (puff.material as THREE.MeshBasicMaterial).opacity = Math.sin(phase * Math.PI) * 0.36;
      }
    } else {
      for (const puff of this.hobSteamPuffs) puff.visible = false;
    }

    // V2.54 Warm pulsing emissive oven glow + gentle rising roast steam while dinner roasts!
    if (this.kitchenOvenActive && this.kitchenOvenGlowGroup.visible) {
      this.kitchenOvenElapsed += dt;
      this.ovenGlowWindowMat.opacity = 0.62 + Math.sin(this.kitchenOvenElapsed * 3.8) * 0.14;
      for (let i = 0; i < this.ovenSteamPuffs.length; i++) {
        const puff = this.ovenSteamPuffs[i];
        const phase = (this.kitchenOvenElapsed * 0.55 + i / this.ovenSteamPuffs.length) % 1;
        puff.visible = true;
        puff.position.set(
          -0.15 + Math.sin(this.kitchenOvenElapsed * 2.1 + i * 2.1) * 0.14,
          0.5 + phase * 0.48,
          0.38 + phase * 0.08
        );
        puff.scale.setScalar(0.62 + phase * 1.25);
        (puff.material as THREE.MeshBasicMaterial).opacity = Math.sin(phase * Math.PI) * 0.52;
      }
    } else {
      for (const puff of this.ovenSteamPuffs) puff.visible = false;
    }

    // V2.52 Rising soapy bubbles while Kandy washes dirty breakfast dishes in the Kitchen Sink!
    if (this.dirtySinkWashing && this.dirtySinkVfxGroup.visible) {
      this.dirtySinkElapsed += dt;
      for (let i = 0; i < this.sinkSudsBubbles.length; i++) {
        const b = this.sinkSudsBubbles[i];
        const phase = (this.dirtySinkElapsed * 0.9 + i * 0.14) % 1;
        b.position.set(
          ((i % 3) - 1) * 0.075 + Math.sin(this.dirtySinkElapsed * 3.1 + i) * 0.018,
          0.94 + phase * 0.2,
          (Math.floor(i / 3) - 1) * 0.075 + Math.cos(this.dirtySinkElapsed * 2.7 + i) * 0.018
        );
        b.scale.setScalar(0.55 + Math.sin(phase * Math.PI) * 0.7);
      }
    }

    // Silence unused pooled lights cleanly without toggling `.visible` (prevents shader recompiles!)
    if (!primaryUsed) this.vfxLightPrimary.intensity = 0;
    if (!secondaryUsed) this.vfxLightSecondary.intensity = 0;
  }

  /**
   * Positions & stretches the 3D rainbow tug rope cleanly between `posA` and `posB`
   * during active Living Room Tug-of-War matches (or hides it when `active` is false).
   */
  setTugRopeVFX(
    active: boolean,
    posA?: { x: number; y: number; z: number },
    posB?: { x: number; y: number; z: number }
  ): void {
    this.tugRopeActive = active;
    if (!active || !posA || !posB) {
      this.tugRopeVfxGroup.visible = false;
      return;
    }
    const dx = posB.x - posA.x;
    const dy = posB.y - posA.y;
    const dz = posB.z - posA.z;
    const dist = Math.max(0.24, Math.hypot(dx, dy, dz));
    this.tugRopeVfxGroup.position.set(
      (posA.x + posB.x) * 0.5,
      (posA.y + posB.y) * 0.5,
      (posA.z + posB.z) * 0.5
    );
    // Mesh shaft lies along local X (~0.36m total length); orient X toward (posB - posA)!
    const horiz = Math.max(0.001, Math.hypot(dx, dz));
    this.tugRopeVfxGroup.rotation.set(0, -Math.atan2(dz, dx), Math.atan2(dy, horiz));
    const stretchX = THREE.MathUtils.clamp(dist / 0.34, 0.9, 3.2);
    this.tugRopeVfxGroup.scale.set(stretchX, 1.15, 1.15);
    this.tugRopeVfxGroup.visible = this.floorMode !== 'upstairs';
  }

  /**
   * Shows or hides an open book parked cleanly on top of the Coffee Table while Kandy
   * steps away to deal with a reading interruption (Rani Door, Ginger Intruder, etc.).
   */
  setParkedBookVFX(
    genre: BookGenre | null,
    tableCenter?: { x: number; y: number; z: number },
    rotationDeg = 0
  ): void {
    this.parkedBookGenre = genre;
    for (const g of ['comic_book', 'it_manual', 'sport_book'] as const) {
      this.parkedBookMeshes[g].visible = g === genre;
    }
    if (!genre || !tableCenter) {
      this.parkedBookVfxGroup.visible = false;
      return;
    }
    const rad = (-rotationDeg * Math.PI) / 180;
    const lx = -0.02;
    const lz = -0.18;
    this.parkedBookVfxGroup.position.set(
      tableCenter.x + lx * Math.cos(rad) + lz * Math.sin(rad),
      tableCenter.y + 0.456,
      tableCenter.z - lx * Math.sin(rad) + lz * Math.cos(rad)
    );
    this.parkedBookVfxGroup.rotation.set(0, rad + 0.14, 0);
    this.parkedBookVfxGroup.visible = this.floorMode !== 'upstairs';
  }

  /**
   * Renders Kandy's active Kitchen Counter prep props, sizzling Hob frying pan + steam,
   * and Coffee Table breakfast plate / parked bowl (strictly 0 added PointLights).
   */
  setKitchenMealVFX(state: KitchenMealVfxState): void {
    const showDown = this.floorMode !== 'upstairs';

    // 1. Kitchen Counter prep / parked items
    this.kitchenCounterActive = state.counterItems.length > 0 && Boolean(state.counterPos);
    for (const [key, mesh] of Object.entries(this.kitchenCounterMeshes)) {
      if (mesh) mesh.visible = state.counterItems.includes(key as KitchenPropItem);
    }
    if (this.kitchenCounterActive && state.counterPos) {
      const rad = (-(state.counterRot ?? 0) * Math.PI) / 180;
      this.kitchenCounterVfxGroup.position.set(state.counterPos.x, state.counterPos.y, state.counterPos.z);
      this.kitchenCounterVfxGroup.rotation.set(0, rad, 0);
      this.kitchenCounterVfxGroup.visible = showDown;
    } else {
      this.kitchenCounterVfxGroup.visible = false;
    }

    // 2. Hob frying pan (empty / cooking with rising steam / cooked)
    this.kitchenHobState = state.hobPos ? state.hobPan : 'none';
    this.hobPanEmptyMesh.visible = this.kitchenHobState === 'empty';
    this.hobPanSizzlingMesh.visible =
      this.kitchenHobState === 'cooking' || this.kitchenHobState === 'cooked';
    if (this.kitchenHobState !== 'none' && state.hobPos) {
      const rad = (-(state.hobRot ?? 0) * Math.PI) / 180;
      // Front-left hob ring on fitted kitchen_cooker_run (`ovenX = -0.15`, `rx = -0.16`, `rz = +0.02`)
      const lx = -0.31;
      const lz = 0.02;
      this.kitchenHobPanVfxGroup.position.set(
        state.hobPos.x + lx * Math.cos(rad) + lz * Math.sin(rad),
        state.hobPos.y + 0.928,
        state.hobPos.z - lx * Math.sin(rad) + lz * Math.cos(rad)
      );
      this.kitchenHobPanVfxGroup.rotation.set(0, rad, 0);
      this.kitchenHobPanVfxGroup.visible = showDown;
    } else {
      this.kitchenHobPanVfxGroup.visible = false;
      for (const puff of this.hobSteamPuffs) puff.visible = false;
    }

    // 2b. Built-in Double Oven warm emissive glow while roasting Chicken & Veg dinner!
    this.kitchenOvenActive = state.ovenState === 'cooking' && Boolean(state.hobPos);
    if (this.kitchenOvenActive && state.hobPos) {
      const rad = (-(state.hobRot ?? 0) * Math.PI) / 180;
      this.kitchenOvenGlowGroup.position.set(state.hobPos.x, state.hobPos.y, state.hobPos.z);
      this.kitchenOvenGlowGroup.rotation.set(0, rad, 0);
      this.kitchenOvenGlowGroup.visible = showDown;
    } else {
      this.kitchenOvenGlowGroup.visible = false;
      for (const puff of this.ovenSteamPuffs) puff.visible = false;
    }

    // 3. Coffee Table breakfast/dinner plate / parked bowl
    this.tableBreakfastActive = state.tableItems.length > 0 && Boolean(state.tablePos);
    for (const [key, mesh] of Object.entries(this.tableBreakfastMeshes)) {
      if (mesh) mesh.visible = state.tableItems.includes(key as KitchenPropItem);
    }
    if (this.tableBreakfastActive && state.tablePos) {
      const rad = (-(state.tableRot ?? 0) * Math.PI) / 180;
      this.tableBreakfastVfxGroup.position.set(state.tablePos.x, state.tablePos.y, state.tablePos.z);
      this.tableBreakfastVfxGroup.rotation.set(0, rad, 0);
      this.tableBreakfastVfxGroup.visible = showDown;
    } else {
      this.tableBreakfastVfxGroup.visible = false;
    }

    // 4. Round Oak Pedestal Table lunch sandwich plate & coffee mug
    const diningItems = state.diningItems ?? [];
    this.diningLunchActive = diningItems.length > 0 && Boolean(state.diningPos);
    for (const [key, mesh] of Object.entries(this.diningLunchMeshes)) {
      if (mesh) mesh.visible = diningItems.includes(key as KitchenPropItem);
    }
    if (this.diningLunchActive && state.diningPos) {
      const rad = (-(state.diningRot ?? 0) * Math.PI) / 180;
      this.diningLunchVfxGroup.position.set(state.diningPos.x, state.diningPos.y, state.diningPos.z);
      this.diningLunchVfxGroup.rotation.set(0, rad, 0);
      this.diningLunchVfxGroup.visible = showDown;
    } else {
      this.diningLunchVfxGroup.visible = false;
    }
  }

  /**
   * Renders persistent dirty meal dishes stacked inside the stainless Kitchen Sink basin
   * plus animated soap suds bubbles while Kandy washes up (strictly 0 added PointLights).
   */
  setDirtySinkVFX(state: DirtySinkVfxState): void {
    const showDown = this.floorMode !== 'upstairs';
    this.dirtySinkActive = state.items.length > 0 && Boolean(state.sinkPos);
    this.dirtySinkWashing = this.dirtySinkActive && state.washing;

    for (const key of [
      'cereal_bowl',
      'frying_pan',
      'breakfast_plate',
      'lunch_plate',
      'roast_tray',
      'dinner_plate',
    ] as const) {
      this.dirtySinkMeshes[key].visible = state.items.includes(key);
    }
    this.sinkSudsGroup.visible = this.dirtySinkWashing;

    if (this.dirtySinkActive && state.sinkPos) {
      const rad = (-(state.sinkRot ?? 0) * Math.PI) / 180;
      // Main stainless steel sink basin inside kitchen_sink_washer_run (`local x = 0.0, z = +0.10`)
      const lx = 0.0;
      const lz = 0.1;
      this.dirtySinkVfxGroup.position.set(
        state.sinkPos.x + lx * Math.cos(rad) + lz * Math.sin(rad),
        state.sinkPos.y,
        state.sinkPos.z - lx * Math.sin(rad) + lz * Math.cos(rad)
      );
      this.dirtySinkVfxGroup.rotation.set(0, rad, 0);
      this.dirtySinkVfxGroup.visible = showDown;
    } else {
      this.dirtySinkVfxGroup.visible = false;
    }
  }

  /** Triggers a 0.95s joyful Sims spin-change sparkle-puff cloud around `pos` (strictly 0 PointLights!). */
  triggerOutfitChangePuff(pos: { x: number; y: number; z: number }, floor: 0 | 1): void {
    this.outfitPuffFloor = floor;
    this.outfitPuffGroup.position.set(pos.x, pos.y + 1.05, pos.z);
    this.outfitPuffTimer = 0.95;
    this.outfitPuffGroup.visible =
      this.floorMode === 'both' ||
      (this.floorMode === 'downstairs' && floor === 0) ||
      (this.floorMode === 'upstairs' && floor === 1);
  }

  /**
   * V2.65 Updates Neighbour Lacy's stacked courier parcels (0..3 boxes) beside the Front Door
   * (strictly 0 PointLights, Floor 0 cutaway-aware & directly clickable via `getLacyParcelStackTarget()`).
   */
  setLacyParcelStackVFX(
    count: number,
    pos?: { x: number; y: number; z: number }
  ): void {
    const clamped = Math.max(0, Math.min(3, Math.round(count)));
    this.lacyParcelStackCount = clamped;
    updateLacyParcelStackMesh(this.lacyParcelStackGroup, clamped);
    if (pos) {
      this.lacyParcelStackGroup.position.set(pos.x, pos.y, pos.z);
    }
    this.lacyParcelStackGroup.visible = clamped > 0 && this.floorMode !== 'upstairs';
  }

  getLacyParcelStackTarget(): THREE.Group {
    return this.lacyParcelStackGroup;
  }
}
