import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CHARACTER_ASSET_MANIFEST } from '../config/assetManifest';
import {
  CAST_REGISTRY,
  getCastDescriptor,
  type CastMemberId,
} from '../config/castRegistry';
import {
  ALL_HUMAN_OUTFIT_IDS,
  HUMAN_OUTFITS,
  getHumanOutfitSpec,
  type HumanOutfitId,
} from '../config/outfits';
import {
  ALL_ACTIVITY_STATES,
  ALL_CARRIED_PROPS,
  ALL_CAT_ACTIONS,
  ALL_COSTUMES,
  ALL_KANDY_ACTIONS,
  ALL_MILO_ACTIONS,
  ALL_SCENE_POSES,
  CharacterRig,
  type CarriedPropKind,
  type CatRoutineAction,
  type CostumeKind,
  type KandyRoutineAction,
  type MiloRoutineAction,
  type ScenePose,
} from '../render/CharacterRig';
import { disposeObject3D } from '../render/resourceManager';
import type { AgentActivityState } from '../sim/CharacterAgent';

export type RigInspectorCameraPreset = 'three_quarter' | 'front' | 'side' | 'back' | 'head' | 'feet';

export interface RigInspectorOptions {
  onOpenChanged?: (open: boolean) => void;
  onToast?: (message: string) => void;
}

export interface InspectorCharacterOption {
  id: CastMemberId;
  label: string;
  species: 'human' | 'cat' | 'dog';
  group: 'Household' | 'Visitors (Phase 3)';
}

const CAST_ICONS: Record<CastMemberId, string> = {
  kandy: '👓',
  rani: '👑',
  raja: '👼',
  billie: '👼',
  milo: '🎀',
  ginger: '🦊',
  max: '🧑',
  suky: '👩',
  lacy: '👩',
  gavin: '🕶️',
  maggie: '👩',
  hope: '👧',
};

/** Returns all 12 cast members available for individual rig & movement inspection. */
export function getInspectorCastList(): InspectorCharacterOption[] {
  return Object.values(CAST_REGISTRY).map((desc) => ({
    id: desc.id,
    label: `${CAST_ICONS[desc.id] ?? '🎭'} ${desc.displayName}`,
    species: desc.species,
    group: desc.role === 'visitor' ? 'Visitors (Phase 3)' : 'Household',
  }));
}

/** Returns the species-appropriate routine actions for a given cast member. */
export function getActionsForInspectorCharacter(id: CastMemberId): readonly string[] {
  const desc = getCastDescriptor(id);
  if (desc.species === 'human') return ALL_KANDY_ACTIONS;
  if (desc.species === 'dog') return ALL_MILO_ACTIONS;
  return ALL_CAT_ACTIONS;
}

const SEATED_INSPECTOR_ACTIONS = new Set<string>([
  'pc_typing',
  'watch_tv',
  'sofa_game_racing',
  'sofa_game_fps',
  'sofa_game_poker',
  'read_book',
  'eat_meal',
  'eat_lunch',
  'toilet_sit',
  'toilet_wipe',
]);

const ACTION_DEFAULT_PROP: Partial<Record<string, CarriedPropKind>> = {
  watch_tv: 'tv_remote',
  sofa_game_racing: 'gamepad_p1',
  sofa_game_fps: 'gamepad_p1',
  sofa_game_poker: 'gamepad_p1',
  brush_teeth: 'toothbrush',
  kettlebell_swings: 'kettlebell',
  dumbbell_curls: 'dumbbells',
  drink_coffee: 'coffee_mug',
  fill_kettle: 'kettle',
  spray_bottle: 'spray_bottle',
  laser_pointer: 'laser_pointer',
  read_book: 'comic_book',
  eat_meal: 'breakfast_plate',
  eat_lunch: 'lunch_plate_ham',
  wash_dishes: 'clean_dish',
  phone_pull_out: 'smartphone',
  phone_doom_scroll: 'smartphone',
  phone_put_away: 'smartphone',
  vr_put_on: 'vr_gear',
  vr_take_off: 'vr_gear',
  vr_play: 'vr_controllers',
  feather_tease: 'feather_wand',
  feather_tease_milo: 'feather_wand',
  strip_bed_sheets: 'old_bed_sheets',
  toss_hamper: 'old_bed_sheets',
  make_bed_sheets: 'fresh_linens',
  load_unload_washer: 'laundry_bundle',
  put_away_dresser: 'folded_clean_laundry',
  carry_parcel: 'lacy_parcel',
  place_parcel: 'lacy_parcel',
};

/**
 * Resolves the clean default carried prop & posture when switching Routine Actions in the Rig Inspector,
 * ensuring any prop equipped by a previous action (e.g. gamepad controller) is always cleared when the
 * next selected action does not use it.
 */
export function resolveInspectorActionDefaults(
  action: string,
  currentState: AgentActivityState
): { carriedProp: CarriedPropKind; baseState: AgentActivityState } {
  const carriedProp: CarriedPropKind = ACTION_DEFAULT_PROP[action] ?? 'none';
  let baseState = currentState;
  if (SEATED_INSPECTOR_ACTIONS.has(action)) {
    baseState = 'sitting';
  } else if (currentState === 'sitting') {
    baseState = 'idle';
  }
  return { carriedProp, baseState };
}

