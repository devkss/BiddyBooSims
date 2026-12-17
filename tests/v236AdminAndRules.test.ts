import { describe, expect, it } from 'vitest';
import {
  ADMIN_PASSCODE_SHA256,
  ADMIN_SESSION_KEY,
  isAdminSessionUnlocked,
  setAdminSessionUnlocked,
  sha256Hex,
  verifyAdminPasscode,
} from '../src/config/adminAuth';
import {
  CHARACTER_RULES_DATA,
  MASTER_MATRIX_ROWS,
  PRIORITY_LADDER,
  SHARED_OBJECT_RULES,
  type PriorityTierKey,
} from '../src/data/priorityRulesData';

function createMockStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe('V2.36 Admin password gate & session persistence', () => {
  it('verifies the configured passcode case-insensitively and rejects old/bad inputs', async () => {
    expect(await sha256Hex('biddyboos1782')).toBe(ADMIN_PASSCODE_SHA256);
    expect(await verifyAdminPasscode('biddyboos1782')).toBe(true);
    expect(await verifyAdminPasscode('  BiddyBoos1782  ')).toBe(true);
    expect(await verifyAdminPasscode('BIDDYBOOS1782')).toBe(true);
    expect(await verifyAdminPasscode('biddyboo')).toBe(false);
    expect(await verifyAdminPasscode('wrongpass')).toBe(false);
    expect(await verifyAdminPasscode('')).toBe(false);
    expect(await verifyAdminPasscode('   ')).toBe(false);
  });

  it('persists and clears admin unlock state cleanly in Storage', () => {
    const store = createMockStorage();
    expect(isAdminSessionUnlocked(store)).toBe(false);

    setAdminSessionUnlocked(true, store);
    expect(store.getItem(ADMIN_SESSION_KEY)).toBe('1');
    expect(isAdminSessionUnlocked(store)).toBe(true);

    setAdminSessionUnlocked(false, store);
    expect(store.getItem(ADMIN_SESSION_KEY)).toBeNull();
    expect(isAdminSessionUnlocked(store)).toBe(false);
  });
});

describe('V2.36 Priority & Interruption Rules reference data', () => {
  const validTiers = new Set<PriorityTierKey>([
    'tier-lock',
    'tier-scene',
    'tier-manual',
    'tier-routine',
    'tier-ambient',
  ]);

  it('defines the 6-tier priority ladder from Tier 0 to Tier 5', () => {
    expect(PRIORITY_LADDER).toHaveLength(6);
    expect(PRIORITY_LADDER[0].tier).toBe('Tier 0');
    expect(PRIORITY_LADDER[5].tier).toBe('Tier 5');
  });

  it('covers all 6 cast members with populated behavior rules and future SIM knobs', () => {
    const ids = CHARACTER_RULES_DATA.map((c) => c.id);
    expect(ids).toEqual(['kandy', 'rani', 'raja', 'billie', 'milo', 'ginger']);

    for (const group of CHARACTER_RULES_DATA) {
      expect(group.rules.length).toBeGreaterThanOrEqual(2);
      for (const rule of group.rules) {
        expect(validTiers.has(rule.tierKey)).toBe(true);
        expect(rule.frequency.trim().length).toBeGreaterThan(0);
        expect(rule.duration.trim().length).toBeGreaterThan(0);
        expect(rule.interruptedBy.trim().length).toBeGreaterThan(0);
        expect(rule.blocksOrTriggers.trim().length).toBeGreaterThan(0);
        expect(rule.simKnobs.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('documents all 11 contending/shared household objects and all 32 master matrix rows', () => {
    expect(SHARED_OBJECT_RULES).toHaveLength(11);
    for (const obj of SHARED_OBJECT_RULES) {
      expect(obj.objectName.trim().length).toBeGreaterThan(0);
      expect(obj.conflictGuard.trim().length).toBeGreaterThan(0);
    }

    expect(MASTER_MATRIX_ROWS).toHaveLength(32);
    for (const row of MASTER_MATRIX_ROWS) {
      expect(validTiers.has(row.tierKey)).toBe(true);
      expect(row.behavior.trim().length).toBeGreaterThan(0);
      expect(row.sharedObject.trim().length).toBeGreaterThan(0);
    }
  });
});
