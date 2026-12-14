import { describe, expect, it } from 'vitest';
import {
  REPLAY_SAMPLE_HZ,
  REPLAY_WINDOW_SEC,
  ReplayRecorder,
  type ReplayAgentSnapshot,
  type ReplayFrame,
  type ReplayVfxSnapshot,
} from '../src/sim/ReplayRecorder';
import { NavGrid } from '../src/sim/NavGrid';
import { TabletopPropManager } from '../src/sim/TabletopPropManager';
import { WorldRegistry } from '../src/sim/WorldRegistry';

function makeAgentSnap(
  id: ReplayAgentSnapshot['id'],
  x: number,
  yaw = 0,
  statusLabel = 'Idle'
): ReplayAgentSnapshot {
  return {
    id,
    visible: id !== 'ginger',
    floor: 0,
    position: { x, y: 0, z: 3 },
    yaw,
    state: 'walking',
    speed: 1.2,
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
    statusLabel,
  };
}

function makeVfx(mirrorLacy = 0, tpMess = 0): ReplayVfxSnapshot {
  return {
    frontDoorOpen: false,
    backDoorOpen: false,
    catFlapDir: 0,
    cabinetMjolnirVisible: true,
    counterKettleVisible: true,
    miloUnderBlanketMound: false,
    bathTapActive: false,
    kitchenTapActive: false,
    toiletPeeActive: false,
    tpMessAmount: tpMess,
    tpMessFluttering: false,
    redLaserActive: false,
    magicMirrorGlow: mirrorLacy > 0 ? 1 : 0,
    magicMirrorLacyOpacity: mirrorLacy,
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
  };
}

function makeFrame(timeSec: number, kandyX: number, yaw = 0, lacy = 0): ReplayFrame {
  return {
    timeSec,
    agents: {
      kandy: makeAgentSnap('kandy', kandyX, yaw, `At x=${kandyX.toFixed(1)}`),
      rani: makeAgentSnap('rani', 8, 0),
      raja: makeAgentSnap('raja', 7, 0),
      billie: makeAgentSnap('billie', 4, 0),
      milo: makeAgentSnap('milo', 9, 0),
      ginger: makeAgentSnap('ginger', -1, 0),
    },
    bubbles:
      timeSec >= 10 && timeSec <= 13
        ? [
            {
              speakerId: 'rani',
              speakerName: '👑 Queen Rani',
              accentColor: '#9d174d',
              text: 'Mirror, mirror on my bathroom wall!',
            },
          ]
        : [],
    sleepBubbles: [],
    props: [{ id: 'coffee_table_mug', status: 'falling', fallProgress: Math.min(1, timeSec / 10) }],
    vfx: makeVfx(lacy, Math.min(1, timeSec / 20)),
  };
}

describe('V2.20 60-Second 3D DVR Instant Replay & Clickable Conversation Log', () => {
  it('prunes recorded frames and clickable chat log strictly to the rolling 60-second window', () => {
    const rec = new ReplayRecorder(REPLAY_WINDOW_SEC, REPLAY_SAMPLE_HZ);

    // Simulate 75 full seconds at 30fps (2250 ticks) with dialogue lines at t=5s and t=45s
    for (let i = 0; i < 2250; i++) {
      const dt = 1 / 30;
      rec.record(dt, (t) => makeFrame(t, 5 + t * 0.1));
      if (i === 150) {
        rec.logSpeech('kandy', '👓 Kandy', '#d97706', 'Old line from 70s ago');
      }
      if (i === 1350) {
        rec.logSpeech('rani', '👑 Queen Rani', '#9d174d', 'Recent line inside 60s window!');
      }
    }

    const bounds = rec.getTimeBounds();
    expect(bounds.maxSec).toBeCloseTo(75, 0);
    expect(bounds.durationSec).toBeGreaterThanOrEqual(59.5);
    expect(bounds.durationSec).toBeLessThanOrEqual(60.5);
    expect(rec.frameCount).toBeLessThanOrEqual(REPLAY_WINDOW_SEC * REPLAY_SAMPLE_HZ + 4);

    // Old 70s-ago chat line was evicted; recent 45s line remains clickable!
    const log = rec.getChatLog();
    expect(log.some((e) => e.text.includes('Old line'))).toBe(false);
    expect(log.some((e) => e.text.includes('Recent line'))).toBe(true);
  });

  it('smoothly interpolates positions, shortest-arc yaw, VFX fades, and falling props when scrubbing', () => {
    const rec = new ReplayRecorder(60, 10); // 0.1s sample interval
    rec.record(0, (t) => makeFrame(t, 2.0, Math.PI - 0.1, 0.0));
    rec.record(0.1, (t) => makeFrame(t, 4.0, -Math.PI + 0.1, 1.0));

    // Midpoint sample at t = 0.05s should smoothly interpolate x=3.0, shortest-arc yaw ≈ ±π, lacy=0.5!
    const mid = rec.sampleAt(0.05)!;
    expect(mid).not.toBeNull();
    expect(mid.agents.kandy.position.x).toBeCloseTo(3.0, 2);
    expect(Math.abs(Math.abs(mid.agents.kandy.yaw) - Math.PI)).toBeLessThan(0.05);
    expect(mid.vfx.magicMirrorLacyOpacity).toBeCloseTo(0.5, 2);
  });

  it('deduplicates rapid identical speech log entries and restores TabletopPropManager live positions cleanly after replay', () => {
    const rec = new ReplayRecorder(60, 15);
    rec.record(0.1, (t) => makeFrame(t, 5));
    rec.logSpeech('magic_mirror', '🪞 Magic Mirror', '#7e22ce', 'Lacey is the prettiest of ALL!');
    rec.logSpeech('magic_mirror', '🪞 Magic Mirror', '#7e22ce', 'Lacey is the prettiest of ALL!');
    expect(rec.getChatLog().length).toBe(1);

    // Verify TabletopPropManager.applyReplaySnapshots is purely visual and never mutates live status!
    const grid = new NavGrid();
    const world = new WorldRegistry(grid, true);
    const props = new TabletopPropManager(false);
    props.update(0, world);

    const before = props.getReplaySnapshots();
    const mug = props.getById('coffee_table_mug')!;
    const restPos = { ...mug.mesh.position };

    // Knock mug in live sim, then apply historical 'on_surface' replay snapshot
    props.knockProp('coffee_table_mug', 'raja');
    for (let i = 0; i < 30; i++) props.update(0.05, world);
    expect(mug.status).toBe('knocked');
    const knockedPos = { ...mug.mesh.position };

    props.applyReplaySnapshots(before, world);
    // Live status MUST remain 'knocked' while mesh visually rewound to rest position!
    expect(mug.status).toBe('knocked');
    expect(mug.mesh.position.y).toBeCloseTo(restPos.y, 2);

    // Exiting replay (`update(0, world)`) snaps mesh right back to live knocked spot!
    props.update(0, world);
    expect(mug.mesh.position.y).toBeCloseTo(knockedPos.y, 2);

    rec.clear();
    expect(rec.frameCount).toBe(0);
    expect(rec.getChatLog().length).toBe(0);
  });
});