function humanizeToken(raw: string): string {
  return raw
    .split('_')
    .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

/**
 * In-Admin 3D Character Rig & Action Inspector (`V2.59`, Admin Menu Card #6).
 *
 * Lazily loaded on demand; pauses the live Dollhouse loop while open and fully disposes
 * its isolated WebGLRenderer, scene, controls, and preview rig on close.
 */
export class RigInspectorController {
  private readonly opts: RigInspectorOptions;
  private overlay: HTMLDivElement | null = null;
  private stageHost: HTMLDivElement | null = null;
  private telemetryEl: HTMLDivElement | null = null;

  private openState = false;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private controls: OrbitControls | null = null;
  private floorGrid: THREE.GridHelper | null = null;
  private seatBlock: THREE.Mesh | null = null;
  private skeletonHelper: THREE.SkeletonHelper | null = null;
  private skeletonTargetRef: THREE.Object3D | null = null;
  private rig: CharacterRig | null = null;
  private rafId = 0;
  private lastFrameMs = 0;
  private resizeObserver: ResizeObserver | null = null;
  private onWindowResizeBound: (() => void) | null = null;

  // Live inspection state
  private charId: CastMemberId = 'kandy';
  private baseState: AgentActivityState = 'idle';
  private walkSpeed = 1.25;
  private zoomies = false;
  private routineAction = 'none';
  private carriedProp: CarriedPropKind = 'none';
  private scenePose: ScenePose = 'none';
  private costume: CostumeKind = 'normal';
  private outfit: HumanOutfitId = 'default_hoodie_jeans';
  private privacyBlur = false;
  private useGlb = true;
  private showSkeleton = false;
  private showGrid = true;
  private isSmoking = false;
  private trousersDown = false;
  private isAngry = false;
  private isStartled = false;
  private isInAwe = false;
  private isSecurityMode = false;
  private lookAtYaw = 0;
  private playing = true;
  private playbackSpeed = 1.0;
  private scrubSec = 0;
  private pendingInstantSnap = true;
  private pendingStepFrames = 0;
  private telemetryAccum = 0;
  private readonly tmpBox = new THREE.Box3();
  private readonly tmpSize = new THREE.Vector3();
  private glbBtnEl: HTMLButtonElement | null = null;
  private classicBtnEl: HTMLButtonElement | null = null;
  private scrubSliderEl: HTMLInputElement | null = null;
  private scrubValEl: HTMLSpanElement | null = null;
  private actionSelectEl: HTMLSelectElement | null = null;
  private playBtnEl: HTMLButtonElement | null = null;
  private speedValEl: HTMLSpanElement | null = null;

  constructor(opts: RigInspectorOptions = {}) {
    this.opts = opts;
  }

  get isOpen(): boolean {
    return this.openState;
  }

  open(initialChar: CastMemberId = 'kandy'): void {
    if (this.openState) return;
    this.charId = initialChar;
    this.playing = true;
    this.playbackSpeed = 1.0;
    this.pendingStepFrames = 0;
    this.scrubSec = 0;
    this.openState = true;
    this.opts.onOpenChanged?.(true);

    this.buildDom();
    this.initStage();
    this.loadCharacter(this.charId);
    this.lastFrameMs = performance.now();
    this.tick(this.lastFrameMs);
  }

  close(): void {
    if (!this.openState) return;
    this.openState = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.disposeStage();
    this.overlay?.remove();
    this.overlay = null;
    this.stageHost = null;
    this.telemetryEl = null;
    this.glbBtnEl = null;
    this.classicBtnEl = null;
    this.scrubSliderEl = null;
    this.scrubValEl = null;
    this.actionSelectEl = null;
    this.playBtnEl = null;
    this.speedValEl = null;
    this.opts.onOpenChanged?.(false);
  }

  private buildDom(): void {
    this.overlay?.remove();
    const overlay = document.createElement('div');
    overlay.id = 'rig-inspector-overlay';
    overlay.className = 'rig-inspector-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Character Rig & Action Inspector');

    const castList = getInspectorCastList();
    const householdOpts = castList
      .filter((c) => c.group === 'Household')
      .map((c) => `<option value="${c.id}"${c.id === this.charId ? ' selected' : ''}>${c.label}</option>`)
      .join('');
    const visitorOpts = castList
      .filter((c) => c.group !== 'Household')
      .map((c) => `<option value="${c.id}"${c.id === this.charId ? ' selected' : ''}>${c.label}</option>`)
      .join('');

    const stateOpts = ALL_ACTIVITY_STATES.map(
      (s) => `<option value="${s}"${s === this.baseState ? ' selected' : ''}>${humanizeToken(s)}</option>`
    ).join('');
    const propOpts = ALL_CARRIED_PROPS.map(
      (p) => `<option value="${p}">${humanizeToken(p)}</option>`
    ).join('');
    const poseOpts = ALL_SCENE_POSES.map(
      (p) => `<option value="${p}">${humanizeToken(p)}</option>`
    ).join('');
    const costumeOpts = ALL_COSTUMES.map(
      (c) => `<option value="${c}">${humanizeToken(c)}</option>`
    ).join('');
    const outfitOpts = ALL_HUMAN_OUTFIT_IDS.map((o) => {
      const spec = HUMAN_OUTFITS[o];
      return `<option value="${o}"${o === this.outfit ? ' selected' : ''}>${spec.emoji} ${spec.shortLabel}</option>`;
    }).join('');

    overlay.innerHTML = `
      <div class="rig-inspector-shell">
        <header class="rig-inspector-header">
          <div class="rig-inspector-title-group">
            <span class="rig-inspector-badge">🎬 Rig &amp; Action Inspector</span>
            <span class="rig-inspector-sub">Individual Character Pose, Locomotion, Prop &amp; Skeleton Workbench</span>
          </div>
          <div class="rig-inspector-head-actions">
            <a class="rig-head-link" href="./anim-preview.html" target="_blank" rel="noopener">🎭 Multi-Actor Studio ↗</a>
            <button id="btn-rig-close" type="button" class="rig-close-btn" title="Return to Live Dollhouse (Esc)">✕ Back to House</button>
          </div>
        </header>

        <div class="rig-inspector-body">
          <aside class="rig-inspector-sidebar">
            <label class="rig-field">
              <span>Character (12 Cast)</span>
              <select id="rig-sel-char">
                <optgroup label="Core Household">${householdOpts}</optgroup>
                <optgroup label="Phase 3 Visitors">${visitorOpts}</optgroup>
              </select>
            </label>

            <div class="rig-toggle-row">
              <button id="btn-rig-glb" type="button" class="rig-chip active">✨ 3D GLB</button>
              <button id="btn-rig-classic" type="button" class="rig-chip">🧱 Classic</button>
              <button id="btn-rig-skel" type="button" class="rig-chip">🦴 Bones</button>
              <button id="btn-rig-grid" type="button" class="rig-chip active">▦ Grid</button>
            </div>

            <label class="rig-field">
              <span>Base State / Locomotion</span>
              <select id="rig-sel-state">${stateOpts}</select>
            </label>

            <label class="rig-field">
              <span>Treadmill Walk Speed <strong id="rig-walk-val">1.25 m/s</strong></span>
              <input id="rig-walk-speed" type="range" min="0.2" max="2.5" step="0.05" value="1.25" />
            </label>

            <label class="rig-field">
              <span>Routine Action</span>
              <select id="rig-sel-action"></select>
            </label>

            <label class="rig-field">
              <span>Carried Prop</span>
              <select id="rig-sel-prop">${propOpts}</select>
            </label>

            <label class="rig-field">
              <span>Set Scene Pose</span>
              <select id="rig-sel-pose">${poseOpts}</select>
            </label>

            <label class="rig-field">
              <span>Wardrobe Outfit (Humans)</span>
              <select id="rig-sel-outfit">${outfitOpts}</select>
            </label>

            <label class="rig-field">
              <span>Costume</span>
              <select id="rig-sel-costume">${costumeOpts}</select>
            </label>

            <label class="rig-field">
              <span>Look-At Head Yaw <strong id="rig-look-val">0.00 rad</strong></span>
              <input id="rig-look-yaw" type="range" min="-0.45" max="0.45" step="0.03" value="0" />
            </label>

            <div class="rig-check-grid">
              <label><input id="rig-chk-zoomies" type="checkbox" /> Zoomies</label>
              <label><input id="rig-chk-smoke" type="checkbox" /> Smoking</label>
              <label><input id="rig-chk-trousers" type="checkbox" /> Trousers ↓</label>
              <label><input id="rig-chk-blur" type="checkbox" /> Privacy Blur</label>
              <label><input id="rig-chk-angry" type="checkbox" /> Angry 💢</label>
              <label><input id="rig-chk-startled" type="checkbox" /> Startled</label>
              <label><input id="rig-chk-awe" type="checkbox" /> In Awe ✨</label>
              <label><input id="rig-chk-security" type="checkbox" /> Police Halo</label>
            </div>

            <button id="btn-rig-reset" type="button" class="rig-reset-btn">↺ Reset Pose &amp; Props</button>
          </aside>

          <main class="rig-inspector-viewport">
            <div id="rig-stage-host" class="rig-stage-host"></div>

            <div class="rig-cam-bar">
              <button type="button" class="rig-cam-btn" data-rig-cam="three_quarter">3/4 Hero</button>
              <button type="button" class="rig-cam-btn" data-rig-cam="front">Front</button>
              <button type="button" class="rig-cam-btn" data-rig-cam="side">Side</button>
              <button type="button" class="rig-cam-btn" data-rig-cam="back">Back</button>
              <button type="button" class="rig-cam-btn" data-rig-cam="head">Head</button>
              <button type="button" class="rig-cam-btn" data-rig-cam="feet">Feet</button>
            </div>

            <div class="rig-transport-bar">
              <button id="btn-rig-play" type="button" class="rig-trans-btn primary">⏸ Pause</button>
              <button id="btn-rig-step" type="button" class="rig-trans-btn" title="Step +16ms frame">+1f</button>
              <div class="rig-speed-group">
                <button type="button" class="rig-speed-btn" data-rig-speed="0.1">0.1×</button>
                <button type="button" class="rig-speed-btn" data-rig-speed="0.25">0.25×</button>
                <button type="button" class="rig-speed-btn" data-rig-speed="0.5">0.5×</button>
                <button type="button" class="rig-speed-btn active" data-rig-speed="1">1×</button>
                <button type="button" class="rig-speed-btn" data-rig-speed="1.5">1.5×</button>
                <button type="button" class="rig-speed-btn" data-rig-speed="2">2×</button>
              </div>
              <div class="rig-scrub-wrap">
                <span>Action t:</span>
                <input id="rig-scrub" type="range" min="0" max="12" step="0.02" value="0" />
                <span id="rig-scrub-val">0.00s</span>
              </div>
            </div>

            <div id="rig-telemetry" class="rig-telemetry">Initializing 3D Rig Stage…</div>
          </main>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);
    this.overlay = overlay;
    this.stageHost = overlay.querySelector('#rig-stage-host');
    this.telemetryEl = overlay.querySelector('#rig-telemetry');
    this.glbBtnEl = overlay.querySelector('#btn-rig-glb');
    this.classicBtnEl = overlay.querySelector('#btn-rig-classic');
    this.scrubSliderEl = overlay.querySelector('#rig-scrub');
    this.scrubValEl = overlay.querySelector('#rig-scrub-val');
    this.actionSelectEl = overlay.querySelector('#rig-sel-action');
    this.playBtnEl = overlay.querySelector('#btn-rig-play');
    this.speedValEl = overlay.querySelector('#rig-walk-val');

    this.bindUiEvents(overlay);
    this.populateActionOptions();
    this.syncRigModeButtons();
  }

  private populateActionOptions(): void {
    if (!this.actionSelectEl) return;
    const list = getActionsForInspectorCharacter(this.charId);
    if (!list.includes(this.routineAction)) {
      this.routineAction = 'none';
    }
    this.actionSelectEl.innerHTML = list
      .map(
        (a) =>
          `<option value="${a}"${a === this.routineAction ? ' selected' : ''}>${humanizeToken(a)}</option>`
      )
      .join('');
  }

  private bindUiEvents(overlay: HTMLDivElement): void {
    overlay.querySelector('#btn-rig-close')?.addEventListener('click', () => this.close());

    overlay.querySelector('#rig-sel-char')?.addEventListener('change', (e) => {
      const next = (e.target as HTMLSelectElement).value as CastMemberId;
      this.charId = next;
      this.routineAction = 'none';
      this.carriedProp = 'none';
      this.scenePose = 'none';
      this.costume = 'normal';
      this.outfit = 'default_hoodie_jeans';
      this.privacyBlur = false;
      this.isSmoking = false;
      this.trousersDown = false;
      this.scrubSec = 0;
      this.syncScrubUi(0);
      this.syncFormInputs(overlay);
      this.populateActionOptions();
      this.loadCharacter(next);
    });

    const glbBtn = this.glbBtnEl;
    const classicBtn = this.classicBtnEl;
    const skelBtn = overlay.querySelector('#btn-rig-skel') as HTMLButtonElement | null;
    const gridBtn = overlay.querySelector('#btn-rig-grid') as HTMLButtonElement | null;

    glbBtn?.addEventListener('click', () => {
      if (glbBtn.disabled) return;
      this.useGlb = true;
      this.syncRigModeButtons();
      this.rig?.setGlbPilotEnabled(true);
      this.pendingInstantSnap = true;
      this.refreshSkeletonHelper(true);
    });
    classicBtn?.addEventListener('click', () => {
      this.useGlb = false;
      this.syncRigModeButtons();
      if (this.rig) {
        this.rig.setGlbPilotEnabled(false);
        void this.rig.ensureClassicRigLoaded().then(() => {
          this.pendingInstantSnap = true;
          this.refreshSkeletonHelper(true);
        });
      }
      this.pendingInstantSnap = true;
      this.refreshSkeletonHelper(true);
    });
    skelBtn?.addEventListener('click', () => {
      this.showSkeleton = !this.showSkeleton;
      skelBtn.classList.toggle('active', this.showSkeleton);
      this.refreshSkeletonHelper(true);
    });
    gridBtn?.addEventListener('click', () => {
      this.showGrid = !this.showGrid;
      gridBtn.classList.toggle('active', this.showGrid);
      if (this.floorGrid) this.floorGrid.visible = this.showGrid;
    });

    overlay.querySelector('#rig-sel-state')?.addEventListener('change', (e) => {
      this.baseState = (e.target as HTMLSelectElement).value as AgentActivityState;
      this.pendingInstantSnap = true;
    });
    overlay.querySelector('#rig-walk-speed')?.addEventListener('input', (e) => {
      this.walkSpeed = parseFloat((e.target as HTMLInputElement).value) || 1.25;
      if (this.speedValEl) this.speedValEl.textContent = `${this.walkSpeed.toFixed(2)} m/s`;
    });
    this.actionSelectEl?.addEventListener('change', (e) => {
      this.routineAction = (e.target as HTMLSelectElement).value;
      this.scrubSec = 0;
      this.syncScrubUi(0);
      // Always sync default prop (clearing stale props like gamepad_p1 from previous actions!)
      // and auto-toggle sitting <-> idle cleanly when switching between seated & standing actions.
      const resolved = resolveInspectorActionDefaults(this.routineAction, this.baseState);
      this.baseState = resolved.baseState;
      this.carriedProp = resolved.carriedProp;
      const stateSel = overlay.querySelector('#rig-sel-state') as HTMLSelectElement | null;
      if (stateSel) stateSel.value = this.baseState;
      const propSel = overlay.querySelector('#rig-sel-prop') as HTMLSelectElement | null;
      if (propSel) propSel.value = this.carriedProp;
      this.applyRigProps(true);
    });
    overlay.querySelector('#rig-sel-prop')?.addEventListener('change', (e) => {
      this.carriedProp = (e.target as HTMLSelectElement).value as CarriedPropKind;
      this.applyRigProps(false);
    });
    overlay.querySelector('#rig-sel-pose')?.addEventListener('change', (e) => {
      this.scenePose = (e.target as HTMLSelectElement).value as ScenePose;
      this.applyRigProps(false);
    });
    overlay.querySelector('#rig-sel-outfit')?.addEventListener('change', (e) => {
      this.outfit = (e.target as HTMLSelectElement).value as HumanOutfitId;
      const spec = getHumanOutfitSpec(this.outfit);
      this.privacyBlur = Boolean(spec.requiresPrivacyBlur);
      const blurChk = overlay.querySelector('#rig-chk-blur') as HTMLInputElement | null;
      if (blurChk) blurChk.checked = this.privacyBlur;
      this.applyRigProps(false);
    });
    overlay.querySelector('#rig-sel-costume')?.addEventListener('change', (e) => {
      this.costume = (e.target as HTMLSelectElement).value as CostumeKind;
      this.applyRigProps(false);
    });

    const lookValEl = overlay.querySelector('#rig-look-val');
    overlay.querySelector('#rig-look-yaw')?.addEventListener('input', (e) => {
      this.lookAtYaw = parseFloat((e.target as HTMLInputElement).value) || 0;
      if (lookValEl) lookValEl.textContent = `${this.lookAtYaw.toFixed(2)} rad`;
      this.rig?.setLookAtYaw(this.lookAtYaw);
      this.pendingInstantSnap = true;
    });

    const bindChk = (sel: string, setter: (v: boolean) => void) => {
      overlay.querySelector(sel)?.addEventListener('change', (e) => {
        setter((e.target as HTMLInputElement).checked);
        this.applyRigProps(false);
      });
    };
    bindChk('#rig-chk-zoomies', (v) => (this.zoomies = v));
    bindChk('#rig-chk-smoke', (v) => (this.isSmoking = v));
    bindChk('#rig-chk-trousers', (v) => (this.trousersDown = v));
    bindChk('#rig-chk-blur', (v) => (this.privacyBlur = v));
    bindChk('#rig-chk-angry', (v) => (this.isAngry = v));
    bindChk('#rig-chk-startled', (v) => (this.isStartled = v));
    bindChk('#rig-chk-awe', (v) => (this.isInAwe = v));
    bindChk('#rig-chk-security', (v) => (this.isSecurityMode = v));

    overlay.querySelector('#btn-rig-reset')?.addEventListener('click', () => {
      this.baseState = 'idle';
      this.routineAction = 'none';
      this.carriedProp = 'none';
      this.scenePose = 'none';
      this.costume = 'normal';
      this.outfit = 'default_hoodie_jeans';
      this.privacyBlur = false;
      this.isSmoking = false;
      this.trousersDown = false;
      this.isAngry = false;
      this.isStartled = false;
      this.isInAwe = false;
      this.isSecurityMode = false;
      this.zoomies = false;
      this.lookAtYaw = 0;
      this.scrubSec = 0;
      this.syncScrubUi(0);
      this.syncFormInputs(overlay);
      this.applyRigProps(true);
      this.applyCameraPreset('three_quarter');
    });

    this.playBtnEl?.addEventListener('click', () => {
      this.playing = !this.playing;
      if (this.playBtnEl) {
        this.playBtnEl.textContent = this.playing ? '⏸ Pause' : '▶ Play';
      }
    });

    overlay.querySelector('#btn-rig-step')?.addEventListener('click', () => {
      this.playing = false;
      if (this.playBtnEl) this.playBtnEl.textContent = '▶ Play';
      this.pendingStepFrames++;
    });

    overlay.querySelectorAll<HTMLButtonElement>('[data-rig-speed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.playbackSpeed = parseFloat(btn.dataset.rigSpeed ?? '1') || 1;
        overlay.querySelectorAll('[data-rig-speed]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    overlay.querySelectorAll<HTMLButtonElement>('[data-rig-cam]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.applyCameraPreset((btn.dataset.rigCam as RigInspectorCameraPreset) ?? 'three_quarter');
      });
    });

    this.scrubSliderEl?.addEventListener('input', (e) => {
      this.playing = false;
      if (this.playBtnEl) this.playBtnEl.textContent = '▶ Play';
      this.scrubSec = parseFloat((e.target as HTMLInputElement).value) || 0;
      this.setActionElapsedDirect(this.scrubSec);
      this.stepRig(0.0001, true);
    });
  }

  private syncFormInputs(overlay: HTMLDivElement): void {
    const setVal = (sel: string, val: string) => {
      const el = overlay.querySelector(sel) as HTMLSelectElement | HTMLInputElement | null;
      if (el) el.value = val;
    };
    const setChk = (sel: string, checked: boolean) => {
      const el = overlay.querySelector(sel) as HTMLInputElement | null;
      if (el) el.checked = checked;
    };
    setVal('#rig-sel-state', this.baseState);
    setVal('#rig-sel-action', this.routineAction);
    setVal('#rig-sel-prop', this.carriedProp);
    setVal('#rig-sel-pose', this.scenePose);
    setVal('#rig-sel-outfit', this.outfit);
    setVal('#rig-sel-costume', this.costume);
    setVal('#rig-look-yaw', String(this.lookAtYaw));
    const lookValEl = overlay.querySelector('#rig-look-val');
    if (lookValEl) lookValEl.textContent = `${this.lookAtYaw.toFixed(2)} rad`;
    setChk('#rig-chk-zoomies', this.zoomies);
    setChk('#rig-chk-smoke', this.isSmoking);
    setChk('#rig-chk-trousers', this.trousersDown);
    setChk('#rig-chk-blur', this.privacyBlur);
    setChk('#rig-chk-angry', this.isAngry);
    setChk('#rig-chk-startled', this.isStartled);
    setChk('#rig-chk-awe', this.isInAwe);
    setChk('#rig-chk-security', this.isSecurityMode);
  }

  private syncScrubUi(sec: number): void {
    if (this.scrubSliderEl) {
      this.scrubSliderEl.value = (sec % 12).toFixed(2);
    }
    if (this.scrubValEl) {
      this.scrubValEl.textContent = `${sec.toFixed(2)}s`;
    }
  }

  private hasGlbAssetForCharacter(id: CastMemberId): boolean {
    return Boolean(CHARACTER_ASSET_MANIFEST[id]?.glbUrl);
  }

  private syncRigModeButtons(): void {
    const hasGlb = this.hasGlbAssetForCharacter(this.charId);
    const effectiveGlb = hasGlb && this.useGlb;
    if (this.glbBtnEl) {
      this.glbBtnEl.disabled = !hasGlb;
      this.glbBtnEl.title = hasGlb
        ? 'Switch to skinned 3D GLB model'
        : 'Classic rig only (no 3D GLB configured yet)';
      this.glbBtnEl.classList.toggle('active', effectiveGlb);
    }
    if (this.classicBtnEl) {
      this.classicBtnEl.classList.toggle('active', !effectiveGlb);
    }
  }

  private initStage(): void {
    if (!this.stageHost) return;
    const w = Math.max(240, this.stageHost.clientWidth || 840);
    const h = Math.max(240, this.stageHost.clientHeight || 560);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      if (this.telemetryEl) {
        this.telemetryEl.textContent = 'WebGL unavailable in this environment.';
      }
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    this.stageHost.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x161b26);
    this.scene = scene;

    // 3-point neutral studio lighting (0 PointLights — clean Hemisphere + Key + Rim Directionals!)
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x334155, 1.25);
    const key = new THREE.DirectionalLight(0xfff7ed, 1.85);
    key.position.set(2.8, 4.6, 3.2);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 14;
    key.shadow.camera.left = -2.2;
    key.shadow.camera.right = 2.2;
    key.shadow.camera.top = 2.6;
    key.shadow.camera.bottom = -1.0;
    const rim = new THREE.DirectionalLight(0x93c5fd, 0.72);
    rim.position.set(-2.8, 2.4, -2.6);
    scene.add(hemi, key, rim);

    // Warm studio pedestal floor + metric reference grid
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(2.3, 2.35, 0.04, 48),
      new THREE.MeshStandardMaterial({ color: 0x242c3c, roughness: 0.84, metalness: 0.08 })
    );
    floor.position.y = -0.02;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(4.0, 16, 0x475569, 0x2d3748);
    grid.position.y = 0.002;
    grid.visible = this.showGrid;
    scene.add(grid);
    this.floorGrid = grid;

    // Reference studio stool shown cleanly when inspecting seated human poses (matches Dollhouse 0.44m seat height!)
    const seatBlock = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.26, 0.43, 28),
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.72,
        metalness: 0.14,
        transparent: true,
        opacity: 0.85,
      })
    );
    seatBlock.position.set(0, 0.215, -0.04);
    seatBlock.castShadow = true;
    seatBlock.receiveShadow = true;
    seatBlock.visible = false;
    scene.add(seatBlock);
    this.seatBlock = seatBlock;

    const camera = new THREE.PerspectiveCamera(40, w / h, 0.05, 40);
    this.camera = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.75;
    controls.maxDistance = 6.5;
    controls.maxPolarAngle = Math.PI * 0.495;
    this.controls = controls;

    const handleResize = () => {
      if (!this.stageHost || !this.renderer || !this.camera) return;
      const rw = Math.max(240, this.stageHost.clientWidth);
      const rh = Math.max(240, this.stageHost.clientHeight);
      this.camera.aspect = rw / rh;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(rw, rh);
    };
    this.onWindowResizeBound = handleResize;
    window.addEventListener('resize', handleResize);
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(handleResize);
      this.resizeObserver.observe(this.stageHost);
    }
  }

  private loadCharacter(id: CastMemberId): void {
    if (!this.scene) return;
    if (this.rig) {
      this.scene.remove(this.rig.root);
      this.rig.dispose();
      this.rig = null;
    }
    this.clearSkeletonHelper();

    const hasGlb = this.hasGlbAssetForCharacter(id);
    const rig = new CharacterRig(id);
    const effectiveGlb = hasGlb && this.useGlb;
    rig.setGlbPilotEnabled(effectiveGlb);
    rig.onGlbPilotReady = () => {
      this.pendingInstantSnap = true;
      this.refreshSkeletonHelper(true);
    };
    if (!effectiveGlb) {
      void rig.ensureClassicRigLoaded().then(() => {
        this.pendingInstantSnap = true;
        this.refreshSkeletonHelper(true);
      });
    }
    this.syncRigModeButtons();
    this.scene.add(rig.root);
    this.rig = rig;
    this.applyRigProps(true);
    this.applyCameraPreset('three_quarter');
  }

  private applyRigProps(resetElapsed: boolean): void {
    if (!this.rig) return;
    const desc = getCastDescriptor(this.charId);
    this.rig.setCarriedItem(this.carriedProp);
    this.rig.setSmoking(this.isSmoking);
    this.rig.setKandyTrousersDown(this.trousersDown);
    if (desc.species === 'human') {
      this.rig.setKandyAction(this.routineAction as KandyRoutineAction);
    } else if (desc.species === 'dog') {
      this.rig.setMiloAction(this.routineAction as MiloRoutineAction);
    } else {
      this.rig.setCatAction(this.routineAction as CatRoutineAction);
    }
    this.rig.setCostume(this.costume);
    this.rig.setOutfit(this.outfit);
    this.rig.setPrivacyBlur(this.privacyBlur);
    this.rig.setScenePose(this.scenePose);
    this.rig.setAngry(this.isAngry);
    this.rig.setStartled(this.isStartled);
    this.rig.setInAwe(this.isInAwe);
    this.rig.setSecurityMode(this.isSecurityMode);
    this.rig.setLookAtYaw(this.lookAtYaw);
    if (resetElapsed) {
      this.setActionElapsedDirect(0);
    }
    this.pendingInstantSnap = true;
  }

  private setActionElapsedDirect(sec: number): void {
    if (!this.rig) return;
    const desc = getCastDescriptor(this.charId);
    if (desc.species === 'human') this.rig.setKandyActionElapsed(sec);
    else if (desc.species === 'dog') this.rig.setMiloActionElapsed(sec);
    else this.rig.setCatActionElapsed(sec);
  }

  private applyCameraPreset(preset: RigInspectorCameraPreset): void {
    if (!this.camera || !this.controls) return;
    const desc = getCastDescriptor(this.charId);
    const isHuman = desc.species === 'human';
    const h = isHuman ? Math.max(desc.targetHeight, 1.98) : desc.species === 'dog' ? 0.56 : 0.62;
    const midY = h * 0.51;
    const dist = isHuman ? 2.75 : 1.42;

    switch (preset) {
      case 'front':
        this.camera.position.set(0, midY + 0.14, dist);
        this.controls.target.set(0, midY, 0);
        break;
      case 'side':
        this.camera.position.set(dist, midY + 0.12, 0.05);
        this.controls.target.set(0, midY, 0);
        break;
      case 'back':
        this.camera.position.set(0, midY + 0.16, -dist);
        this.controls.target.set(0, midY, 0);
        break;
      case 'head':
        this.camera.position.set(0.32, h * 0.88, isHuman ? 0.95 : 0.72);
        this.controls.target.set(0, h * 0.82, 0);
        break;
      case 'feet':
        this.camera.position.set(0.55, 0.34, isHuman ? 1.25 : 0.95);
        this.controls.target.set(0, 0.14, 0);
        break;
      case 'three_quarter':
      default:
        this.camera.position.set(dist * 0.68, midY + (isHuman ? 0.36 : 0.28), dist * 0.82);
        this.controls.target.set(0, midY, 0);
        break;
    }
    this.controls.update();
  }

  private clearSkeletonHelper(): void {
    if (this.skeletonHelper && this.scene) {
      this.scene.remove(this.skeletonHelper);
      this.skeletonHelper.geometry.dispose();
      (this.skeletonHelper.material as THREE.Material).dispose();
    }
    this.skeletonHelper = null;
    this.skeletonTargetRef = null;
  }

  private refreshSkeletonHelper(force = false): void {
    if (!this.scene || !this.rig) return;
    if (!this.showSkeleton) {
      this.clearSkeletonHelper();
      return;
    }
    const target = this.rig.getSkeletonHelperTarget();
    if (!target) {
      this.clearSkeletonHelper();
      return;
    }
    if (!force && this.skeletonTargetRef === target && this.skeletonHelper) return;
    this.clearSkeletonHelper();
    this.skeletonHelper = new THREE.SkeletonHelper(target);
    this.skeletonTargetRef = target;
    this.scene.add(this.skeletonHelper);
  }

  private stepRig(dt: number, instantSnap: boolean): void {
    if (!this.rig) return;
    const desc = getCastDescriptor(this.charId);
    const moveSpeed =
      this.baseState === 'walking' ||
      this.baseState === 'climbing_up' ||
      this.baseState === 'climbing_down'
        ? this.walkSpeed
        : 0;
    const seatedHuman = desc.species === 'human' && this.baseState === 'sitting';
    const onToilet =
      this.trousersDown ||
      this.routineAction === 'toilet_sit' ||
      this.routineAction === 'toilet_wipe';
    const rigY = seatedHuman ? (onToilet ? 0.36 : 0.44) : 0;
    if (this.seatBlock) {
      this.seatBlock.visible = seatedHuman;
      this.seatBlock.scale.y = onToilet ? 0.84 : 1.0;
      this.seatBlock.position.y = onToilet ? 0.18 : 0.215;
    }
    this.rig.syncAndUpdate(
      dt,
      { x: 0, y: rigY, z: 0 },
      0,
      this.baseState,
      moveSpeed,
      this.zoomies,
      0,
      -1,
      -1,
      instantSnap
    );
    this.refreshSkeletonHelper(false);

    const info = this.rig.getInspectorDebugInfo();
    if (this.playing && this.scrubSliderEl) {
      this.scrubSec = info.actionElapsed % 12;
      this.scrubSliderEl.value = this.scrubSec.toFixed(2);
    }
    if (this.scrubValEl) {
      this.scrubValEl.textContent = `${info.actionElapsed.toFixed(2)}s`;
    }
    this.telemetryAccum += Math.max(dt, 0.016);
    if (this.telemetryEl && (instantSnap || this.telemetryAccum >= 0.12)) {
      this.telemetryAccum = 0;
      this.tmpBox.setFromObject(this.rig.root);
      if (this.tmpBox.isEmpty()) {
        this.tmpSize.set(0, 0, 0);
      } else {
        this.tmpBox.getSize(this.tmpSize);
      }
      this.telemetryEl.textContent =
        `Mode: ${info.mode === '3d_glb' ? '3D GLB' : 'Classic'} | ` +
        `Clip: ${info.activeClip} (${info.clipTime.toFixed(2)}s/${info.clipDuration.toFixed(2)}s) | ` +
        `Blend: ${Math.round(info.actionBlend * 100)}% | ` +
        `Action t: ${info.actionElapsed.toFixed(2)}s | ` +
        `Bounds: ${this.tmpSize.x.toFixed(2)}×${this.tmpSize.y.toFixed(2)}×${this.tmpSize.z.toFixed(2)}m | ` +
        `Meshes: ${info.meshCount} (${info.triangleCount.toLocaleString()} tris)`;
    }
  }

  private tick = (nowMs: number): void => {
    if (!this.openState) return;
    this.rafId = requestAnimationFrame(this.tick);
    const rawDt = Math.min(0.05, Math.max(0.0001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    if (this.playing) {
      const snap = this.pendingInstantSnap;
      this.pendingInstantSnap = false;
      this.stepRig(rawDt * this.playbackSpeed, snap);
    } else if (this.pendingStepFrames > 0) {
      this.pendingStepFrames--;
      this.stepRig(0.016, false);
    } else if (this.pendingInstantSnap) {
      this.pendingInstantSnap = false;
      this.stepRig(0.0001, true);
    }

    this.controls?.update();
    if (this.renderer && this.scene && this.camera) {
      this.renderer.render(this.scene, this.camera);
    }
  };

  private disposeStage(): void {
    this.clearSkeletonHelper();
    if (this.onWindowResizeBound) {
      window.removeEventListener('resize', this.onWindowResizeBound);
      this.onWindowResizeBound = null;
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.controls?.dispose();
    this.controls = null;
    if (this.rig && this.scene) {
      this.scene.remove(this.rig.root);
      this.rig.dispose();
      this.rig = null;
    }
    if (this.scene) {
      disposeObject3D(this.scene);
      this.scene = null;
    }
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
      this.renderer = null;
    }
    this.camera = null;
    this.floorGrid = null;
    this.seatBlock = null;
  }
}
