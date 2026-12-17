/**
 * Lightweight procedural Web Audio API sound effect engine for BiddyBooSims.
 * Generates zero-asset, instant-playback stylized Foley & pet vocalizations:
 * - Distinct cat meows (Queen Rani, Raja, Billie) & gentle cat purrs
 * - Milo's cheerful Chihuahua bark & EXTRA-LOUD angry guard bark
 * - Startled thief gasp/squeak, lighter flick & smoke exhale, kettle boil/pour
 * - Ceramic mug/prop knock-off clatter, wooden front door latch/swing, pickup/drop thumps
 * - Heavy Uru-metal Mjölnir pickup chime, epic Thor thunderclap & lightning crackle, and power-down shimmer!
 *
 * Completely safe in headless/Vitest environments (gracefully no-ops WebAudio when AudioContext is absent
 * while still recording sound events for deterministic testing).
 */

export type SoundEffectId =
  | 'meow_rani'
  | 'meow_raja'
  | 'meow_billie'
  | 'meow_ginger'
  | 'purr'
  | 'bark_milo'
  | 'bark_milo_angry'
  | 'startle_yelp'
  | 'bird_chirp'
  | 'squirrel_chatter'
  | 'grass_rustle'
  | 'flower_pop'
  | 'security_alert'
  | 'smoke_lighter'
  | 'smoke_exhale'
  | 'brew_kettle'
  | 'prop_knock'
  | 'door_open'
  | 'door_close'
  | 'cat_flap'
  | 'item_pickup'
  | 'item_drop'
  | 'mjolnir_pickup'
  | 'thor_thunder'
  | 'thor_revert'
  | 'olympus_chime'
  | 'olympus_fanfare'
  | 'petal_toss'
  | 'olympus_revert'
  | 'speedster_zap'
  | 'speed_whoosh'
  | 'speed_stop'
  | 'shield_activate'
  | 'radar_ping'
  | 'shield_deactivate'
  | 'super_takeoff'
  | 'super_land'
  | 'thor_slam'
  | 'kiss_pop'
  | 'red_alert'
  | 'tractor_beam'
  | 'tractor_yeet'
  | 'laser_fire'
  | 'crisp_poof'
  | 'fire_ignite'
  | 'fire_extinguish'
  | 'toilet_flush'
  | 'tap_running'
  | 'pee_stream'
  | 'police_siren'
  | 'water_spray'
  | 'tp_unravel'
  | 'cat_chatter'
  | 'laser_click'
  | 'mirror_magic'
  | 'car_roof_motor'
  | 'arcade_beep'
  | 'arcade_cheer'
  | 'arcade_moan'
  | 'book_page_flip'
  | 'cereal_pour'
  | 'liquid_pour'
  | 'pan_sizzle'
  | 'cutlery_clink'
  | 'dish_wash'
  | 'cough'
  | 'tv_click'
  | 'clothes_whoosh'
  | 'bed_sheet_billow'
  | 'washer_start'
  | 'washer_chime'
  | 'brush_teeth'
  | 'face_splash'
  | 'shower_spray'
  | 'gym_weights_clink'
  | 'gym_exhale'
  | 'phone_text_chime'
  | 'parcel_set_down';

