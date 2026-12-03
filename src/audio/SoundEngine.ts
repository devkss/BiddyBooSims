/**
 * Lightweight procedural Web Audio API sound effect engine for BiddyBooSims.
 * Generates zero-asset, instant-playback stylized Foley & pet vocalizations:
 * - Distinct cat meows (Queen Rani, Raja, Billie) & gentle cat purrs
 * - Milo's cheerful Yorkie bark & EXTRA-LOUD angry guard bark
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
  | 'super_land';

const MIN_INTERVAL_MS: Partial<Record<SoundEffectId, number>> = {
  meow_rani: 650,
  meow_raja: 650,
  meow_billie: 650,
  purr: 2200,
  bark_milo: 450,
  bark_milo_angry: 420,
  startle_yelp: 600,
  smoke_exhale: 1500,
  prop_knock: 300,
};

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private masterGain = 0.72;
  private lastPlayedAt = new Map<SoundEffectId, number>();
  private listeners: Array<(id: SoundEffectId) => void> = [];

  get isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (!this.muted) {
      this.unlock();
    }
    return this.muted;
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
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {
        // Ignore browser autoplay rejection before gesture
      });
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
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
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
    }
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

    osc.connect(formant).connect(gain).connect(ctx.destination);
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
    noise.connect(filter).connect(env).connect(ctx.destination);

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

      osc.connect(filter).connect(g).connect(ctx.destination);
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
        n.connect(nf).connect(ng).connect(ctx.destination);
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

      growl.connect(gFilter).connect(gGain).connect(ctx.destination);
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

    osc.connect(g).connect(ctx.destination);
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
    click.connect(hp).connect(cg).connect(ctx.destination);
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
    flame.connect(bp).connect(fg).connect(ctx.destination);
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
    src.connect(bp).connect(g).connect(ctx.destination);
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
      steam.connect(bp).connect(g).connect(ctx.destination);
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
    clink.connect(cg).connect(ctx.destination);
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
      osc.connect(g).connect(ctx.destination);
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
      creak.connect(lp).connect(g).connect(ctx.destination);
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
      osc.connect(g).connect(ctx.destination);
      osc.start(t + n.dt);
      osc.stop(t + n.dt + n.dur + 0.02);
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
    src.connect(bp).connect(g).connect(ctx.destination);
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
    sparkle.connect(g).connect(ctx.destination);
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
      osc.connect(g).connect(ctx.destination);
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
      hiss.connect(hp).connect(hg).connect(ctx.destination);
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
    osc.connect(g).connect(ctx.destination);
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
      osc.connect(g).connect(ctx.destination);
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
      crack.connect(crackFilter).connect(cg).connect(ctx.destination);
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
      rumble.connect(lp).connect(rg).connect(ctx.destination);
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
        zap.connect(hp).connect(zg).connect(ctx.destination);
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
    sub.connect(sg).connect(ctx.destination);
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
      osc.connect(g).connect(ctx.destination);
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
      osc.connect(g).connect(ctx.destination);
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
      osc.connect(g).connect(ctx.destination);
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
      pad.connect(g).connect(ctx.destination);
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
      osc.connect(g).connect(ctx.destination);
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
      osc.connect(g).connect(ctx.destination);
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
    osc.connect(g).connect(ctx.destination);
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
      zap.connect(bp).connect(ng).connect(ctx.destination);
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
      src.connect(bp).connect(g).connect(ctx.destination);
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
    osc.connect(g).connect(ctx.destination);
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
    base.connect(lp).connect(g).connect(ctx.destination);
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
      osc.connect(pg).connect(ctx.destination);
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
    osc.connect(g).connect(ctx.destination);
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
    osc.connect(g).connect(ctx.destination);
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
      osc.connect(lp).connect(g).connect(ctx.destination);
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
      osc.connect(g).connect(ctx.destination);
      osc.start(s);
      osc.stop(s + 0.38);
    });
  }
}
