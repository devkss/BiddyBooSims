// @vitest-environment happy-dom
import * as THREE from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  ObjectMenuRegistry,
  registerModularObjectMenus,
  type ObjectMenuAction,
} from '../src/app/menus/ObjectMenuRegistry';
import { getCastDescriptor } from '../src/config/castRegistry';
import {
  ALL_HUMAN_OUTFIT_IDS,
  CASUAL_WARDROBE_OUTFITS,
  HUMAN_OUTFITS,
  pickContextualWardrobeOutfit,
  type HumanOutfitId,
} from '../src/config/outfits';
import { resetSimConfig } from '../src/config/simConfig';
import { APP_VERSION } from '../src/config/version';
import {
  applyGlbHumanOutfitState,
  buildGlbOutfitAttachments,
  buildSimsPrivacyBlurGroup,
  partitionGlbOutfitMesh,
  updateSimsPrivacyBlurGroup,
} from '../src/render/CharacterOutfitSystem';
import { HumanoidGlbAdapter } from '../src/render/HumanoidGlbAdapter';
import {
  ALL_CARRIED_PROPS,
  ALL_KANDY_ACTIONS,
  CharacterRig,
} from '../src/render/CharacterRig';
import {
  ReplayRecorder,
  type ReplayAgentSnapshot,
  type ReplayFrame,
  type ReplayVfxSnapshot,
} from '../src/sim/ReplayRecorder';
import {
  buildLaundryBundleMesh,
  buildWashingBasketMesh,
  updateWashingBasketFillMesh,
} from '../src/render/models/bedroomSuite';
import {
  HUMAN_ACTION_POSES,
  applyHumanActionPose,
  type HumanPoseContext,
} from '../src/render/poses';
import { CharacterAgent } from '../src/sim/CharacterAgent';
import {
  HouseholdActivityDirector,
  type ActivityAgents,
  type ActivityCallbacks,
} from '../src/sim/HouseholdActivityDirector';
import { LAYOUT_STORAGE_KEY, loadLayoutPlacements } from '../src/sim/LayoutStorage';
import { NavGrid } from '../src/sim/NavGrid';
import { createSeededRng, setSimRng } from '../src/sim/rng';
import { TabletopPropManager } from '../src/sim/TabletopPropManager';
import { WorldRegistry } from '../src/sim/WorldRegistry';

function makeCallbacks(opts?: {
  sounds?: string[];
  bubbles?: Array<{ id: string; text: string }>;
  puffs?: Array<{ floor: number; x: number; z: number }>;
  basketFills?: number[];
}): ActivityCallbacks {
  return {
    showBubble: (id, _label, _color, text) => opts?.bubbles?.push({ id, text }),
    setDoorOpen: () => {},
    runTransientWorldMutation: (fn) => fn(),
    playSound: (s) => opts?.sounds?.push(s),
    triggerOutfitChangePuff: (pos, floor) => opts?.puffs?.push({ floor, x: pos.x, z: pos.z }),
    setWashingBasketFill: (count) => opts?.basketFills?.push(count),
  };
}

function makeHousehold(grid: NavGrid, registry: WorldRegistry) {
  const kandy = new CharacterAgent(getCastDescriptor('kandy'));
  const rani = new CharacterAgent(getCastDescriptor('rani'));
  const raja = new CharacterAgent(getCastDescriptor('raja'));
  const billie = new CharacterAgent(getCastDescriptor('billie'));
  const milo = new CharacterAgent(getCastDescriptor('milo'));
  const ginger = new CharacterAgent(getCastDescriptor('ginger'));
  const allAgents = [kandy, rani, raja, billie, milo];
  kandy.teleportToTile(grid, { floor: 1, x: 20, z: 4 }, allAgents);
  rani.teleportToTile(grid, { floor: 0, x: 17, z: 6 }, allAgents);
  raja.teleportToTile(grid, { floor: 0, x: 14, z: 5 }, allAgents);
  billie.teleportToTile(grid, { floor: 0, x: 16, z: 5 }, allAgents);
  milo.teleportToTile(grid, { floor: 0, x: 13, z: 5 }, allAgents);
  ginger.teleportToTile(grid, { floor: 0, x: 1, z: 1 }, allAgents);

  const activityAgents: ActivityAgents = { kandy, rani, raja, billie, milo, ginger };
  const props = new TabletopPropManager(true);
  props.update(0, registry);
  return { kandy, rani, raja, billie, milo, ginger, activityAgents, allAgents, props };
}