const MIN_INTERVAL_MS: Partial<Record<SoundEffectId, number>> = {
  meow_rani: 650,
  meow_raja: 650,
  meow_billie: 650,
  meow_ginger: 650,
  purr: 2200,
  bark_milo: 450,
  bark_milo_angry: 420,
  startle_yelp: 600,
  smoke_exhale: 1500,
  prop_knock: 300,
};

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGainNode: GainNode | null = null;
  private compressorNode: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private masterGain = 0.72;
  private lastPlayedAt = new Map<SoundEffectId, number>();
  private listeners: Array<(id: SoundEffectId) => void> = [];
  private policeSirenWanted = false;
  private policeSirenNodes: {
    osc1: OscillatorNode;
    osc2: OscillatorNode;
    lfo: OscillatorNode;
    lfoGain: GainNode;
    lp: BiquadFilterNode;
    master: GainNode;
  } | null = null;

  get isMuted(): boolean {
    return this.muted;
  }

  get isUnlocked(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  get isPoliceSirenActive(): boolean {
    return this.policeSirenWanted;
  }

  private applyMasterMuteGain(muted: boolean): void {
    if (!this.ctx || !this.masterGainNode) return;
    const now = this.ctx.currentTime;
    const target = muted ? 0.0001 : 1.0;
    try {
      this.masterGainNode.gain.cancelScheduledValues(now);
      this.masterGainNode.gain.setValueAtTime(
        Math.max(0.0001, this.masterGainNode.gain.value),
        now
      );
      this.masterGainNode.gain.linearRampToValueAtTime(target, now + 0.025);
    } catch {
      this.masterGainNode.gain.value = target;
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyMasterMuteGain(muted);
    if (muted) {
      this.stopPoliceSirenAudio();
    } else if (this.policeSirenWanted) {
      this.startPoliceSirenAudio();
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    this.applyMasterMuteGain(this.muted);
    if (!this.muted) {
      this.unlock();
      if (this.policeSirenWanted) {
        this.startPoliceSirenAudio();
      }
    } else {
      this.stopPoliceSirenAudio();
    }
    return this.muted;
  }

  /**
   * Starts or stops Billie's continuous looping Police Siren (`wee-woo / nee-naw` two-tone wail)!
   * Stops cleanly the instant Ginger is ejected, muted, or cancelled.
   */
  setPoliceSirenActive(active: boolean): void {
    if (this.policeSirenWanted === active) return;
    this.policeSirenWanted = active;
    if (active) {
      for (const fn of this.listeners) {
        fn('police_siren');
      }
      if (!this.muted) {
        this.startPoliceSirenAudio();
      }
    } else {
      this.stopPoliceSirenAudio();
    }
  }

  private startPoliceSirenAudio(): void {
    if (this.policeSirenNodes || this.muted || !this.policeSirenWanted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Never schedule looping siren oscillators onto a suspended/interrupted AudioContext — defer until running!
    if (ctx.state !== 'running') {
      if (ctx.state !== 'closed') {
        ctx
          .resume()
          .then(() => {
            if (this.policeSirenWanted && !this.muted && !this.policeSirenNodes) {
              this.startPoliceSirenAudio();
            }
          })
          .catch(() => {});
      }
      return;
    }

    const t = ctx.currentTime + 0.01;
    // Main two-tone police siren oscillator + slightly detuned second horn for rich patrol-car character
    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(790, t);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(795, t);

    // Classic UK/patrol-car "nee-naw / wee-woo" frequency modulation (~2.0 Hz alternating 640Hz <-> 940Hz!)
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(2.05, t);
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(160, t);
    lfo.connect(lfoGain);
    lfoGain.connect(osc1.frequency);
    lfoGain.connect(osc2.frequency);

    // Warm low-pass filter so the siren is punchy & fun without harsh buzz
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1850, t);
    lp.Q.value = 1.6;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, t);
    master.gain.linearRampToValueAtTime(0.115 * this.masterGain, t + 0.08);

    osc1.connect(lp);
    osc2.connect(lp);
    lp.connect(master);
    master.connect(this.getOutputNode(ctx));

    osc1.start(t);
    osc2.start(t);
    lfo.start(t);

    this.policeSirenNodes = { osc1, osc2, lfo, lfoGain, lp, master };
  }

  private disconnectSirenNodes(nodes: NonNullable<SoundEngine['policeSirenNodes']>): void {
    try {
      nodes.osc1.disconnect();
      nodes.osc2.disconnect();
      nodes.lfo.disconnect();
      nodes.lfoGain.disconnect();
      nodes.lp.disconnect();
      nodes.master.disconnect();
    } catch {
      // Ignore already-disconnected AudioNode errors
    }
  }

  private stopPoliceSirenAudio(): void {
    const nodes = this.policeSirenNodes;
    if (!nodes) return;
    this.policeSirenNodes = null;
    try {
      const ctx = this.ctx;
      if (ctx) {
        const now = ctx.currentTime;
        nodes.master.gain.cancelScheduledValues(now);
        nodes.master.gain.setValueAtTime(Math.max(0.0001, nodes.master.gain.value), now);
        nodes.master.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
        nodes.osc1.onended = () => this.disconnectSirenNodes(nodes);
        nodes.osc1.stop(now + 0.075);
        nodes.osc2.stop(now + 0.075);
        nodes.lfo.stop(now + 0.075);
      } else {
        nodes.osc1.stop();
        nodes.osc2.stop();
        nodes.lfo.stop();
        this.disconnectSirenNodes(nodes);
      }
    } catch {
      this.disconnectSirenNodes(nodes);
    }
  }

  onPlay(listener: (id: SoundEffectId) => void): () => void {
    this.listeners.push(listener);
    return () => {
      const idx = this.listeners.indexOf(listener);
      if (idx >= 0) this.listeners.splice(idx, 1);
    };
  }

  /**
   * Unlocks / resumes the browser AudioContext on the first user gesture
   * so autonomous pet vocalizations and actions can play immediately afterwards.
   */
  unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    // Handle both standard 'suspended' and Apple iOS Safari's 'interrupted' AudioContext states!
    if (ctx.state !== 'running' && ctx.state !== 'closed') {
      ctx
        .resume()
        .then(() => {
          if (this.policeSirenWanted && !this.muted && !this.policeSirenNodes) {
            this.startPoliceSirenAudio();
          }
        })
        .catch(() => {
          // Ignore browser autoplay rejection before gesture
        });
    } else if (ctx.state === 'running' && this.policeSirenWanted && !this.muted && !this.policeSirenNodes) {
      this.startPoliceSirenAudio();
    }
  }

  /** Tears down the AudioContext & all persistent output/siren nodes cleanly. */
  dispose(): void {
    this.policeSirenWanted = false;
    this.stopPoliceSirenAudio();
    try {
      this.masterGainNode?.disconnect();
      this.compressorNode?.disconnect();
    } catch {
      // Ignore disconnect errors during teardown
    }
    this.masterGainNode = null;
    this.compressorNode = null;
    this.noiseBuffer = null;
    if (this.ctx) {
      try {
        this.ctx.close?.().catch(() => {});
      } catch {
        // Ignore close errors
      }
      this.ctx = null;
    }
  }

  play(id: SoundEffectId): void {
    const nowMs = Date.now();
    const minGap = MIN_INTERVAL_MS[id] ?? 140;
    const prev = this.lastPlayedAt.get(id) ?? 0;
    if (nowMs - prev < minGap) return;
    this.lastPlayedAt.set(id, nowMs);

    for (const fn of this.listeners) {
      fn(id);
    }

    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    // CRITICAL: Never schedule oscillators while AudioContext is suspended/interrupted — otherwise dozens of
    // autonomous pre-click SFX queue at t≈0 and detonate simultaneously on the user's first click!
    if (ctx.state !== 'running') {
      if (ctx.state !== 'closed') {
        ctx.resume().catch(() => {});
      }
      return;
    }

    const t = ctx.currentTime + 0.008;
    switch (id) {
      case 'meow_rani':
        this.synthMeow(ctx, t, 560, 820, 460, 0.34, 0.2);
        break;
      case 'meow_raja':
        this.synthMeow(ctx, t, 460, 690, 390, 0.28, 0.19);
        break;
      case 'meow_billie':
        this.synthMeow(ctx, t, 300, 405, 250, 0.32, 0.18);
        break;
      case 'meow_ginger':
        this.synthMeow(ctx, t, 490, 740, 340, 0.3, 0.2);
        break;
      case 'purr':
        this.synthPurr(ctx, t);
        break;
      case 'bark_milo':
        this.synthBark(ctx, t, false);
        break;
      case 'bark_milo_angry':
        this.synthBark(ctx, t, true);
        break;
      case 'startle_yelp':
        this.synthStartleYelp(ctx, t);
        break;
      case 'bird_chirp':
        this.synthBirdChirp(ctx, t);
        break;
      case 'squirrel_chatter':
        this.synthSquirrelChatter(ctx, t);
        break;
      case 'grass_rustle':
        this.synthGrassRustle(ctx, t);
        break;
      case 'flower_pop':
        this.synthFlowerPop(ctx, t);
        break;
      case 'security_alert':
        this.synthSecurityAlert(ctx, t);
        break;
      case 'smoke_lighter':
        this.synthLighter(ctx, t);
        break;
      case 'smoke_exhale':
        this.synthSmokeExhale(ctx, t);
        break;
      case 'brew_kettle':
        this.synthKettleBrew(ctx, t);
        break;
      case 'prop_knock':
        this.synthPropKnock(ctx, t);
        break;
      case 'door_open':
        this.synthDoor(ctx, t, true);
        break;
      case 'door_close':
        this.synthDoor(ctx, t, false);
        break;
      case 'cat_flap':
        this.synthCatFlap(ctx, t);
        break;
      case 'item_pickup':
        this.synthPop(ctx, t, 280, 460, 0.08, 0.14);
        break;
      case 'item_drop':
        this.synthPop(ctx, t, 240, 110, 0.1, 0.16);
        break;
      case 'mjolnir_pickup':
        this.synthMjolnirPickup(ctx, t);
        break;
      case 'thor_thunder':
        this.synthThorThunder(ctx, t);
        break;
      case 'thor_revert':
        this.synthThorRevert(ctx, t);
        break;
      case 'olympus_chime':
        this.synthOlympusChime(ctx, t);
        break;
      case 'olympus_fanfare':
        this.synthOlympusFanfare(ctx, t);
        break;
      case 'petal_toss':
        this.synthPetalToss(ctx, t);
        break;
      case 'olympus_revert':
        this.synthOlympusRevert(ctx, t);
        break;
      case 'speedster_zap':
        this.synthSpeedsterZap(ctx, t);
        break;
      case 'speed_whoosh':
        this.synthSpeedWhoosh(ctx, t);
        break;
      case 'speed_stop':
        this.synthSpeedStop(ctx, t);
        break;
      case 'shield_activate':
        this.synthShieldActivate(ctx, t);
        break;
      case 'radar_ping':
        this.synthRadarPing(ctx, t);
        break;
      case 'shield_deactivate':
        this.synthShieldDeactivate(ctx, t);
        break;
      case 'super_takeoff':
        this.synthSuperTakeoff(ctx, t);
        break;
      case 'super_land':
        this.synthSuperLand(ctx, t);
        break;
      case 'thor_slam':
        this.synthThorSlam(ctx, t);
        break;
      case 'kiss_pop':
        this.synthKissPop(ctx, t);
        break;
      case 'red_alert':
        this.synthRedAlert(ctx, t);
        break;
      case 'tractor_beam':
        this.synthTractorBeam(ctx, t);
        break;
      case 'tractor_yeet':
        this.synthTractorYeet(ctx, t);
        break;
      case 'laser_fire':
        this.synthLaserFire(ctx, t);
        break;
      case 'crisp_poof':
        this.synthCrispPoof(ctx, t);
        break;
      case 'fire_ignite':
        this.synthFireIgnite(ctx, t);
        break;
      case 'fire_extinguish':
        this.synthFireExtinguish(ctx, t);
        break;
      case 'toilet_flush':
        this.synthToiletFlush(ctx, t);
        break;
      case 'tap_running':
        this.synthTapRunning(ctx, t);
        break;
      case 'pee_stream':
        this.synthPeeStream(ctx, t);
        break;
      case 'police_siren':
        this.synthPoliceSirenBurst(ctx, t);
        break;
      case 'water_spray':
        this.synthWaterSpray(ctx, t);
        break;
      case 'tp_unravel':
        this.synthTpUnravel(ctx, t);
        break;
      case 'cat_chatter':
        this.synthCatChatter(ctx, t);
        break;
      case 'laser_click':
        this.synthPop(ctx, t, 1450, 880, 0.035, 0.1);
        break;
      case 'mirror_magic':
        this.synthMirrorMagic(ctx, t);
        break;
      case 'car_roof_motor':
        this.synthCarRoofMotor(ctx, t);
        break;
      case 'arcade_beep':
        this.synthArcadeBeep(ctx, t);
        break;
      case 'arcade_cheer':
        this.synthArcadeCheer(ctx, t);
        break;
      case 'arcade_moan':
        this.synthArcadeMoan(ctx, t);
        break;
      case 'book_page_flip':
        this.synthBookPageFlip(ctx, t);
        break;
      case 'cereal_pour':
        this.synthCerealPour(ctx, t);
        break;
      case 'liquid_pour':
        this.synthLiquidPour(ctx, t);
        break;
      case 'pan_sizzle':
        this.synthPanSizzle(ctx, t);
        break;
      case 'cutlery_clink':
        this.synthCutleryClink(ctx, t);
        break;
      case 'dish_wash':
        this.synthDishWash(ctx, t);
        break;
      case 'cough':
        this.synthCough(ctx, t);
        break;
      case 'tv_click':
        this.synthTvClick(ctx, t);
        break;
      case 'clothes_whoosh':
        this.synthClothesWhoosh(ctx, t);
        break;
      case 'bed_sheet_billow':
        this.synthBedSheetBillow(ctx, t);
        break;
      case 'washer_start':
        this.synthWasherStart(ctx, t);
        break;
      case 'washer_chime':
        this.synthWasherChime(ctx, t);
        break;
      case 'brush_teeth':
        this.synthBrushTeeth(ctx, t);
        break;
      case 'face_splash':
        this.synthFaceSplash(ctx, t);
        break;
      case 'shower_spray':
        this.synthShowerSpray(ctx, t);
        break;
      case 'gym_weights_clink':
        this.synthGymWeightsClink(ctx, t);
        break;
      case 'gym_exhale':
        this.synthGymExhale(ctx, t);
        break;
      case 'phone_text_chime':
        this.synthPhoneTextChime(ctx, t);
        break;
      case 'parcel_set_down':
        this.synthParcelSetDown(ctx, t);
        break;
    }
  }

  private getOutputNode(ctx: AudioContext): AudioNode {
    return this.masterGainNode ?? ctx.destination;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
    }
    if (!this.masterGainNode && this.ctx) {
      const master = this.ctx.createGain();
      master.gain.value = this.muted ? 0.0001 : 1.0;
      if (typeof this.ctx.createDynamicsCompressor === 'function') {
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -12;
        comp.knee.value = 18;
        comp.ratio.value = 6;
        comp.attack.value = 0.004;
        comp.release.value = 0.15;
        master.connect(comp);
        comp.connect(this.ctx.destination);
        this.compressorNode = comp;
      } else {
        master.connect(this.ctx.destination);
      }
      this.masterGainNode = master;
    }
    if (!this.noiseBuffer && this.ctx) {
      const sampleRate = this.ctx.sampleRate;
      const len = Math.floor(sampleRate * 2.5);
      const buf = this.ctx.createBuffer(1, len, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buf;
    }
    return this.ctx;
  }

  /** Warm vocal-formant cat meow (smooth pitch arch through vowel filter) */
  private synthMeow(
    ctx: AudioContext,
    t: number,
    fStart: number,
    fPeak: number,
    fEnd: number,
    dur: number,
    vol: number
  ): void {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(fStart, t);
    osc.frequency.exponentialRampToValueAtTime(fPeak, t + dur * 0.34);
    osc.frequency.exponentialRampToValueAtTime(fEnd, t + dur);

    // Subtle vocal vibrato
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 18;
    lfoGain.gain.value = 10;
    lfo.connect(lfoGain).connect(osc.frequency);

    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.Q.value = 3.2;
    formant.frequency.setValueAtTime(fStart * 2.1, t);
    formant.frequency.exponentialRampToValueAtTime(fPeak * 2.3, t + dur * 0.36);
    formant.frequency.exponentialRampToValueAtTime(fEnd * 1.6, t + dur);

    const gain = ctx.createGain();
    const peak = vol * this.masterGain;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(peak, t + 0.045);
    gain.gain.exponentialRampToValueAtTime(peak * 0.72, t + dur * 0.65);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(formant).connect(gain).connect(this.getOutputNode(ctx));
    osc.start(t);
    lfo.start(t);
    osc.stop(t + dur + 0.02);
    lfo.stop(t + dur + 0.02);
  }

  /** Cozy 26 Hz rhythmic cat purr rumble */
  private synthPurr(ctx: AudioContext, t: number): void {
    if (!this.noiseBuffer) return;
    const dur = 0.95;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 135;
    filter.Q.value = 2.4;

    const amOsc = ctx.createOscillator();
    amOsc.type = 'sine';
    amOsc.frequency.value = 25;

    const amDepth = ctx.createGain();
    amDepth.gain.value = 0.055 * this.masterGain;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(0.08 * this.masterGain, t + 0.16);
    env.gain.setValueAtTime(0.08 * this.masterGain, t + dur - 0.2);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    amOsc.connect(amDepth).connect(env.gain);
    noise.connect(filter).connect(env).connect(this.getOutputNode(ctx));

    noise.start(t);
    amOsc.start(t);
    noise.stop(t + dur + 0.02);
    amOsc.stop(t + dur + 0.02);
  }

  /**
   * Milo's energetic Yorkshire Terrier bark:
   * - Normal: bright cheerful single/double yip
   * - Angry: EXTRA-LOUD rapid fierce triple bark + snarly low growl undertone!
   */
  private synthBark(ctx: AudioContext, t: number, angry: boolean): void {
    const bursts = angry ? [0, 0.16, 0.33] : [0, 0.19];
    const vol = (angry ? 0.44 : 0.2) * this.masterGain;

    for (let i = 0; i < bursts.length; i++) {
      const start = t + bursts[i];
      const dur = angry ? 0.125 : 0.11;

      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      const pitchBoost = angry ? 1.12 + (i % 2) * 0.08 : 1.0;
      osc.frequency.setValueAtTime(590 * pitchBoost, start);
      osc.frequency.exponentialRampToValueAtTime(240 * pitchBoost, start + dur);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(angry ? 1280 : 980, start);
      filter.Q.value = angry ? 1.9 : 2.5;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(vol, start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

      osc.connect(filter).connect(g).connect(this.getOutputNode(ctx));
      osc.start(start);
      osc.stop(start + dur + 0.02);

      // Punchy breath/bark noise burst for crisp realism
      if (this.noiseBuffer) {
        const n = ctx.createBufferSource();
        n.buffer = this.noiseBuffer;
        const nf = ctx.createBiquadFilter();
        nf.type = 'bandpass';
        nf.frequency.value = angry ? 1450 : 1050;
        nf.Q.value = 1.4;
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.0001, start);
        ng.gain.linearRampToValueAtTime(vol * 0.55, start + 0.01);
        ng.gain.exponentialRampToValueAtTime(0.0001, start + dur * 0.85);
        n.connect(nf).connect(ng).connect(this.getOutputNode(ctx));
        n.start(start);
        n.stop(start + dur);
      }
    }

    // Angry low terrier growl undertone!
    if (angry) {
      const growl = ctx.createOscillator();
      growl.type = 'sawtooth';
      growl.frequency.setValueAtTime(118, t);
      growl.frequency.linearRampToValueAtTime(92, t + 0.48);

      const gFilter = ctx.createBiquadFilter();
      gFilter.type = 'lowpass';
      gFilter.frequency.value = 340;

      const gGain = ctx.createGain();
      gGain.gain.setValueAtTime(0.0001, t);
      gGain.gain.linearRampToValueAtTime(0.24 * this.masterGain, t + 0.04);
      gGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);

      growl.connect(gFilter).connect(gGain).connect(this.getOutputNode(ctx));
      growl.start(t);
      growl.stop(t + 0.52);
    }
  }

  /** Startled thief jump/gasp squeak when Milo lets out his angry bark */
  private synthStartleYelp(ctx: AudioContext, t: number): void {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(360, t);
    osc.frequency.exponentialRampToValueAtTime(840, t + 0.08);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.2);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.22 * this.masterGain, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);

    osc.connect(g).connect(this.getOutputNode(ctx));
    osc.start(t);
    osc.stop(t + 0.24);
  }

  /** Subtle lighter flint click + brief warm flame puff */
  private synthLighter(ctx: AudioContext, t: number): void {
    if (!this.noiseBuffer) return;
    // Crisp metallic click
    const click = ctx.createBufferSource();
    click.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3200;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.2 * this.masterGain, t);
    cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    click.connect(hp).connect(cg).connect(this.getOutputNode(ctx));
    click.start(t);
    click.stop(t + 0.035);

    // Soft ignition flame whoosh
    const flame = ctx.createBufferSource();
    flame.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(650, t + 0.04);
    bp.frequency.exponentialRampToValueAtTime(380, t + 0.22);
    const fg = ctx.createGain();
    fg.gain.setValueAtTime(0.0001, t + 0.03);
    fg.gain.linearRampToValueAtTime(0.11 * this.masterGain, t + 0.07);
    fg.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    flame.connect(bp).connect(fg).connect(this.getOutputNode(ctx));
    flame.start(t + 0.03);
    flame.stop(t + 0.26);
  }

  /** Soft airy smoke-ring exhale whoosh */
  private synthSmokeExhale(ctx: AudioContext, t: number): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(920, t);
    bp.frequency.exponentialRampToValueAtTime(420, t + 0.36);
    bp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.07 * this.masterGain, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
    src.connect(bp).connect(g).connect(this.getOutputNode(ctx));
    src.start(t);
    src.stop(t + 0.4);
  }

  /** Cozy kettle steam hiss + porcelain mug clink */
  private synthKettleBrew(ctx: AudioContext, t: number): void {
    if (this.noiseBuffer) {
      const steam = ctx.createBufferSource();
      steam.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1400, t);
      bp.frequency.exponentialRampToValueAtTime(2400, t + 0.55);
      bp.Q.value = 1.8;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.09 * this.masterGain, t + 0.18);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
      steam.connect(bp).connect(g).connect(this.getOutputNode(ctx));
      steam.start(t);
      steam.stop(t + 0.68);
    }
    // Gentle ceramic clink
    const clink = ctx.createOscillator();
    clink.type = 'sine';
    clink.frequency.setValueAtTime(2150, t + 0.32);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.0001, t + 0.32);
    cg.gain.linearRampToValueAtTime(0.1 * this.masterGain, t + 0.33);
    cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    clink.connect(cg).connect(this.getOutputNode(ctx));
    clink.start(t + 0.32);
    clink.stop(t + 0.47);
  }

  /** Crisp ceramic double-bounce clatter when a cat baps a mug/ashtray off */
  private synthPropKnock(ctx: AudioContext, t: number): void {
    const hits = [
      { dt: 0, freq: 1850, vol: 0.22 },
      { dt: 0.11, freq: 1420, vol: 0.16 },
      { dt: 0.2, freq: 1620, vol: 0.09 },
    ];
    for (const h of hits) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(h.freq, t + h.dt);
      osc.frequency.exponentialRampToValueAtTime(h.freq * 0.72, t + h.dt + 0.075);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + h.dt);
      g.gain.linearRampToValueAtTime(h.vol * this.masterGain, t + h.dt + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + h.dt + 0.085);
      osc.connect(g).connect(this.getOutputNode(ctx));
      osc.start(t + h.dt);
      osc.stop(t + h.dt + 0.09);
    }
  }

  /** Wooden door latch click + gentle creak (open) or soft thud (close) */
  private synthDoor(ctx: AudioContext, t: number, open: boolean): void {
    if (open) {
      this.synthPop(ctx, t, 520, 760, 0.045, 0.14);
      const creak = ctx.createOscillator();
      creak.type = 'sawtooth';
      creak.frequency.setValueAtTime(210, t + 0.05);
      creak.frequency.exponentialRampToValueAtTime(340, t + 0.26);
      const lp = ctx.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.value = 540;
      lp.Q.value = 4.0;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + 0.05);
      g.gain.linearRampToValueAtTime(0.07 * this.masterGain, t + 0.12);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      creak.connect(lp).connect(g).connect(this.getOutputNode(ctx));
      creak.start(t + 0.05);
      creak.stop(t + 0.3);
    } else {
      this.synthPop(ctx, t, 175, 72, 0.12, 0.22);
    }
  }

  /** Crisp microchip cat-flap click + light acrylic flap clack-clack! */
  private synthCatFlap(ctx: AudioContext, t: number): void {
    this.synthPop(ctx, t, 1280, 920, 0.032, 0.14); // Microchip latch unlock click
    this.synthPop(ctx, t + 0.12, 420, 260, 0.055, 0.14); // Flap swing out
    this.synthPop(ctx, t + 0.24, 340, 190, 0.05, 0.11); // Flap clack shut
  }

  /** Cheerful spring garden robin tweet-tweet! */
  private synthBirdChirp(ctx: AudioContext, t: number): void {
    const notes = [
      { dt: 0, f0: 2600, f1: 3700, dur: 0.085 },
      { dt: 0.12, f0: 3400, f1: 2500, dur: 0.095 },
      { dt: 0.25, f0: 2800, f1: 4100, dur: 0.085 },
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.f0, t + n.dt);
      osc.frequency.exponentialRampToValueAtTime(n.f1, t + n.dt + n.dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + n.dt);
      g.gain.linearRampToValueAtTime(0.14 * this.masterGain, t + n.dt + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + n.dt + n.dur);
      osc.connect(g).connect(this.getOutputNode(ctx));
      osc.start(t + n.dt);
      osc.stop(t + n.dt + n.dur + 0.02);
    }
  }

  /** Playful rapid woody squirrel scolding chatter ("kuk-kuk-kuk-chrr!") */
  private synthSquirrelChatter(ctx: AudioContext, t: number): void {
    const bursts = [
      { dt: 0.0, f0: 980, f1: 1480, dur: 0.048 },
      { dt: 0.065, f0: 1120, f1: 1640, dur: 0.048 },
      { dt: 0.13, f0: 1050, f1: 1760, dur: 0.055 },
      { dt: 0.21, f0: 1580, f1: 920, dur: 0.075 },
    ];
    for (const b of bursts) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(b.f0, t + b.dt);
      osc.frequency.exponentialRampToValueAtTime(b.f1, t + b.dt + b.dur);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1450, t + b.dt);
      bp.Q.value = 3.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + b.dt);
      g.gain.linearRampToValueAtTime(0.15 * this.masterGain, t + b.dt + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + b.dt + b.dur);
      osc.connect(bp).connect(g).connect(this.getOutputNode(ctx));
      osc.start(t + b.dt);
      osc.stop(t + b.dt + b.dur + 0.02);
    }
  }

  /** Soft earthy grass scratch/rustle on the lawn */
  private synthGrassRustle(ctx: AudioContext, t: number): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, t);
    bp.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.08 * this.masterGain, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    src.connect(bp).connect(g).connect(this.getOutputNode(ctx));
    src.start(t);
    src.stop(t + 0.3);
  }

  /** Playful bright upward pop-chime when a yellow flower or Rani's red rose blooms! */
  private synthFlowerPop(ctx: AudioContext, t: number): void {
    this.synthPop(ctx, t, 380, 920, 0.11, 0.2);
    const sparkle = ctx.createOscillator();
    sparkle.type = 'triangle';
    sparkle.frequency.setValueAtTime(1046, t + 0.08);
    sparkle.frequency.exponentialRampToValueAtTime(1568, t + 0.26);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t + 0.08);
    g.gain.linearRampToValueAtTime(0.14 * this.masterGain, t + 0.1);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    sparkle.connect(g).connect(this.getOutputNode(ctx));
    sparkle.start(t + 0.08);
    sparkle.stop(t + 0.32);
  }

  /** Crisp Billie Security Mode alert two-tone badge ping + warning hiss! */
  private synthSecurityAlert(ctx: AudioContext, t: number): void {
    const tones = [
      { dt: 0, freq: 620 },
      { dt: 0.1, freq: 880 },
    ];
    for (const p of tones) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(p.freq, t + p.dt);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + p.dt);
      g.gain.linearRampToValueAtTime(0.16 * this.masterGain, t + p.dt + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + p.dt + 0.11);
      osc.connect(g).connect(this.getOutputNode(ctx));
      osc.start(t + p.dt);
      osc.stop(t + p.dt + 0.12);
    }
    if (this.noiseBuffer) {
      const hiss = ctx.createBufferSource();
      hiss.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 2600;
      const hg = ctx.createGain();
      hg.gain.setValueAtTime(0.0001, t + 0.14);
      hg.gain.linearRampToValueAtTime(0.12 * this.masterGain, t + 0.19);
      hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      hiss.connect(hp).connect(hg).connect(this.getOutputNode(ctx));
      hiss.start(t + 0.14);
      hiss.stop(t + 0.44);
    }
  }

  private synthPop(
    ctx: AudioContext,
    t: number,
    f0: number,
    f1: number,
    dur: number,
    vol: number
  ): void {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol * this.masterGain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.getOutputNode(ctx));
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  /** Heavy forged Uru-metal resonance chime when Kandy lifts Mjölnir */
  private synthMjolnirPickup(ctx: AudioContext, t: number): void {
    const partials = [
      { freq: 220, dur: 0.65, vol: 0.18 },
      { freq: 448, dur: 0.55, vol: 0.14 },
      { freq: 892, dur: 0.42, vol: 0.1 },
    ];
    for (const p of partials) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(p.freq, t);
      osc.frequency.exponentialRampToValueAtTime(p.freq * 0.96, t + p.dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(p.vol * this.masterGain, t + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, t + p.dur);
      osc.connect(g).connect(this.getOutputNode(ctx));
      osc.start(t);
      osc.stop(t + p.dur + 0.02);
    }
  }

  /**
   * EPIC CINEMATIC CRACK OF THUNDER + ELECTRIC LIGHTNING ARCS!
   * Layered sharp lightning crack + sub-bass boom + rolling thunder rumble + crackling electric arcs.
   */
  private synthThorThunder(ctx: AudioContext, t: number): void {
    // 1. Sharp high-voltage lightning crack at t=0
    if (this.noiseBuffer) {
      const crack = ctx.createBufferSource();
      crack.buffer = this.noiseBuffer;
      const crackFilter = ctx.createBiquadFilter();
      crackFilter.type = 'bandpass';
      crackFilter.frequency.setValueAtTime(2400, t);
      crackFilter.frequency.exponentialRampToValueAtTime(320, t + 0.28);
      crackFilter.Q.value = 0.7;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.0001, t);
      cg.gain.linearRampToValueAtTime(0.55 * this.masterGain, t + 0.006);
      cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
      crack.connect(crackFilter).connect(cg).connect(this.getOutputNode(ctx));
      crack.start(t);
      crack.stop(t + 0.35);

      // 2. Deep rolling thunder rumble (2.2s)
      const rumble = ctx.createBufferSource();
      rumble.buffer = this.noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(420, t + 0.03);
      lp.frequency.exponentialRampToValueAtTime(85, t + 2.2);
      const rg = ctx.createGain();
      rg.gain.setValueAtTime(0.0001, t);
      rg.gain.linearRampToValueAtTime(0.48 * this.masterGain, t + 0.05);
      rg.gain.exponentialRampToValueAtTime(0.22 * this.masterGain, t + 0.65);
      rg.gain.exponentialRampToValueAtTime(0.0001, t + 2.3);
      rumble.connect(lp).connect(rg).connect(this.getOutputNode(ctx));
      rumble.start(t);
      rumble.stop(t + 2.35);

      // 3. Secondary rolling crackles & electric zaps across the Living Room!
      for (const zapDelay of [0.22, 0.55, 0.95, 1.45, 2.05]) {
        const zap = ctx.createBufferSource();
        zap.buffer = this.noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.setValueAtTime(3400, t + zapDelay);
        hp.frequency.exponentialRampToValueAtTime(1100, t + zapDelay + 0.14);
        hp.Q.value = 2.4;
        const zg = ctx.createGain();
        zg.gain.setValueAtTime(0.0001, t + zapDelay);
        zg.gain.linearRampToValueAtTime(0.18 * this.masterGain, t + zapDelay + 0.01);
        zg.gain.exponentialRampToValueAtTime(0.0001, t + zapDelay + 0.15);
        zap.connect(hp).connect(zg).connect(this.getOutputNode(ctx));
        zap.start(t + zapDelay);
        zap.stop(t + zapDelay + 0.16);
      }
    }

    // 4. Cinematic sub-bass impact drop (120 Hz -> 34 Hz)
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(125, t);
    sub.frequency.exponentialRampToValueAtTime(34, t + 0.65);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, t);
    sg.gain.linearRampToValueAtTime(0.46 * this.masterGain, t + 0.015);
    sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);
    sub.connect(sg).connect(this.getOutputNode(ctx));
    sub.start(t);
    sub.stop(t + 0.75);
  }

  /** Warm descending Asgardian shimmer chime as Kandy puts Mjölnir down & reverts */
  private synthThorRevert(ctx: AudioContext, t: number): void {
    const notes = [660, 495, 330];
    notes.forEach((freq, idx) => {
      const start = t + idx * 0.08;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.14 * this.masterGain, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.35);
      osc.connect(g).connect(this.getOutputNode(ctx));
      osc.start(start);
      osc.stop(start + 0.38);
    });
  }

  /** Delicate celestial lyre ping when Queen Rani taps Mjölnir with her paw */
  private synthOlympusChime(ctx: AudioContext, t: number): void {
    const notes = [880, 1318.5, 1760];
    notes.forEach((freq, i) => {
      const start = t + i * 0.07;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.14 * this.masterGain, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.55);
      osc.connect(g).connect(this.getOutputNode(ctx));
      osc.start(start);
      osc.stop(start + 0.58);
    });
  }

  /** Radiant ascending Greek harp arpeggio + warm golden chord as Rani becomes a Greek Goddess! */
  private synthOlympusFanfare(ctx: AudioContext, t: number): void {
    const harp = [523.25, 659.25, 783.99, 987.77, 1174.66, 1318.51, 1567.98];
    harp.forEach((freq, i) => {
      const start = t + i * 0.065;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.17 * this.masterGain, start + 0.018);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.95);
      osc.connect(g).connect(this.getOutputNode(ctx));
      osc.start(start);
      osc.stop(start + 1.0);
    });

    // Warm golden celestial pad chord underneath
    for (const freq of [261.63, 329.63, 392.0, 523.25]) {
      const pad = ctx.createOscillator();
      pad.type = 'sine';
      pad.frequency.setValueAtTime(freq, t + 0.15);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + 0.15);
      g.gain.linearRampToValueAtTime(0.08 * this.masterGain, t + 0.45);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.9);
      pad.connect(g).connect(this.getOutputNode(ctx));
      pad.start(t + 0.15);
      pad.stop(t + 1.95);
    }
  }

  /** Soft playful flutter chime when devotees toss rose petals & flowers! */
  private synthPetalToss(ctx: AudioContext, t: number): void {
    const notes = [1046.5, 1318.5, 1567.98];
    notes.forEach((freq, i) => {
      const start = t + i * 0.045;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.07 * this.masterGain, start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.24);
      osc.connect(g).connect(this.getOutputNode(ctx));
      osc.start(start);
      osc.stop(start + 0.26);
    });
  }

  /** Gentle descending harp shimmer as Goddess Rani returns to normal size & clothes */
  private synthOlympusRevert(ctx: AudioContext, t: number): void {
    const notes = [1046.5, 783.99, 659.25, 523.25];
    notes.forEach((freq, i) => {
      const start = t + i * 0.075;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(0.12 * this.masterGain, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);
      osc.connect(g).connect(this.getOutputNode(ctx));
      osc.start(start);
      osc.stop(start + 0.45);
    });
  }

  /** Zippy electric lightning charge when Raja taps Mjölnir and enters Speedster mode! */
  private synthSpeedsterZap(ctx: AudioContext, t: number): void {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(320, t);
    osc.frequency.exponentialRampToValueAtTime(2200, t + 0.24);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.18 * this.masterGain, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    osc.connect(g).connect(this.getOutputNode(ctx));
    osc.start(t);
    osc.stop(t + 0.34);

    if (this.noiseBuffer) {
      const zap = ctx.createBufferSource();
      zap.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2800, t);
      bp.Q.value = 3.0;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(0.16 * this.masterGain, t + 0.02);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      zap.connect(bp).connect(ng).connect(this.getOutputNode(ctx));
      zap.start(t);
      zap.stop(t + 0.27);
    }
  }

  /** Fast doppler lightning whoosh as Raja blurs across walls & furniture! */
  private synthSpeedWhoosh(ctx: AudioContext, t: number): void {
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(480, t);
      bp.frequency.exponentialRampToValueAtTime(2600, t + 0.14);
      bp.frequency.exponentialRampToValueAtTime(420, t + 0.36);
      bp.Q.value = 2.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.24 * this.masterGain, t + 0.12);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38);
      src.connect(bp).connect(g).connect(this.getOutputNode(ctx));
      src.start(t);
      src.stop(t + 0.4);
    }
    this.synthPop(ctx, t + 0.06, 900, 1850, 0.14, 0.09);
  }

  /** Comic rubbery skid-halt when Raja stops dead center! */
  private synthSpeedStop(ctx: AudioContext, t: number): void {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1450, t);
    osc.frequency.exponentialRampToValueAtTime(260, t + 0.24);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.18 * this.masterGain, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    osc.connect(g).connect(this.getOutputNode(ctx));
    osc.start(t);
    osc.stop(t + 0.3);
  }

  /** Deep resonant sci-fi security shield power-up hum for Commander Billie! */
  private synthShieldActivate(ctx: AudioContext, t: number): void {
    const base = ctx.createOscillator();
    base.type = 'sawtooth';
    base.frequency.setValueAtTime(110, t);
    base.frequency.exponentialRampToValueAtTime(260, t + 0.55);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(450, t);
    lp.frequency.exponentialRampToValueAtTime(1800, t + 0.55);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.2 * this.masterGain, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
    base.connect(lp).connect(g).connect(this.getOutputNode(ctx));
    base.start(t);
    base.stop(t + 0.9);

    [440, 659.25, 880].forEach((freq, i) => {
      const s = t + 0.18 + i * 0.07;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, s);
      const pg = ctx.createGain();
      pg.gain.setValueAtTime(0.0001, s);
      pg.gain.linearRampToValueAtTime(0.12 * this.masterGain, s + 0.02);
      pg.gain.exponentialRampToValueAtTime(0.0001, s + 0.45);
      osc.connect(pg).connect(this.getOutputNode(ctx));
      osc.start(s);
      osc.stop(s + 0.48);
    });
  }

  /** Crisp tactical sonar ping during Billie's security perimeter sweep */
  private synthRadarPing(ctx: AudioContext, t: number): void {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1320, t);
    osc.frequency.exponentialRampToValueAtTime(1280, t + 0.35);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.16 * this.masterGain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    osc.connect(g).connect(this.getOutputNode(ctx));
    osc.start(t);
    osc.stop(t + 0.45);
  }

  /** Smooth descending tactical shield power-down */
  private synthShieldDeactivate(ctx: AudioContext, t: number): void {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(120, t + 0.45);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.16 * this.masterGain, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.48);
    osc.connect(g).connect(this.getOutputNode(ctx));
    osc.start(t);
    osc.stop(t + 0.5);
  }

  /** Triumphant soaring superhero fanfare + wind whoosh as Super Milo lifts off 2m high! */
  private synthSuperTakeoff(ctx: AudioContext, t: number): void {
    const chord = [392.0, 523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq, i) => {
      const s = t + i * 0.06;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, s);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2200, s);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, s);
      g.gain.linearRampToValueAtTime(0.13 * this.masterGain, s + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, s + 0.72);
      osc.connect(lp).connect(g).connect(this.getOutputNode(ctx));
      osc.start(s);
      osc.stop(s + 0.75);
    });
    this.synthSpeedWhoosh(ctx, t);
  }

  /** Playful heroic touchdown chime when Super Milo lands back at center stage! */
  private synthSuperLand(ctx: AudioContext, t: number): void {
    this.synthPop(ctx, t, 220, 95, 0.14, 0.22);
    [523.25, 659.25, 1046.5].forEach((freq, i) => {
      const s = t + 0.06 + i * 0.055;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, s);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, s);
      g.gain.linearRampToValueAtTime(0.14 * this.masterGain, s + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, s + 0.36);
      osc.connect(g).connect(this.getOutputNode(ctx));
      osc.start(s);
      osc.stop(s + 0.38);
    });
  }

  /** Earth-shattering superhero one-knee landing boom + metallic Uru ring! */
  private synthThorSlam(ctx: AudioContext, t: number): void {
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(155, t);
    sub.frequency.exponentialRampToValueAtTime(30, t + 0.55);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.0001, t);
    sg.gain.linearRampToValueAtTime(0.55 * this.masterGain, t + 0.012);
    sg.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
    sub.connect(sg).connect(this.getOutputNode(ctx));
    sub.start(t);
    sub.stop(t + 0.7);

    if (this.noiseBuffer) {
      const blast = ctx.createBufferSource();
      blast.buffer = this.noiseBuffer;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(1400, t);
      lp.frequency.exponentialRampToValueAtTime(180, t + 0.5);
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.0001, t);
      bg.gain.linearRampToValueAtTime(0.42 * this.masterGain, t + 0.015);
      bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      blast.connect(lp).connect(bg).connect(this.getOutputNode(ctx));
      blast.start(t);
      blast.stop(t + 0.58);
    }
    this.synthMjolnirPickup(ctx, t + 0.04);
  }

  /** Sweet cartoon mwah! pop + sparkle when kissing Goddess Rani's royal paw */
  private synthKissPop(ctx: AudioContext, t: number): void {
    this.synthPop(ctx, t, 460, 1280, 0.085, 0.22);
    const ding = ctx.createOscillator();
    ding.type = 'sine';
    ding.frequency.setValueAtTime(1568, t + 0.07);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t + 0.07);
    g.gain.linearRampToValueAtTime(0.11 * this.masterGain, t + 0.085);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
    ding.connect(g).connect(this.getOutputNode(ctx));
    ding.start(t + 0.07);
    ding.stop(t + 0.3);
  }

  /** Dramatic sci-fi two-tone RED ALERT security klaxon when Ginger breaches the Living Room! */
  private synthRedAlert(ctx: AudioContext, t: number): void {
    for (let i = 0; i < 2; i++) {
      const s = t + i * 0.34;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(440, s);
      osc.frequency.linearRampToValueAtTime(760, s + 0.16);
      osc.frequency.linearRampToValueAtTime(480, s + 0.28);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1800;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, s);
      g.gain.linearRampToValueAtTime(0.18 * this.masterGain, s + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, s + 0.3);
      osc.connect(lp).connect(g).connect(this.getOutputNode(ctx));
      osc.start(s);
      osc.stop(s + 0.32);
    }
  }

  /** Pulsing sci-fi tractor-beam warble lifting Ginger inside Billie's containment bubble! */
  private synthTractorBeam(ctx: AudioContext, t: number): void {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, t);
    osc.frequency.exponentialRampToValueAtTime(520, t + 0.65);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 16;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 45;
    lfo.connect(lfoG).connect(osc.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.2 * this.masterGain, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.85);
    osc.connect(g).connect(this.getOutputNode(ctx));
    lfo.start(t);
    osc.start(t);
    lfo.stop(t + 0.88);
    osc.stop(t + 0.88);
  }

  /** Comical rising sci-fi ejection whoosh as Commander Billie boots the Ginger Intruder out! */
  private synthTractorYeet(ctx: AudioContext, t: number): void {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(260, t);
    osc.frequency.exponentialRampToValueAtTime(1650, t + 0.45);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.22 * this.masterGain, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    osc.connect(g).connect(this.getOutputNode(ctx));
    osc.start(t);
    osc.stop(t + 0.52);
    this.synthSpeedWhoosh(ctx, t + 0.05);
  }

  /** Blazing twin red heat-vision eye-laser beam sizzle from Super Milo! */
  private synthLaserFire(ctx: AudioContext, t: number): void {
    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(980, t);
    osc1.frequency.exponentialRampToValueAtTime(340, t + 0.72);
    const osc2 = ctx.createOscillator();
    osc2.type = 'square';
    osc2.frequency.setValueAtTime(1480, t);
    osc2.frequency.exponentialRampToValueAtTime(510, t + 0.72);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, t);
    bp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.22 * this.masterGain, t + 0.02);
    g.gain.linearRampToValueAtTime(0.16 * this.masterGain, t + 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.78);
    osc1.connect(bp);
    osc2.connect(bp);
    bp.connect(g).connect(this.getOutputNode(ctx));
    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + 0.8);
    osc2.stop(t + 0.8);
  }

  /** Comedic cartoon POOF + soot sizzle when Queen Rani gets toasted crisp! */
  private synthCrispPoof(ctx: AudioContext, t: number): void {
    this.synthPop(ctx, t, 260, 78, 0.14, 0.28);
    if (this.noiseBuffer) {
      const sizzle = ctx.createBufferSource();
      sizzle.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2200, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + 0.04);
      g.gain.linearRampToValueAtTime(0.2 * this.masterGain, t + 0.09);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      sizzle.connect(hp).connect(g).connect(this.getOutputNode(ctx));
      sizzle.start(t + 0.04);
      sizzle.stop(t + 0.58);
    }
  }

  /** Playful cartoon flame-ignite fwoosh + crackle as Raja scorches furniture & wall art! */
  private synthFireIgnite(ctx: AudioContext, t: number): void {
    if (this.noiseBuffer) {
      const fwoosh = ctx.createBufferSource();
      fwoosh.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(320, t);
      bp.frequency.exponentialRampToValueAtTime(1150, t + 0.16);
      bp.frequency.exponentialRampToValueAtTime(480, t + 0.42);
      bp.Q.value = 1.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.24 * this.masterGain, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      fwoosh.connect(bp).connect(g).connect(this.getOutputNode(ctx));
      fwoosh.start(t);
      fwoosh.stop(t + 0.48);
    }
    this.synthPop(ctx, t + 0.02, 240, 620, 0.12, 0.14);
  }

  /** Crisp steam-puff PSSSSHHH! as Raja's speed-force rewind extinguishes all furniture & wall-art flames! */
  private synthFireExtinguish(ctx: AudioContext, t: number): void {
    if (this.noiseBuffer) {
      const steam = ctx.createBufferSource();
      steam.buffer = this.noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2400, t);
      hp.frequency.exponentialRampToValueAtTime(1200, t + 0.52);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.22 * this.masterGain, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.56);
      steam.connect(hp).connect(g).connect(this.getOutputNode(ctx));
      steam.start(t);
      steam.stop(t + 0.6);
    }
    this.synthOlympusChime(ctx, t + 0.12);
  }

  /** Realistic UK close-coupled toilet flush: chrome button click -> rushing vortex whoosh -> gurgle -> refill hiss! */
  private synthToiletFlush(ctx: AudioContext, t: number): void {
    // Crisp chrome dual-flush button click
    this.synthPop(ctx, t, 880, 420, 0.05, 0.16);
    if (this.noiseBuffer) {
      // Main swirling water vortex rush (sweeping downward resonant filter!)
      const rush = ctx.createBufferSource();
      rush.buffer = this.noiseBuffer;
      rush.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1450, t + 0.05);
      bp.frequency.exponentialRampToValueAtTime(520, t + 0.95);
      bp.frequency.exponentialRampToValueAtTime(240, t + 1.55);
      bp.Q.value = 1.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + 0.05);
      g.gain.linearRampToValueAtTime(0.32 * this.masterGain, t + 0.22);
      g.gain.linearRampToValueAtTime(0.24 * this.masterGain, t + 1.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.75);
      rush.connect(bp).connect(g).connect(this.getOutputNode(ctx));
      rush.start(t + 0.05);
      rush.stop(t + 1.8);

      // Gentle cistern refill hiss trailing after the vortex
      const refill = ctx.createBufferSource();
      refill.buffer = this.noiseBuffer;
      refill.loop = true;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(2800, t + 1.15);
      const rg = ctx.createGain();
      rg.gain.setValueAtTime(0.0001, t + 1.15);
      rg.gain.linearRampToValueAtTime(0.08 * this.masterGain, t + 1.35);
      rg.gain.exponentialRampToValueAtTime(0.0001, t + 2.15);
      refill.connect(hp).connect(rg).connect(this.getOutputNode(ctx));
      refill.start(t + 1.15);
      refill.stop(t + 2.2);
    }
    // Subtle drain gurgle gulps near end of flush
    this.synthPop(ctx, t + 1.05, 290, 175, 0.14, 0.14);
    this.synthPop(ctx, t + 1.24, 240, 145, 0.15, 0.12);
  }

  /** Sparkling steady running tap stream for hand-washing or filling the kettle (~2.0s)! */
  private synthTapRunning(ctx: AudioContext, t: number): void {
    // Crisp tap valve turn click
    this.synthPop(ctx, t, 540, 320, 0.04, 0.09);
    if (this.noiseBuffer) {
      const stream = ctx.createBufferSource();
      stream.buffer = this.noiseBuffer;
      stream.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2150, t + 0.04);
      bp.frequency.linearRampToValueAtTime(2650, t + 0.8);
      bp.frequency.linearRampToValueAtTime(2200, t + 1.85);
      bp.Q.value = 1.1;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + 0.04);
      g.gain.linearRampToValueAtTime(0.18 * this.masterGain, t + 0.16);
      g.gain.setValueAtTime(0.16 * this.masterGain, t + 1.72);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.02);
      stream.connect(bp).connect(g).connect(this.getOutputNode(ctx));
      stream.start(t + 0.04);
      stream.stop(t + 2.06);
    }
    // Delicate splash droplets in basin/kettle
    for (let i = 0; i < 6; i++) {
      this.synthPop(ctx, t + 0.18 + i * 0.28, 720 + (i % 3) * 140, 1180 + (i % 2) * 180, 0.055, 0.05);
    }
  }

  /** Gentle 3-second arched stream trickling into toilet bowl water! */
  private synthPeeStream(ctx: AudioContext, t: number): void {
    if (this.noiseBuffer) {
      const trickle = ctx.createBufferSource();
      trickle.buffer = this.noiseBuffer;
      trickle.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1480, t);
      bp.frequency.linearRampToValueAtTime(1180, t + 1.4);
      bp.frequency.linearRampToValueAtTime(1320, t + 2.6);
      bp.Q.value = 2.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.15 * this.masterGain, t + 0.2);
      g.gain.setValueAtTime(0.14 * this.masterGain, t + 2.45);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.95);
      trickle.connect(bp).connect(g).connect(this.getOutputNode(ctx));
      trickle.start(t);
      trickle.stop(t + 3.0);
    }
    // Soft water-hitting-bowl bubble overtones
    for (let i = 0; i < 9; i++) {
      this.synthPop(ctx, t + 0.16 + i * 0.29, 540 + (i % 4) * 95, 860 + (i % 3) * 110, 0.05, 0.045);
    }
  }

  /** Short one-shot classic UK two-tone police siren chirp (~1.05s) */
  private synthPoliceSirenBurst(ctx: AudioContext, t: number): void {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1850, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.11 * this.masterGain, t + 0.05);
    g.gain.setValueAtTime(0.11 * this.masterGain, t + 0.92);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.08);
    osc.frequency.setValueAtTime(920, t);
    osc.frequency.setValueAtTime(670, t + 0.26);
    osc.frequency.setValueAtTime(920, t + 0.52);
    osc.frequency.setValueAtTime(670, t + 0.78);
    osc.connect(lp).connect(g).connect(this.getOutputNode(ctx));
    osc.start(t);
    osc.stop(t + 1.1);
  }

  /** Crisp double water-bottle spray mist squirt ("psshht! psshht!") for Kandy gently correcting Milo! */
  private synthWaterSpray(ctx: AudioContext, t: number): void {
    const bursts = [0, 0.34];
    for (const offset of bursts) {
      const bt = t + offset;
      // Trigger squeeze plastic click
      this.synthPop(ctx, bt, 680, 420, 0.03, 0.08);
      if (this.noiseBuffer) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.setValueAtTime(4200, bt + 0.02);
        hp.frequency.exponentialRampToValueAtTime(2600, bt + 0.24);
        hp.Q.value = 1.2;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, bt + 0.015);
        g.gain.linearRampToValueAtTime(0.28 * this.masterGain, bt + 0.045);
        g.gain.exponentialRampToValueAtTime(0.0001, bt + 0.26);
        src.connect(hp).connect(g).connect(this.getOutputNode(ctx));
        src.start(bt + 0.015);
        src.stop(bt + 0.28);
      }
    }
  }

  /** Fast spinning cardboard tube whir + fluttering paper unspool/rip for Raja's Bathroom TP prank! */
  private synthTpUnravel(ctx: AudioContext, t: number): void {
    // Rapid wooden/cardboard roller spin clicks
    for (let i = 0; i < 6; i++) {
      this.synthPop(ctx, t + i * 0.11, 310 + (i % 2) * 55, 190, 0.045, 0.075);
    }
    if (this.noiseBuffer) {
      const rustle = ctx.createBufferSource();
      rustle.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(3200, t);
      bp.frequency.linearRampToValueAtTime(4600, t + 0.45);
      bp.frequency.linearRampToValueAtTime(2800, t + 0.82);
      bp.Q.value = 1.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.2 * this.masterGain, t + 0.08);
      g.gain.setValueAtTime(0.18 * this.masterGain, t + 0.62);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.88);
      rustle.connect(bp).connect(g).connect(this.getOutputNode(ctx));
      rustle.start(t);
      rustle.stop(t + 0.92);
    }
  }

  /** Classic excited cat "ek-ek-ek-ek!" prey/laser chatter burst! */
  private synthCatChatter(ctx: AudioContext, t: number): void {
    const chirps = [0, 0.095, 0.19, 0.295];
    for (let i = 0; i < chirps.length; i++) {
      const ct = t + chirps[i];
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      const base = 680 + (i % 2) * 95;
      osc.frequency.setValueAtTime(base, ct);
      osc.frequency.exponentialRampToValueAtTime(base * 1.42, ct + 0.032);
      osc.frequency.exponentialRampToValueAtTime(base * 0.82, ct + 0.068);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, ct);
      g.gain.linearRampToValueAtTime(0.16 * this.masterGain, ct + 0.014);
      g.gain.exponentialRampToValueAtTime(0.0001, ct + 0.072);
      osc.connect(g).connect(this.getOutputNode(ctx));
      osc.start(ct);
      osc.stop(ct + 0.078);
    }
  }

  /** Ethereal shimmering fairy-tale Magic Mirror harp & crystal sparkle chime! */
  private synthMirrorMagic(ctx: AudioContext, t: number): void {
    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
    for (let i = 0; i < notes.length; i++) {
      const nt = t + i * 0.085;
      const osc = ctx.createOscillator();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(notes[i], nt);
      osc.frequency.exponentialRampToValueAtTime(notes[i] * 1.015, nt + 0.55);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, nt);
      g.gain.linearRampToValueAtTime(0.14 * this.masterGain, nt + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, nt + 0.68);
      osc.connect(g).connect(this.getOutputNode(ctx));
      osc.start(nt);
      osc.stop(nt + 0.72);
    }
  }

  /** Smooth electro-hydraulic convertible roof pump whirr + crisp header latch click for BMW 335i E93! */
  private synthCarRoofMotor(ctx: AudioContext, t: number): void {
    // Initial soft unlock click
    this.synthPop(ctx, t, 460, 210, 0.045, 0.14);

    // Smooth dual-harmonic electro-hydraulic servo whirr (~3.6s gentle hum)
    const hum = ctx.createOscillator();
    hum.type = 'sawtooth';
    hum.frequency.setValueAtTime(165, t + 0.05);
    hum.frequency.linearRampToValueAtTime(215, t + 0.9);
    hum.frequency.linearRampToValueAtTime(192, t + 2.4);
    hum.frequency.linearRampToValueAtTime(155, t + 3.5);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(480, t);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t + 0.04);
    g.gain.linearRampToValueAtTime(0.075 * this.masterGain, t + 0.25);
    g.gain.setValueAtTime(0.07 * this.masterGain, t + 3.15);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3.6);

    hum.connect(lp).connect(g).connect(this.getOutputNode(ctx));
    hum.start(t + 0.04);
    hum.stop(t + 3.65);

    // Final crisp BMW roof confirmation latch click & soft chime
    this.synthPop(ctx, t + 3.65, 520, 260, 0.055, 0.18);
  }

  /** Crisp 8-bit retro arcade joystick/button action blip. */
  private synthArcadeBeep(ctx: AudioContext, t: number): void {
    const notes = [440, 660, 587.33];
    for (let i = 0; i < notes.length; i++) {
      const nt = t + i * 0.055;
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(notes[i], nt);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, nt);
      g.gain.linearRampToValueAtTime(0.07 * this.masterGain, nt + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, nt + 0.048);
      osc.connect(g).connect(this.getOutputNode(ctx));
      osc.start(nt);
      osc.stop(nt + 0.052);
    }
  }

  /** Joyful 8-bit New High Score ascending chiptune fanfare! */
  private synthArcadeCheer(ctx: AudioContext, t: number): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    for (let i = 0; i < notes.length; i++) {
      const nt = t + i * 0.08;
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(notes[i], nt);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, nt);
      g.gain.linearRampToValueAtTime(0.095 * this.masterGain, nt + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, nt + (i === notes.length - 1 ? 0.34 : 0.11));
      osc.connect(g).connect(this.getOutputNode(ctx));
      osc.start(nt);
      osc.stop(nt + (i === notes.length - 1 ? 0.36 : 0.12));
    }
  }

  /** Comedic retro descending Game Over womp-womp-womp! */
  private synthArcadeMoan(ctx: AudioContext, t: number): void {
    const notes = [392.0, 369.99, 349.23, 293.66];
    for (let i = 0; i < notes.length; i++) {
      const nt = t + i * 0.13;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(notes[i], nt);
      if (i === notes.length - 1) {
        osc.frequency.exponentialRampToValueAtTime(220, nt + 0.34);
      }
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(900, nt);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, nt);
      g.gain.linearRampToValueAtTime(0.08 * this.masterGain, nt + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, nt + (i === notes.length - 1 ? 0.38 : 0.12));
      osc.connect(lp).connect(g).connect(this.getOutputNode(ctx));
      osc.start(nt);
      osc.stop(nt + (i === notes.length - 1 ? 0.4 : 0.13));
    }
  }

  /** Soft papery book page-flip rustle! */
  private synthBookPageFlip(ctx: AudioContext, t: number): void {
    if (!this.noiseBuffer) return;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1600, t);
    bp.frequency.exponentialRampToValueAtTime(3200, t + 0.09);
    bp.Q.setValueAtTime(2.2, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.09 * this.masterGain, t + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    noise.connect(bp).connect(g).connect(this.getOutputNode(ctx));
    noise.start(t);
    noise.stop(t + 0.13);
  }

  /** Crisp dry cereal flakes tumbling out of cardboard box into a ceramic bowl. */
  private synthCerealPour(ctx: AudioContext, t: number): void {
    if (!this.noiseBuffer) return;
    for (let i = 0; i < 6; i++) {
      const nt = t + i * 0.065;
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(2400 + (i % 3) * 420, nt);
      bp.Q.setValueAtTime(3.0, nt);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, nt);
      g.gain.linearRampToValueAtTime(0.08 * this.masterGain, nt + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, nt + 0.06);
      noise.connect(bp).connect(g).connect(this.getOutputNode(ctx));
      noise.start(nt);
      noise.stop(nt + 0.065);
    }
  }

  /** Smooth bubbling cold milk pouring from jug onto cereal. */
  private synthLiquidPour(ctx: AudioContext, t: number): void {
    if (!this.noiseBuffer) return;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(650, t);
    bp.frequency.exponentialRampToValueAtTime(1450, t + 0.55);
    bp.Q.setValueAtTime(2.6, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.095 * this.masterGain, t + 0.08);
    g.gain.setValueAtTime(0.085 * this.masterGain, t + 0.42);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.62);
    noise.connect(bp).connect(g).connect(this.getOutputNode(ctx));
    noise.start(t);
    noise.stop(t + 0.65);
  }

  /** Warm sizzling sausages & eggs in a hot frying pan on the hob! */
  private synthPanSizzle(ctx: AudioContext, t: number): void {
    if (!this.noiseBuffer) return;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(3100, t);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(7600, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.085 * this.masterGain, t + 0.14);
    g.gain.setValueAtTime(0.075 * this.masterGain, t + 0.95);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.25);
    noise.connect(hp).connect(lp).connect(g).connect(this.getOutputNode(ctx));
    noise.start(t);
    noise.stop(t + 1.3);
  }

  /** Crisp silver spoon / knife-and-fork clink against a ceramic bowl or plate. */
  private synthCutleryClink(ctx: AudioContext, t: number): void {
    for (const [offset, freq] of [
      [0, 2650],
      [0.065, 3180],
    ] as const) {
      const nt = t + offset;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, nt);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, nt);
      g.gain.linearRampToValueAtTime(0.065 * this.masterGain, nt + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, nt + 0.12);
      osc.connect(g).connect(this.getOutputNode(ctx));
      osc.start(nt);
      osc.stop(nt + 0.13);
    }
  }

  /** Soapy dish scrubbing swish & ceramic rinse in the Kitchen Sink. */
  private synthDishWash(ctx: AudioContext, t: number): void {
    if (!this.noiseBuffer) return;
    for (let i = 0; i < 3; i++) {
      const nt = t + i * 0.24;
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1100 + i * 260, nt);
      bp.frequency.exponentialRampToValueAtTime(1850, nt + 0.18);
      bp.Q.setValueAtTime(1.8, nt);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, nt);
      g.gain.linearRampToValueAtTime(0.09 * this.masterGain, nt + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, nt + 0.21);
      noise.connect(bp).connect(g).connect(this.getOutputNode(ctx));
      noise.start(nt);
      noise.stop(nt + 0.22);
    }
    this.synthCutleryClink(ctx, t + 0.42);
  }

  /** Realistic soft double throat-cough burst for Kandy's occasional cough micro-idle. */
  private synthCough(ctx: AudioContext, t: number): void {
    if (!this.noiseBuffer) return;
    for (const offset of [0, 0.34]) {
      const nt = t + offset;
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(520, nt);
      bp.frequency.exponentialRampToValueAtTime(240, nt + 0.14);
      bp.Q.setValueAtTime(2.2, nt);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, nt);
      g.gain.linearRampToValueAtTime(0.11 * this.masterGain, nt + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, nt + 0.16);
      noise.connect(bp).connect(g).connect(this.getOutputNode(ctx));
      noise.start(nt);
      noise.stop(nt + 0.18);
    }
  }

  /** Crisp soft TV remote button click / channel zap chirp. */
  private synthTvClick(ctx: AudioContext, t: number): void {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(980, t);
    osc.frequency.exponentialRampToValueAtTime(1420, t + 0.045);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.055 * this.masterGain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
    osc.connect(g).connect(this.getOutputNode(ctx));
    osc.start(t);
    osc.stop(t + 0.06);
  }

  /** Playful Sims brisk spin-change cloth whoosh + bright sparkling chime chord! */
  private synthClothesWhoosh(ctx: AudioContext, t: number): void {
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(620, t);
      bp.frequency.exponentialRampToValueAtTime(2200, t + 0.24);
      bp.Q.setValueAtTime(1.4, t);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(0.095 * this.masterGain, t + 0.07);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
      noise.connect(bp).connect(ng).connect(this.getOutputNode(ctx));
      noise.start(t);
      noise.stop(t + 0.36);
    }
    const notes = [587.33, 739.99, 880, 1174.66];
    notes.forEach((freq, idx) => {
      const nt = t + 0.09 + idx * 0.055;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, nt);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, nt);
      g.gain.linearRampToValueAtTime(0.042 * this.masterGain, nt + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, nt + 0.26);
      osc.connect(g).connect(this.getOutputNode(ctx));
      osc.start(nt);
      osc.stop(nt + 0.28);
    });
  }

  /** Soft billowing fresh duvet sheet flutter (`bed_sheet_billow`). */
  private synthBedSheetBillow(ctx: AudioContext, t: number): void {
    if (!this.noiseBuffer) return;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(340, t);
    lp.frequency.exponentialRampToValueAtTime(920, t + 0.18);
    lp.frequency.exponentialRampToValueAtTime(280, t + 0.44);
    lp.Q.setValueAtTime(1.1, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.12 * this.masterGain, t + 0.1);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.46);
    noise.connect(lp).connect(g).connect(this.getOutputNode(ctx));
    noise.start(t);
    noise.stop(t + 0.48);
  }

  /** Front-loading washing machine latch click + cheerful 2-beep start & gentle drum hum (`washer_start`). */
  private synthWasherStart(ctx: AudioContext, t: number): void {
    const beeps = [784, 1046.5];
    beeps.forEach((freq, i) => {
      const bt = t + i * 0.09;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, bt);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, bt);
      g.gain.linearRampToValueAtTime(0.06 * this.masterGain, bt + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, bt + 0.12);
      osc.connect(g).connect(this.getOutputNode(ctx));
      osc.start(bt);
      osc.stop(bt + 0.14);
    });
    const hum = ctx.createOscillator();
    hum.type = 'triangle';
    hum.frequency.setValueAtTime(92, t + 0.18);
    hum.frequency.linearRampToValueAtTime(128, t + 0.72);
    const hg = ctx.createGain();
    hg.gain.setValueAtTime(0.0001, t + 0.18);
    hg.gain.linearRampToValueAtTime(0.045 * this.masterGain, t + 0.34);
    hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.76);
    hum.connect(hg).connect(this.getOutputNode(ctx));
    hum.start(t + 0.18);
    hum.stop(t + 0.78);
  }

  /** Classic Samsung-style cheerful washing-machine cycle-complete melody (`washer_chime`). */
  private synthWasherChime(ctx: AudioContext, t: number): void {
    const notes = [659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((freq, i) => {
      const nt = t + i * 0.11;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, nt);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, nt);
      g.gain.linearRampToValueAtTime(0.058 * this.masterGain, nt + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, nt + 0.28);
      osc.connect(g).connect(this.getOutputNode(ctx));
      osc.start(nt);
      osc.stop(nt + 0.3);
    });
  }

  /** Crisp rhythmic soft-bristle toothbrushing strokes (`brush_teeth`). */
  private synthBrushTeeth(ctx: AudioContext, t: number): void {
    if (!this.noiseBuffer) return;
    for (let i = 0; i < 4; i++) {
      const bt = t + i * 0.14;
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(i % 2 === 0 ? 2200 : 2800, bt);
      bp.Q.setValueAtTime(2.6, bt);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, bt);
      g.gain.linearRampToValueAtTime(0.065 * this.masterGain, bt + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, bt + 0.11);
      noise.connect(bp).connect(g).connect(this.getOutputNode(ctx));
      noise.start(bt);
      noise.stop(bt + 0.12);
    }
  }

  /** Bright refreshing water splash on cheeks (`face_splash`). */
  private synthFaceSplash(ctx: AudioContext, t: number): void {
    if (!this.noiseBuffer) return;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, t);
    bp.frequency.exponentialRampToValueAtTime(620, t + 0.32);
    bp.Q.setValueAtTime(1.2, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.11 * this.masterGain, t + 0.035);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    noise.connect(bp).connect(g).connect(this.getOutputNode(ctx));
    noise.start(t);
    noise.stop(t + 0.36);
  }

  /** Warm soft-filtered over-bath shower spray rush (`shower_spray`). */
  private synthShowerSpray(ctx: AudioContext, t: number): void {
    if (!this.noiseBuffer) return;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1650, t);
    bp.Q.setValueAtTime(0.65, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.075 * this.masterGain, t + 0.25);
    g.gain.setValueAtTime(0.072 * this.masterGain, t + 1.5);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.1);
    noise.connect(bp).connect(g).connect(this.getOutputNode(ctx));
    noise.start(t);
    noise.stop(t + 2.15);
  }

  /** Crisp cast-iron dumbbell / kettlebell rack clink (`gym_weights_clink`). */
  private synthGymWeightsClink(ctx: AudioContext, t: number): void {
    const freqs = [410, 625, 1180];
    freqs.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.86, t + 0.16);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime((0.065 / (i + 1)) * this.masterGain, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      osc.connect(g).connect(this.getOutputNode(ctx));
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  /** Short rhythmic athletic workout exhale puff (`gym_exhale`). */
  private synthGymExhale(ctx: AudioContext, t: number): void {
    if (!this.noiseBuffer) return;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(920, t);
    bp.frequency.exponentialRampToValueAtTime(480, t + 0.24);
    bp.Q.setValueAtTime(1.4, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.065 * this.masterGain, t + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
    noise.connect(bp).connect(g).connect(this.getOutputNode(ctx));
    noise.start(t);
    noise.stop(t + 0.28);
  }

  /** Bright twin-tone smartphone SMS notification ping (`phone_text_chime`). */
  private synthPhoneTextChime(ctx: AudioContext, t: number): void {
    const notes: Array<{ freq: number; offset: number; dur: number }> = [
      { freq: 1046.5, offset: 0, dur: 0.14 },
      { freq: 1396.9, offset: 0.11, dur: 0.22 },
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(n.freq, t + n.offset);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + n.offset);
      g.gain.linearRampToValueAtTime(0.08 * this.masterGain, t + n.offset + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + n.offset + n.dur);
      osc.connect(g).connect(this.getOutputNode(ctx));
      osc.start(t + n.offset);
      osc.stop(t + n.offset + n.dur + 0.02);
    }
  }

  /** Warm hollow cardboard parcel thump + subtle packing-tape crinkle (`parcel_set_down`). */
  private synthParcelSetDown(ctx: AudioContext, t: number): void {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(148, t);
    osc.frequency.exponentialRampToValueAtTime(64, t + 0.13);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.11 * this.masterGain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(g).connect(this.getOutputNode(ctx));
    osc.start(t);
    osc.stop(t + 0.18);

    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1950, t);
      bp.Q.setValueAtTime(1.8, t);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.0001, t);
      ng.gain.linearRampToValueAtTime(0.04 * this.masterGain, t + 0.015);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
      noise.connect(bp).connect(ng).connect(this.getOutputNode(ctx));
      noise.start(t);
      noise.stop(t + 0.13);
    }
  }
}
