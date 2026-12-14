import { describe, expect, it, vi } from 'vitest';
import { STAIRCASE } from '../src/config/houseLayout';
import { AgentLeaseManager, LOCK_PRIORITY } from '../src/sim/AgentLeaseManager';
import { CharacterAgent } from '../src/sim/CharacterAgent';

function createAgent(id: 'kandy' | 'rani' | 'raja' | 'billie' | 'milo'): CharacterAgent {
  return new CharacterAgent({
    id,
    displayName: id,
    species: id === 'kandy' ? 'human' : id === 'milo' ? 'dog' : 'cat',
    startTile: { floor: 0, x: 16, z: 6 },
    maxSpeed: 1.75,
    radius: id === 'kandy' ? 0.24 : 0.16,
    energyLevel: 'normal',
  });
}

describe('Track 3 (V2.48) — AgentLeaseManager, Stair-Safe Teardowns, Replay, Storage & Guide', () => {
  it('AgentLeaseManager enforces owner-scoped no-op release, priority-gated preemption, and re-entrant onPreempt safety', () => {
    const leases = new AgentLeaseManager();
    const milo = createAgent('milo');

    const tugPreempt = vi.fn(() => {
      // Simulate a routine teardown calling release() inside onPreempt — must NOT release the incoming owner!
      leases.release(milo, 'tug_of_war');
      milo.carriedItem = 'none';
    });

    // 1. Grant initial lease & idempotent re-acquire by same owner
    expect(
      leases.tryAcquire(milo, {
        ownerId: 'tug_of_war',
        priority: LOCK_PRIORITY.casual,
        onPreempt: tugPreempt,
      })
    ).toBe(true);
    expect(milo.inScriptOverride).toBe(true);
    expect(leases.isOwnedBy(milo, 'tug_of_war')).toBe(true);
    expect(leases.getOwner(milo)).toBe('tug_of_war');

    expect(
      leases.tryAcquire(milo, {
        ownerId: 'tug_of_war',
        priority: LOCK_PRIORITY.casual,
        onPreempt: tugPreempt,
      })
    ).toBe(true);
    expect(tugPreempt).not.toHaveBeenCalled();

    // 2. Foreign owner release is a strict no-op (never steals or clears carriedItem / inScriptOverride!)
    milo.carriedItem = 'milo_tug_rope';
    expect(leases.release(milo, 'milo_guard')).toBe(false);
    expect(milo.inScriptOverride).toBe(true);
    expect(milo.carriedItem).toBe('milo_tug_rope');
    expect(leases.getOwner(milo)).toBe('tug_of_war');

    // 3. Competing owner with allowPreempt=false (default) is rejected even at higher priority
    expect(
      leases.tryAcquire(milo, {
        ownerId: 'bowl_guard',
        priority: LOCK_PRIORITY.guard,
      })
    ).toBe(false);
    expect(tugPreempt).not.toHaveBeenCalled();

    // 4. Equal/lower priority with allowPreempt=true is rejected
    expect(
      leases.tryAcquire(milo, {
        ownerId: 'belly_roll',
        priority: LOCK_PRIORITY.casual,
        allowPreempt: true,
      })
    ).toBe(false);

    // 5. Higher priority with allowPreempt=true fires onPreempt once and cleanly transfers ownership
    expect(
      leases.tryAcquire(milo, {
        ownerId: 'ginger_raid',
        priority: LOCK_PRIORITY.emergency,
        allowPreempt: true,
      })
    ).toBe(true);
    expect(tugPreempt).toHaveBeenCalledTimes(1);
    expect(leases.getOwner(milo)).toBe('ginger_raid');
    expect(milo.inScriptOverride).toBe(true);

    // 6. Matching owner releases cleanly
    expect(leases.release(milo, 'ginger_raid')).toBe(true);
    expect(leases.hasLease(milo)).toBe(false);
    expect(milo.inScriptOverride).toBe(false);
  });

  it('CharacterAgent.releaseScriptSafely() preserves mid-staircase climbing while cleanly stopping grounded walkers', () => {
    const kandy = createAgent('kandy');
    const stairWp = STAIRCASE.climbWaypoints[2];
    kandy.inScriptOverride = true;
    kandy.state = 'climbing_up';
    kandy.position = { ...stairWp };
    kandy.path = STAIRCASE.climbWaypoints.slice(2).map((pos) => ({
      pos: { ...pos },
      floor: 0 as const,
      isStairStep: true,
      stairDirection: 'up' as const,
    }));
    kandy.waypointIndex = 0;
    kandy.speed = 1.1;

    expect(kandy.onStairs).toBe(true);
    kandy.releaseScriptSafely();
    expect(kandy.inScriptOverride).toBe(false);
    expect(kandy.onStairs).toBe(true);
    expect(kandy.state).toBe('climbing_up');
    expect(kandy.path.length).toBeGreaterThan(0);
    expect(kandy.position.y).toBeCloseTo(stairWp.y, 4);

    // Grounded walking agent IS cleanly stopped and idled
    const raja = createAgent('raja');
    raja.inScriptOverride = true;
    raja.state = 'walking';
    raja.speed = 1.6;
    raja.path = [{ pos: { x: 8, y: 0, z: 4 }, floor: 0, isStairStep: false }];
    raja.waypointIndex = 0;
    raja.releaseScriptSafely();
    expect(raja.inScriptOverride).toBe(false);
    expect(raja.state).toBe('idle');
    expect(raja.speed).toBe(0);
    expect(raja.path.length).toBe(0);
  });
});