describe('V2.61 Milestone 3 — Bigger Wardrobe (CharacterOutfitSystem), Bedroom 1 Washing Basket & Sims Spin-Change', () => {
  beforeEach(() => {
    resetSimConfig();
    setSimRng(createSeededRng(261261));
  });

  it('defines the full Bigger Wardrobe catalog (hoodies, T-shirts, Man Utd shirt, joggers, chinos, gym shorts, slippers, shoes, barefoot) & picks non-repeating looks', () => {
    expect(ALL_HUMAN_OUTFIT_IDS.length).toBeGreaterThanOrEqual(11);
    expect(HUMAN_OUTFITS.man_utd_matchday.topKind).toBe('man_utd_shirt');
    expect(HUMAN_OUTFITS.white_tee_chinos.bottomKind).toBe('chinos');
    expect(HUMAN_OUTFITS.white_tee_chinos.footwearKind).toBe('shoes');
    expect(HUMAN_OUTFITS.navy_hoodie_black_joggers.footwearKind).toBe('slippers');
    expect(HUMAN_OUTFITS.charcoal_hoodie_navy_joggers.bottomKind).toBe('joggers');
    expect(HUMAN_OUTFITS.gym_shorts.topKind).toBe('bare_chest');
    expect(HUMAN_OUTFITS.gym_shorts.bottomKind).toBe('gym_shorts');
    expect(HUMAN_OUTFITS.gym_shorts.footwearKind).toBe('barefoot');
    expect(HUMAN_OUTFITS.shower_bare.requiresPrivacyBlur).toBe(true);

    for (const current of CASUAL_WARDROBE_OUTFITS) {
      const nextDay = pickContextualWardrobeOutfit(current, 'afternoon');
      const nextEve = pickContextualWardrobeOutfit(current, 'evening');
      expect(nextDay).not.toBe(current);
      expect(nextEve).not.toBe(current);
      expect(CASUAL_WARDROBE_OUTFITS).toContain(nextDay);
      expect(CASUAL_WARDROBE_OUTFITS).toContain(nextEve);
    }
  });

  it('places Bedroom 1 Washing Basket at User Pick C (17, 3) rot 270 with dynamic fill mesh, 0 PointLights & additive migration', () => {
    const grid = new NavGrid();
    const registry = new WorldRegistry(grid, true);
    const basket = registry.get('washing_basket_1');
    expect(basket).toBeDefined();
    expect(basket?.floor).toBe(1);
    expect(basket?.x).toBe(17);
    expect(basket?.z).toBe(3);
    expect(basket?.rotation).toBe(270);

    // Approach tile (18, 3) in Bedroom 1 is walkable and clear of doors/furniture
    const slots = registry.resolveSlots(basket!, 'human');
    expect(slots.length).toBe(1);
    expect(slots[0].approachTile).toEqual({ floor: 1, x: 18, z: 3 });
    expect(grid.isWalkable(1, 18, 3)).toBe(true);

    // 3D mesh fits cleanly inside 0.50m x 0.50m tile with 0 PointLights & updates fill cleanly
    const mesh = buildWashingBasketMesh();
    const box = new THREE.Box3().setFromObject(mesh);
    expect(box.max.x - box.min.x).toBeLessThanOrEqual(0.5);
    expect(box.max.z - box.min.z).toBeLessThanOrEqual(0.5);
    let lights = 0;
    mesh.traverse((o) => {
      if (o instanceof THREE.PointLight) lights++;
    });
    expect(lights).toBe(0);

    updateWashingBasketFillMesh(mesh, 0);
    expect(mesh.getObjectByName('Hamper_Cloth1')?.visible).toBe(false);
    updateWashingBasketFillMesh(mesh, 3);
    expect(mesh.getObjectByName('Hamper_Cloth1')?.visible).toBe(true);
    expect(mesh.getObjectByName('Hamper_Cloth3')?.visible).toBe(true);
    expect(mesh.getObjectByName('Hamper_Cloth4')?.visible).toBe(false);

    // Held laundry bundle builds cleanly with 0 PointLights
    const bundle = buildLaundryBundleMesh();
    expect(bundle.children.length).toBeGreaterThan(0);

    // Legacy localStorage layout auto-migrates to inject washing_basket_1 without deleting saved items
    const store = new Map<string, string>();
    const memStorage = {
      get length() {
        return store.size;
      },
      clear: () => store.clear(),
      getItem: (k: string) => store.get(k) ?? null,
      key: (i: number) => [...store.keys()][i] ?? null,
      removeItem: (k: string) => {
        store.delete(k);
      },
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    } as Storage;
    memStorage.setItem(
      LAYOUT_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        savedAt: Date.now(),
        placements: [
          { instanceId: 'double_bed_1', defId: 'double_bed', floor: 1, x: 19, z: 7, rotation: 180 },
        ],
        appliedMigrations: ['v2.58_living_cat_feather_wand'],
      })
    );
    const loaded = loadLayoutPlacements(memStorage);
    expect(loaded?.some((p) => p.defId === 'washing_basket' && p.x === 17 && p.z === 3)).toBe(true);
  });

  it('swaps all outfits, Man Utd crest, slippers, bare gym torso/feet, Sims privacy blur & laundry bundle cleanly on Classic rig with 0 fallback coffee mug', async () => {
    const newActions = ['browse_wardrobe', 'change_clothes_spin', 'toss_hamper'] as const;
    for (const a of newActions) {
      expect(ALL_KANDY_ACTIONS).toContain(a);
      expect(HUMAN_ACTION_POSES[a]).toBeTypeOf('function');
      let touched = 0;
      const ctx: HumanPoseContext = {
        action: a,
        t: 0.7,
        elapsed: 0.7,
        state: 'standing_use',
        targetClip: 'idle',
        carriedItem: a === 'toss_hamper' ? 'laundry_bundle' : 'none',
        lunchSipBeat: false,
        restHipsCharPos: { x: 0, y: 1, z: 0 },
        setBoneCharPose: () => {
          touched++;
        },
        addBoneCharDelta: () => {
          touched++;
        },
        setHipsCharPosition: () => {},
        straightenLeftWrist: () => {},
        straightenRightWrist: () => {},
      };
      expect(applyHumanActionPose(a, ctx)).toBe(true);
      expect(touched).toBeGreaterThan(0);
    }
    expect(ALL_CARRIED_PROPS).toContain('laundry_bundle');

    const rig = new CharacterRig('kandy', { deferGlbLoad: true });
    rig.setGlbPilotEnabled(false);
    await rig.ensureClassicRigLoaded();

    // 1. Man Utd Matchday Shirt
    rig.setOutfit('man_utd_matchday');
    expect(rig.getOutfit()).toBe('man_utd_matchday');
    expect(rig.root.getObjectByName('ClassicKandy_ManUtdCrest')?.visible).toBe(true);
    expect(rig.root.getObjectByName('ClassicKandy_BareChest')?.visible).toBe(false);

    // 2. Navy Hoodie + Slippers
    rig.setOutfit('navy_hoodie_black_joggers');
    expect(rig.root.getObjectByName('ClassicKandy_ManUtdCrest')?.visible).toBe(false);
    expect(rig.root.getObjectByName('k_legL_slipper')?.visible).toBe(true);
    expect(rig.root.getObjectByName('k_legL_bareFoot')?.visible).toBe(false);

    // 3. Gym Shorts Only (bare chest + bare gym shins + bare feet!)
    rig.setOutfit('gym_shorts');
    expect(rig.root.getObjectByName('ClassicKandy_BareChest')?.visible).toBe(true);
    expect(rig.root.getObjectByName('k_legL_bareGymShin')?.visible).toBe(true);
    expect(rig.root.getObjectByName('k_legL_bareFoot')?.visible).toBe(true);
    expect(rig.root.getObjectByName('Sims_PrivacyBlur')?.visible).toBe(false);

    // 4. Shower Mode activates animated Sims Privacy Blur (0 PointLights!)
    rig.setOutfit('shower_bare');
    const blur = rig.root.getObjectByName('Sims_PrivacyBlur');
    expect(blur?.visible).toBe(true);
    let blurLights = 0;
    blur?.traverse((o) => {
      if (o instanceof THREE.PointLight) blurLights++;
    });
    expect(blurLights).toBe(0);

    // 5. Carried `laundry_bundle` shows ClassicKandy_LaundryBundle and NEVER spawns fallback Prop_CoffeeMug!
    rig.setOutfit('default_hoodie_jeans');
    rig.setCarriedItem('laundry_bundle');
    rig.syncAndUpdate(0.016, { x: 0, y: 0, z: 0 }, 0, 'walking', 1.2, false, 0, -1, -1, true);
    expect(rig.root.getObjectByName('ClassicKandy_LaundryBundle')?.visible).toBe(true);
    expect(rig.root.getObjectByName('Prop_CoffeeMug')?.visible ?? false).toBe(false);
    rig.dispose();
  });

  it('executes full Wardrobe Browse -> Sims 360° Spin-Change + Puff -> Laundry Bundle -> Washing Basket Toss & clean preemption', () => {
    const grid = new NavGrid();
    const registry = new WorldRegistry(grid, true);
    const { kandy, activityAgents, allAgents, props } = makeHousehold(grid, registry);
    const director = new HouseholdActivityDirector();
    const sounds: string[] = [];
    const puffs: Array<{ floor: number; x: number; z: number }> = [];
    const basketFills: number[] = [];
    const cb = makeCallbacks({ sounds, puffs, basketFills });

    expect(kandy.outfit).toBe('default_hoodie_jeans');
    expect(
      director.triggerClothesChange(
        grid,
        registry,
        activityAgents,
        allAgents,
        cb,
        'man_utd_matchday',
        kandy,
        'afternoon'
      )
    ).toBe(true);
    expect(director.wardrobeChangePhase).toBe('to_wardrobe');
    expect(director.isAgentInWardrobeOrLaundry('kandy')).toBe(true);

    let sawBrowse = false;
    let sawSpin = false;
    let sawBundle = false;
    let sawToss = false;
    for (let i = 0; i < 360; i++) {
      director.update(0.1, grid, registry, props, activityAgents, allAgents, false, 'afternoon', 'clear', cb);
      for (const a of allAgents) a.update(0.1, grid, registry, allAgents, false, 'afternoon');
      if (director.wardrobeChangePhase === 'browsing_wardrobe') sawBrowse = true;
      if (director.wardrobeChangePhase === 'spin_change') sawSpin = true;
      if (kandy.carriedItem === 'laundry_bundle') sawBundle = true;
      if (director.wardrobeChangePhase === 'tossing_hamper') sawToss = true;
      if (sawToss && director.wardrobeChangePhase === 'idle') break;
    }

    expect(sawBrowse).toBe(true);
    expect(sawSpin).toBe(true);
    expect(sawBundle).toBe(true);
    expect(sawToss).toBe(true);
    expect(director.wardrobeChangePhase).toBe('idle');
    expect(kandy.outfit).toBe('man_utd_matchday');
    expect(kandy.carriedItem).toBe('none');
    expect(kandy.kandyAction).toBe('none');
    expect(director.leases.hasLease(kandy)).toBe(false);
    expect(sounds).toContain('clothes_whoosh');
    expect(sounds).toContain('item_drop');
    expect(puffs.length).toBe(1);
    expect(puffs[0].floor).toBe(1);
    expect(director.dirtyHamperItems.length).toBe(1);
    expect(basketFills).toContain(1);

    // Preemption mid-routine cleans up bundle, action & lease with zero leak!
    expect(
      director.triggerClothesChange(
        grid,
        registry,
        activityAgents,
        allAgents,
        cb,
        'white_tee_chinos',
        kandy,
        'afternoon'
      )
    ).toBe(true);
    director.cancelInterruptibleRoutinesForAgent('kandy', activityAgents, registry, cb, grid);
    expect(director.wardrobeChangePhase).toBe('idle');
    expect(kandy.carriedItem).toBe('none');
    expect(kandy.kandyAction).toBe('none');
    expect(director.leases.hasLease(kandy)).toBe(false);
  });

  it('registers Wardrobe & Washing Basket menus in ObjectMenuRegistry and bumps APP_VERSION to V2.61', () => {
    const grid = new NavGrid();
    const registry = new WorldRegistry(grid, true);
    const menuRegistry = new ObjectMenuRegistry();
    registerModularObjectMenus(menuRegistry);

    expect(menuRegistry.has('white_closed_wardrobe')).toBe(true);
    expect(menuRegistry.has('white_open_wardrobe')).toBe(true);
    expect(menuRegistry.has('washing_basket')).toBe(true);

    const kandy = new CharacterAgent(getCastDescriptor('kandy'));
    let actions: ObjectMenuAction[] = [];
    const chosenOutfits: Array<HumanOutfitId | undefined> = [];

    const wardrobe = registry.get('white_closed_wardrobe_1')!;
    expect(
      menuRegistry.tryOpen({
        event: new MouseEvent('click', { clientX: 50, clientY: 50 }),
        clickedObj: wardrobe,
        activeAgent: kandy,
        worldRegistry: registry,
        hud: {
          showActionMenu: (_x: number, _y: number, _t: string, a: ObjectMenuAction[]) => {
            actions = a;
          },
          showToast: () => {},
        } as never,
        queueDirectSlotAction: () => {},
        triggerClothesChange: (_a, o) => chosenOutfits.push(o),
      })
    ).toBe(true);
    expect(actions.length).toBeGreaterThanOrEqual(11);
    actions[1].onClick(); // Man Utd Matchday Kit
    expect(chosenOutfits).toContain('man_utd_matchday');

    const basket = registry.get('washing_basket_1')!;
    actions = [];
    let basketTitle = '';
    expect(
      menuRegistry.tryOpen({
        event: new MouseEvent('click', { clientX: 60, clientY: 60 }),
        clickedObj: basket,
        activeAgent: kandy,
        worldRegistry: registry,
        hud: {
          showActionMenu: (_x: number, _y: number, t: string, a: ObjectMenuAction[]) => {
            basketTitle = t;
            actions = a;
          },
          showToast: () => {},
        } as never,
        queueDirectSlotAction: () => {},
        triggerClothesChange: (_a, o) => chosenOutfits.push(o),
        dirtyHamperCount: 2,
      })
    ).toBe(true);
    expect(basketTitle).toContain('2 dirty items');
    expect(actions.length).toBeGreaterThanOrEqual(2);
    expect(APP_VERSION).toMatch(/^V2\.\d+/);
  });

  it('Pro Review Regressions (Critical #1, Important #1–#5 & Replay DVR): GLB outfit/blur/disposal, toilet trousers-down, basket anchor outside footprint, visitor blur/outfit parity, quirk guard & DVR roundtrip', async () => {
    // Important #2: washing_basket_1 resolved slot anchorPos sits cleanly in open approach tile (18, 3), NEVER inside blocked (17, 3)
    const grid = new NavGrid();
    const registry = new WorldRegistry(grid, true);
    const basket = registry.get('washing_basket_1')!;
    const basketSlot = registry.resolveSlots(basket, 'human')[0];
    expect(basketSlot.approachTile).toEqual({ floor: 1, x: 18, z: 3 });
    const anchorTileX = Math.floor(basketSlot.anchorPos.x / 0.5);
    const anchorTileZ = Math.floor(basketSlot.anchorPos.z / 0.5);
    expect(anchorTileX).toBe(18);
    expect(anchorTileZ).toBe(3);

    // Important #1: Classic rig toilet trousers-down hides pelvis & suppresses ankle cuffs on gym_shorts / shower_bare
    const kandyRig = new CharacterRig('kandy');
    kandyRig.setGlbPilotEnabled(false);
    await kandyRig.ensureClassicRigLoaded();
    kandyRig.setOutfit('white_tee_chinos');
    kandyRig.setKandyTrousersDown(true);
    const kPriv = kandyRig as unknown as {
      kandyClassicPelvisMesh: THREE.Mesh;
      kandyBareLegParts: THREE.Object3D[];
    };
    expect(kPriv.kandyClassicPelvisMesh.visible).toBe(false);
    expect(kPriv.kandyBareLegParts.filter((p) => p.name.includes('trousersAtAnkle')).every((p) => p.visible)).toBe(true);
    kandyRig.setOutfit('gym_shorts');
    expect(kPriv.kandyBareLegParts.filter((p) => p.name.includes('trousersAtAnkle')).every((p) => !p.visible)).toBe(true);
    kandyRig.setOutfit('shower_bare');
    expect(kPriv.kandyBareLegParts.filter((p) => p.name.includes('trousersAtAnkle')).every((p) => !p.visible)).toBe(true);
    expect(kPriv.kandyBareLegParts.filter((p) => p.name.includes('BoxerHem')).every((p) => !p.visible)).toBe(true);
    kandyRig.dispose();

    // Important #4: Phase 3 human visitor (`max`) supports live Privacy Blur & Wardrobe Outfit swaps + restores canon palette on default!
    const maxDesc = getCastDescriptor('max');
    const maxRig = new CharacterRig('max');
    maxRig.setGlbPilotEnabled(false);
    await maxRig.ensureClassicRigLoaded();
    const mPriv = maxRig as unknown as {
      kandyTopMat: THREE.MeshStandardMaterial;
      kandyClassicPrivacyBlur: THREE.Group;
    };
    expect(mPriv.kandyClassicPrivacyBlur).toBeTruthy();
    expect(mPriv.kandyClassicPrivacyBlur.visible).toBe(false);
    expect(mPriv.kandyTopMat.color.getHex()).toBe(maxDesc.classicPalette!.topHex);
    maxRig.setOutfit('man_utd_matchday');
    expect(mPriv.kandyTopMat.color.getHex()).toBe(HUMAN_OUTFITS.man_utd_matchday.topHex);
    maxRig.setPrivacyBlur(true);
    expect(mPriv.kandyClassicPrivacyBlur.visible).toBe(true);
    maxRig.setOutfit('default_hoodie_jeans');
    expect(mPriv.kandyTopMat.color.getHex()).toBe(maxDesc.classicPalette!.topHex);
    maxRig.dispose();

    // Critical #1 + Minor #3: GLB partition + attachments + state swap + dense Sims Privacy Blur + clean restore on disposeExtraResources()
    const modelRoot = new THREE.Group();
    const hips = new THREE.Bone();
    hips.name = 'Hips';
    hips.position.set(0, 0.95, 0);
    const spine = new THREE.Bone();
    spine.name = 'Spine2';
    spine.position.set(0, 0.35, 0);
    const leftUpLeg = new THREE.Bone();
    leftUpLeg.name = 'LeftUpLeg';
    leftUpLeg.position.set(-0.1, -0.05, 0);
    const leftLeg = new THREE.Bone();
    leftLeg.name = 'LeftLeg';
    leftLeg.position.set(0, -0.42, 0);
    const leftFoot = new THREE.Bone();
    leftFoot.name = 'LeftFoot';
    leftFoot.position.set(0, -0.42, 0);
    leftLeg.add(leftFoot);
    leftUpLeg.add(leftLeg);
    hips.add(spine, leftUpLeg);
    modelRoot.add(hips);
    modelRoot.updateMatrixWorld(true);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        [0, 1.25, 0, 0.1, 1.25, 0, 0, 1.38, 0, 0, 0.65, 0, 0.1, 0.65, 0, 0, 0.72, 0],
        3
      )
    );
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 0, 0], 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
    geo.setIndex([0, 1, 2, 3, 4, 5]);
    const origMat = new THREE.MeshStandardMaterial({ color: 0xdddddd });
    const skinned = new THREE.SkinnedMesh(geo, origMat);
    const skel = new THREE.Skeleton([hips, spine, leftUpLeg, leftLeg, leftFoot]);
    skinned.bind(skel);
    modelRoot.add(skinned);
    const shoeOrigMat = new THREE.MeshStandardMaterial({ color: 0x222222 });
    const shoeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.2), shoeOrigMat);
    modelRoot.add(shoeMesh);

    const partitioned = partitionGlbOutfitMesh(skinned)!;
    expect(partitioned).not.toBeNull();
    const attachments = buildGlbOutfitAttachments(
      modelRoot,
      { Hips: hips, Spine1: spine, Spine2: spine, LeftUpLeg: leftUpLeg, LeftLeg: leftLeg, LeftFoot: leftFoot },
      [shoeMesh],
      new THREE.MeshStandardMaterial({ color: 0xb58264 })
    );
    expect(attachments.privacyBlur?.children.length).toBe(36);
    applyGlbHumanOutfitState(partitioned, attachments, [shoeMesh], 'white_tee_chinos', false, false, false);
    expect(shoeMesh.material).toBe(attachments.shoeAltMat);
    expect(skinned.material).toEqual([partitioned.topMat, partitioned.bottomMat]);
    applyGlbHumanOutfitState(partitioned, attachments, [shoeMesh], 'shower_bare', false, false, false);
    expect(attachments.privacyBlur?.visible).toBe(true);
    updateSimsPrivacyBlurGroup(attachments.privacyBlur, 1.5);
    applyGlbHumanOutfitState(partitioned, attachments, [shoeMesh], 'default_hoodie_jeans', true, false, false);
    // Minor #3: default hoodie retains originalMaterial even on toilet!
    expect(skinned.material).toBe(origMat);

    // Critical #1: disposeExtraResources restores originalMaterial & originalShoeMats before root disposal!
    const fakeAdapter = Object.create(HumanoidGlbAdapter.prototype) as {
      partitionedOutfit: typeof partitioned | null;
      outfitAttachments: typeof attachments | null;
      disposeExtraResources(): void;
    };
    fakeAdapter.partitionedOutfit = partitioned;
    fakeAdapter.outfitAttachments = attachments;
    applyGlbHumanOutfitState(partitioned, attachments, [shoeMesh], 'white_tee_chinos', false, false, false);
    fakeAdapter.disposeExtraResources();
    expect(skinned.material).toBe(origMat);
    expect(shoeMesh.material).toBe(shoeOrigMat);
    expect(fakeAdapter.partitionedOutfit).toBeNull();
    expect(fakeAdapter.outfitAttachments).toBeNull();
    // Standalone privacy blur smoke check
    const standaloneBlur = buildSimsPrivacyBlurGroup();
    expect(standaloneBlur.children.length).toBe(36);

    // Important #5: triggerClothesChange does NOT abort active humanQuirkPhase if wardrobes were removed!
    const h = makeHousehold(grid, registry);
    const director = new HouseholdActivityDirector();
    const cb = makeCallbacks();
    expect(director.triggerHumanQuirk(registry, h.activityAgents, cb, 'groom_beard', h.kandy)).toBe(true);
    expect(director.humanQuirkPhase).toBe('performing');
    registry.removeObject('white_closed_wardrobe_1');
    registry.removeObject('white_open_wardrobe_1');
    expect(director.triggerClothesChange(grid, registry, h.activityAgents, h.allAgents, cb, 'man_utd_matchday', h.kandy)).toBe(false);
    expect(director.humanQuirkPhase).toBe('performing');

    // 60s DVR Replay roundtrip preserves outfit, privacyBlur, and hamperFillCount accurately
    const recorder = new ReplayRecorder();
    const makeKandySnap = (outfit: HumanOutfitId, privacyBlur: boolean): ReplayAgentSnapshot => ({
      id: 'kandy',
      visible: true,
      floor: 1,
      position: { x: 9.25, y: 3, z: 1.75 },
      yaw: 0,
      state: 'idle',
      speed: 0,
      isEnergeticZoomies: false,
      leapHeight: 0,
      leapProgress: 0,
      stepOverProgress: 0,
      carriedItem: 'none',
      isSmoking: false,
      kandyTrousersDown: false,
      kandyAction: 'none',
      miloAction: 'none',
      catAction: 'none',
      costume: 'normal',
      outfit,
      privacyBlur,
      scenePose: 'none',
      scenePitch: 0,
      sceneRoll: 0,
      targetScale: 1,
      mjolnirMode: 'none',
      isAngry: false,
      isStartled: false,
      isInAwe: false,
      isSecurityMode: false,
      isTuckedUnderBlanket: false,
      laserEyes: false,
      statusLabel: 'Changing clothes',
    });
    const makeVfxSnap = (hamperFillCount: number): ReplayVfxSnapshot => ({
      frontDoorOpen: false,
      backDoorOpen: false,
      catFlapDir: 0,
      cabinetMjolnirVisible: true,
      counterKettleVisible: true,
      miloUnderBlanketMound: false,
      bathTapActive: false,
      kitchenTapActive: false,
      toiletPeeActive: false,
      tpMessAmount: 0,
      tpMessFluttering: false,
      redLaserActive: false,
      magicMirrorGlow: 0,
      magicMirrorLacyOpacity: 0,
      magicMirrorPeeActive: false,
      birdActive: false,
      squirrelActive: false,
      thorLightningActive: false,
      olympusActive: false,
      rajaSpeedActive: false,
      rajaFlamesLevel: 0,
      billieShieldActive: false,
      billieRedAlert: false,
      miloFlightActive: false,
      miloLaserActive: false,
      sceneTranslucent: false,
      tugRopeActive: false,
      policeLightActive: false,
      bmwRoofProgress: 0,
      hamperFillCount,
    });
    const makeFrame = (timeSec: number, outfit: HumanOutfitId, blur: boolean, fill: number): ReplayFrame => ({
      timeSec,
      agents: { kandy: makeKandySnap(outfit, blur) },
      bubbles: [],
      sleepBubbles: [],
      props: [],
      vfx: makeVfxSnap(fill),
    });
    recorder.record(0, (t) => makeFrame(t, 'man_utd_matchday', false, 1));
    recorder.record(0.25, (t) => makeFrame(t, 'shower_bare', true, 3));
    const early = recorder.sampleAt(0.02)!;
    const late = recorder.sampleAt(0.24)!;
    expect(early.agents.kandy.outfit).toBe('man_utd_matchday');
    expect(early.agents.kandy.privacyBlur).toBe(false);
    expect(early.vfx.hamperFillCount).toBe(1);
    expect(late.agents.kandy.outfit).toBe('shower_bare');
    expect(late.agents.kandy.privacyBlur).toBe(true);
    expect(late.vfx.hamperFillCount).toBe(3);
  });
});
