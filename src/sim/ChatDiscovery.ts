import type { DialogueActivity, DialogueRoom } from '../dialogue/types';
import type { CharacterAgent } from './CharacterAgent';

/**
 * Discovers all valid co-located conversation speaker groups among eligible indoor
 * actors (residents + Phase 3 human visitors):
 * - 3-cat Kitchen Conspiracy when Rani, Raja, and Billie are all in the Kitchen together.
 * - 3-way human group discovery whenever 3+ humans are in the same room within `maxDist`
 *   pairwise (ordering Kandy first when present so topic packs match cleanly).
 * - Every co-located pair within `maxDist` in the same room (ordering Kandy first if present).
 */
export function discoverChatCandidates(
  indoorFree: readonly CharacterAgent[],
  maxDist = 4.8
): string[][] {
  const byRoom = new Map<string, CharacterAgent[]>();
  for (const agent of indoorFree) {
    const list = byRoom.get(agent.currentRoom) ?? [];
    list.push(agent);
    byRoom.set(agent.currentRoom, list);
  }

  const candidateGroups: string[][] = [];
  for (const [roomName, roomAgents] of byRoom.entries()) {
    if (roomAgents.length < 2) continue;

    // 1. Special 3-cat Kitchen Conspiracy when all 3 core cats are in the Kitchen together
    if (roomName === 'kitchen') {
      const catIds = new Set(roomAgents.filter((a) => a.species === 'cat').map((a) => a.id));
      if (catIds.has('rani') && catIds.has('raja') && catIds.has('billie')) {
        candidateGroups.push(['rani', 'raja', 'billie']);
      }
    }

    // 2. 3-way human group discovery (Phase 3 visitors + Kandy!) when 3 humans are within range
    const humansHere = roomAgents.filter((a) => a.species === 'human');
    if (humansHere.length >= 3) {
      for (let i = 0; i < humansHere.length; i++) {
        for (let j = i + 1; j < humansHere.length; j++) {
          for (let k = j + 1; k < humansHere.length; k++) {
            const group = [humansHere[i], humansHere[j], humansHere[k]];
            const withinRange =
              Math.hypot(
                group[0].position.x - group[1].position.x,
                group[0].position.z - group[1].position.z
              ) <= maxDist &&
              Math.hypot(
                group[0].position.x - group[2].position.x,
                group[0].position.z - group[2].position.z
              ) <= maxDist &&
              Math.hypot(
                group[1].position.x - group[2].position.x,
                group[1].position.z - group[2].position.z
              ) <= maxDist;
            if (withinRange) {
              // Order Kandy first when present so canonical topic slots match cleanly
              const ordered = [...group].sort((a, b) =>
                a.id === 'kandy' ? -1 : b.id === 'kandy' ? 1 : 0
              );
              candidateGroups.push(ordered.map((a) => a.id));
            }
          }
        }
      }
    }

    // 3. Every co-located pair within maxDist in the same room
    for (let i = 0; i < roomAgents.length; i++) {
      for (let j = i + 1; j < roomAgents.length; j++) {
        const a = roomAgents[i];
        const b = roomAgents[j];
        if (Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z) <= maxDist) {
          const pair = b.id === 'kandy' ? [b.id, a.id] : [a.id, b.id];
          candidateGroups.push(pair);
        }
      }
    }
  }

  return candidateGroups;
}

/**
 * Classifies conversation activity strictly by actor `species` (never by `id !== 'kandy'`),
 * so visiting human pairs (e.g. Max + Gavin) correctly receive `'hanging_out'` or `'tea_coffee'`
 * rather than `'pet_moment'`.
 */
export function classifyChatActivity(
  speakers: readonly CharacterAgent[],
  room: DialogueRoom
): DialogueActivity {
  const allPets = speakers.length > 0 && speakers.every((agent) => agent.species !== 'human');
  if (allPets) return 'pet_moment';
  return room === 'kitchen' ? 'tea_coffee' : 'hanging_out';
}
