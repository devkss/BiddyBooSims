import type { BioRegistry } from './BioRegistry';
import type { DialogueBeat, ValidationIssue } from './types';

export function countWords(text: string): number {
  const cleaned = text.replace(/[^\p{L}\p{N}'-]+/gu, ' ').trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).length;
}

/**
 * Validates generated dialogue beats against each character's hard canon
 * boundaries (e.g. Hope NEVER calls Kandy "Uncle Kandy", Gavin NEVER claims to
 * dance, bubble word counts stay crisp for 3D readability).
 */
export function validateConversationBeats(
  beats: readonly DialogueBeat[],
  participants: readonly string[],
  registry: BioRegistry
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  for (const beat of beats) {
    const bio = registry.get(beat.speakerId);
    if (!bio) {
      issues.push({
        severity: 'error',
        speakerId: beat.speakerId,
        message: `Unknown speaker "${beat.speakerId}".`,
      });
      continue;
    }

    const lower = beat.text.toLowerCase();
    for (const forbidden of bio.boundaries.forbiddenPhrases) {
      if (forbidden.trim() && lower.includes(forbidden.toLowerCase())) {
        issues.push({
          severity: 'error',
          speakerId: bio.id,
          message: `${bio.displayName} violated forbidden phrase: "${forbidden}"`,
        });
      }
    }

    // Soft readability warning if a speech bubble exceeds crisp Sims length
    const softCap = Math.max(10, bio.voice.maxWordsPerBeat + 3);
    if (beat.wordCount > softCap) {
      issues.push({
        severity: 'warning',
        speakerId: bio.id,
        message: `Bubble has ${beat.wordCount} words (recommended <= ${softCap}).`,
      });
    }
  }

  // Canon relationship check: Queen Rani + Lacey together triggers Jealousy Rule note
  if (participants.includes('rani') && participants.includes('lacy')) {
    issues.push({
      severity: 'warning',
      speakerId: 'rani',
      message:
        'Canon note: Queen Rani views Lacey as prettiest-on-the-street competition and storms out whenever Lacey arrives (even in rain or snow), only returning after Lacey leaves!',
    });
  }

  return issues;
}
