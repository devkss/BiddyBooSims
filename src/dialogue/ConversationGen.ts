import { STARTER_TOPIC_PACKS } from '../data/topicPacks/starterPacks';
import { ShuffleBag } from '../sim/ShuffleBag';
import type { BioRegistry } from './BioRegistry';
import { countWords, validateConversationBeats } from './CanonValidator';
import type {
  BioFact,
  CharacterBio,
  DialogueBeat,
  DialogueContext,
  GeneratedConversation,
  TopicThreadDef,
} from './types';

const WEATHER_LABELS: Record<DialogueContext['weather'], string> = {
  clear: 'Sunshine',
  rain: 'Rain',
  snow: 'Snow',
};

const ROOM_LABELS: Record<DialogueContext['room'], string> = {
  living_room: 'living room',
  kitchen: 'kitchen',
  bedroom: 'bedroom',
  bathroom: 'bathroom',
  front_door: 'front door',
};

export class ConversationGenerator {
  private registry: BioRegistry;
  private packs: TopicThreadDef[];
  private pairBags = new Map<string, ShuffleBag<string>>();
  private seqCounter = 0;

  constructor(
    registry: BioRegistry,
    packs: readonly TopicThreadDef[] = STARTER_TOPIC_PACKS
  ) {
    this.registry = registry;
    this.packs = [...packs];
  }

  addTopicPack(pack: TopicThreadDef): void {
    this.packs.push(pack);
    this.pairBags.clear();
  }

  resetMemory(): void {
    this.pairBags.clear();
  }

  /**
   * Generates a fresh, anti-repeat, canon-validated multi-beat conversation
   * between any 2 or 3 speakers based on their CharacterBios + live house context.
   */
  generate(
    speakerIds: readonly string[],
    context: DialogueContext
  ): GeneratedConversation {
    const uniqueIds = [...new Set(speakerIds)].filter((id) => this.registry.get(id));
    if (uniqueIds.length < 2) {
      throw new Error('ConversationGenerator requires at least 2 valid speaker IDs.');
    }

    const matchingThreads = this.findMatchingThreads(uniqueIds, context);

    // Combine matching authored Topic Pack threads + bio-synthesized fallback.
    // In strictContext live 3D mode, if context-matched topic packs exist, prefer them
    // over generic bio synthesis so every bubble stays grounded in the exact room & objects!
    const candidateIds =
      context.strictContext && matchingThreads.length > 0
        ? matchingThreads.map((t) => t.id)
        : [...matchingThreads.map((t) => t.id), '__bio_synth_fact__', '__bio_synth_joke__'];

    const pairKey = context.strictContext
      ? `${[...uniqueIds].sort().join('+')}@${context.room}:f${context.speakerFloor ?? 'x'}:${[...candidateIds].sort().join(',')}`
      : [...uniqueIds].sort().join('+');

    let bag = this.pairBags.get(pairKey);
    if (!bag || bag.size !== candidateIds.length) {
      bag = new ShuffleBag(candidateIds);
      this.pairBags.set(pairKey, bag);
    }

    // Try up to 4 draws to guarantee a canon-error-free result
    for (let attempt = 0; attempt < 4; attempt++) {
      const pickedId = bag.next() ?? '__bio_synth_fact__';
      const conv = pickedId.startsWith('__bio_synth_')
        ? this.synthesizeFromBios(
            uniqueIds,
            context,
            pickedId === '__bio_synth_joke__' ? 'joke' : 'fact'
          )
        : this.realizeTopicThread(
            matchingThreads.find((t) => t.id === pickedId) ?? matchingThreads[0],
            uniqueIds,
            context
          );

      const hasError = conv.issues.some((i) => i.severity === 'error');
      if (!hasError || attempt === 3) {
        return conv;
      }
    }

    return this.synthesizeFromBios(uniqueIds, context, 'fact');
  }

  private findMatchingThreads(
    speakerIds: readonly string[],
    context: DialogueContext
  ): TopicThreadDef[] {
    const selectedSet = new Set(speakerIds);
    const exactOrSubset = this.packs.filter(
      (t) =>
        t.participants.length === speakerIds.length &&
        t.participants.every((p) => selectedSet.has(p))
    );

    // Score threads by context match (and enforce strict room, floor, object & prop filters in live 3D sim!)
    const scored = exactOrSubset
      .filter((thread) => {
        if (!context.strictContext) return true;
        if (thread.rooms && !thread.rooms.includes(context.room)) return false;
        if (
          thread.requiredFloor !== undefined &&
          context.speakerFloor !== undefined &&
          thread.requiredFloor !== context.speakerFloor
        ) {
          return false;
        }
        if (
          thread.requiredObjects &&
          context.presentObjects &&
          !thread.requiredObjects.every((id) => context.presentObjects!.has(id))
        ) {
          return false;
        }
        if (
          thread.requiredRoomObjects &&
          context.roomObjects &&
          !thread.requiredRoomObjects.every((id) => context.roomObjects!.has(id))
        ) {
          return false;
        }
        if (
          thread.requiredProps &&
          context.intactProps &&
          !thread.requiredProps.every((p) => context.intactProps!.has(p))
        ) {
          return false;
        }
        return true;
      })
      .map((thread) => {
        let score = 1;
        if (thread.weathers?.includes(context.weather)) score += 3;
        if (thread.rooms?.includes(context.room)) score += 2;
        if (thread.times?.includes(context.timeOfDay)) score += 1.5;
        if (thread.activities?.includes(context.activity)) score += 2.5;
        if (context.nearbyPetId && thread.nearbyPets?.includes(context.nearbyPetId)) {
          score += 2;
        }
        // Deprioritize weather-specific threads when weather doesn't match
        if (thread.weathers && !thread.weathers.includes(context.weather)) {
          score -= 10;
        }
        return { thread, score };
      });

    return scored
      .filter((s) => s.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((s) => s.thread);
  }

  private realizeTopicThread(
    thread: TopicThreadDef,
    speakerIds: readonly string[],
    context: DialogueContext
  ): GeneratedConversation {
    // Bind A/B/C speaker & bio slots strictly to `thread.participants` order so reversed
    // caller ordering (e.g. ['rani', 'kandy'] matching a ['kandy', 'rani'] pack) never swaps A and B!
    const orderedIds =
      thread.participants.length === speakerIds.length &&
      thread.participants.every((id) => this.registry.get(id))
        ? thread.participants
        : speakerIds;
    const bioA = this.registry.get(orderedIds[0])!;
    const bioB = this.registry.get(orderedIds[1])!;
    const bioC = orderedIds[2] ? this.registry.get(orderedIds[2]) : undefined;
    const contextTags = [context.room, context.weather, context.timeOfDay, context.activity];
    const traceTags = [`pack:${thread.id}`, `room:${context.room}`, `weather:${context.weather}`];

    const beats: DialogueBeat[] = thread.beats.map((tpl) => {
      const resolvedId =
        tpl.speaker === 'A'
          ? bioA.id
          : tpl.speaker === 'B'
            ? bioB.id
            : tpl.speaker === 'C' && bioC
              ? bioC.id
              : tpl.speaker;
      const speakerBio = this.registry.get(resolvedId) ?? bioA;
      const text = this.fillSlots(tpl.text, bioA, bioB, context, contextTags, traceTags);
      return this.makeBeat(speakerBio, text, tpl.durationSec);
    });

    // Optional live pet interjection if a nearby pet isn't already speaking!
    this.maybeAppendPetInterjection(beats, speakerIds, context, traceTags);

    const issues = validateConversationBeats(beats, speakerIds, this.registry);

    return {
      id: `conv_${++this.seqCounter}`,
      threadId: thread.id,
      topicTitle: thread.title,
      source: 'topic_pack',
      participants: [...speakerIds],
      beats,
      traceTags: [...new Set(traceTags)],
      issues,
      ...(thread.actionTrigger ? { actionTrigger: thread.actionTrigger } : {}),
    };
  }

  /**
   * Composes a natural 3–4 beat exchange directly from the speakers' CharacterBios
   * (bioFacts, relationships, runningJokes, openers, catchphrases, and live context).
   * Ensures ANY cast combination — including brand-new user-supplied bios — talks authentically!
   */
  private synthesizeFromBios(
    speakerIds: readonly string[],
    context: DialogueContext,
    mode: 'fact' | 'joke'
  ): GeneratedConversation {
    const bioA = this.registry.get(speakerIds[0])!;
    const bioB = this.registry.get(speakerIds[1])!;
    const bioC = speakerIds[2] ? this.registry.get(speakerIds[2]) : undefined;

    const contextTags = [context.room, context.weather, context.timeOfDay, context.activity];
    const allHumans = [bioA, bioB, ...(bioC ? [bioC] : [])].every((b) => b.species === 'human');
    const factOpts = {
      allowHumanOnly: allHumans,
      presentObjects: context.presentObjects,
    };
    const relAB =
      this.registry.getRelationship(bioA.id, bioB.id) ??
      this.registry.getRelationship(bioB.id, bioA.id);
    const factA = this.registry.pickFact(bioA, undefined, contextTags, factOpts);
    const factB = this.registry.pickFact(bioB, undefined, contextTags, factOpts);

    const traceTags = [
      'engine:bio_synthesized',
      `room:${context.room}`,
      `weather:${context.weather}`,
    ];
    if (factA) traceTags.push(`fact:${bioA.id}.${factA.id}`);
    if (factB) traceTags.push(`fact:${bioB.id}.${factB.id}`);
    if (relAB) traceTags.push(`rel:${bioA.id}_${bioB.id}`);

    const safeOpeners = bioA.voice.openers.filter((o) =>
      this.isLineValidInContext(o, context)
    );
    const safeCatchesA = bioA.voice.catchphrases.filter((c) =>
      this.isLineValidInContext(c, context)
    );
    const safeCatchesB = bioB.voice.catchphrases.filter((c) =>
      this.isLineValidInContext(c, context)
    );

    const openerA =
      this.pickRandom(safeOpeners) ?? `Cosy vibe in the ${ROOM_LABELS[context.room]}!`;
    const reactionB = this.pickRandom(bioB.voice.reactions) ?? 'Fair enough!';
    const catchA = this.pickRandom(safeCatchesA) ?? 'Love it!';
    const catchB = this.pickRandom(safeCatchesB) ?? 'Classic!';

    const beats: DialogueBeat[] = [];
    let topicTitle = `${bioA.displayName} & ${bioB.displayName} Banter`;

    if (mode === 'joke' && relAB && relAB.runningJokes.length > 0) {
      const joke = this.pickRandom(relAB.runningJokes)!;
      topicTitle = `Bio Banter: ${joke}`;
      traceTags.push(`joke:${joke}`);

      beats.push(this.makeBeat(bioA, openerA));
      beats.push(
        this.makeBeat(
          bioB,
          factB
            ? `Still all about ${factB.shortHook} here!`
            : `Not ${joke} again!`
        )
      );
      beats.push(this.makeBeat(bioA, `Classic ${joke} — ${catchA}`));
      beats.push(this.makeBeat(bioC ?? bioB, bioC ? this.pickRandom(bioC.voice.reactions) ?? catchB : reactionB));
    } else {
      topicTitle = factA
        ? `Bio Spotlight: ${factA.shortHook}`
        : `${ROOM_LABELS[context.room]} Catch-Up`;

      const weatherBit =
        context.weather !== 'clear'
          ? `Proper ${WEATHER_LABELS[context.weather].toLowerCase()} out today!`
          : openerA;

      beats.push(this.makeBeat(bioA, weatherBit));
      beats.push(
        this.makeBeat(
          bioB,
          factB
            ? context.room === 'bathroom'
              ? `Always thinking about ${factB.shortHook}!`
              : `Always up for ${factB.shortHook}!`
            : catchB
        )
      );
      beats.push(
        this.makeBeat(
          bioA,
          factA ? `Count me in — ${factA.shortHook}!` : catchA
        )
      );
      if (bioC) {
        const factC = this.registry.pickFact(bioC, undefined, contextTags, factOpts);
        if (factC) traceTags.push(`fact:${bioC.id}.${factC.id}`);
        beats.push(
          this.makeBeat(
            bioC,
            factC
              ? `Save room for ${factC.shortHook}!`
              : this.pickRandom(bioC.voice.catchphrases) ?? 'Count me in!'
          )
        );
      } else {
        beats.push(this.makeBeat(bioB, reactionB));
      }
    }

    this.maybeAppendPetInterjection(beats, speakerIds, context, traceTags);
    const issues = validateConversationBeats(beats, speakerIds, this.registry);

    return {
      id: `conv_${++this.seqCounter}`,
      threadId: `bio_synth_${mode}`,
      topicTitle,
      source: 'bio_synthesized',
      participants: [...speakerIds],
      beats,
      traceTags: [...new Set(traceTags)],
      issues,
    };
  }

  private maybeAppendPetInterjection(
    beats: DialogueBeat[],
    speakerIds: readonly string[],
    context: DialogueContext,
    traceTags: string[]
  ): void {
    if (!context.nearbyPetId || speakerIds.includes(context.nearbyPetId)) return;
    const petBio = this.registry.get(context.nearbyPetId);
    if (!petBio) return;

    // Special canon rule: if Suky is speaking and a pet wanders near, Suky reacts!
    if (speakerIds.includes('suky')) {
      const suky = this.registry.get('suky')!;
      beats.push(this.makeBeat(suky, `EEK!! ${petBio.displayName}, watch my sari!! 😱`, 3.0));
      traceTags.push(`canon:suky_pet_startle_${petBio.id}`);
      return;
    }

    const quip = this.pickRandom(petBio.voice.catchphrases);
    if (quip) {
      beats.push(this.makeBeat(petBio, quip, 2.8));
      traceTags.push(`pet_cameo:${petBio.id}`);
    }
  }

  private fillSlots(
    template: string,
    bioA: CharacterBio,
    bioB: CharacterBio,
    context: DialogueContext,
    contextTags: readonly string[],
    traceTags: string[]
  ): string {
    return template.replace(/\{\{([^}]+)\}\}/g, (_m, expr: string) => {
      const trimmed = expr.trim();
      if (trimmed === 'CTX.weather') return WEATHER_LABELS[context.weather];
      if (trimmed === 'CTX.room') return ROOM_LABELS[context.room];
      if (trimmed === 'A.catchphrase') return this.pickRandom(bioA.voice.catchphrases) ?? '';
      if (trimmed === 'B.catchphrase') return this.pickRandom(bioB.voice.catchphrases) ?? '';

      const factMatch = trimmed.match(/^(A|B)\.fact(?::(\w+))?$/);
      if (factMatch) {
        const who = factMatch[1] === 'A' ? bioA : bioB;
        const cat = factMatch[2] as BioFact['category'] | undefined;
        const fact = this.registry.pickFact(who, cat, contextTags);
        if (fact) {
          traceTags.push(`fact:${who.id}.${fact.id}`);
          return fact.shortHook;
        }
      }
      return '';
    });
  }

  private makeBeat(
    bio: CharacterBio,
    text: string,
    explicitDuration?: number
  ): DialogueBeat {
    const clean = text.replace(/\s+/g, ' ').trim();
    const words = countWords(clean);
    const durationSec = explicitDuration ?? Math.max(2.6, Math.min(4.4, 1.9 + words * 0.24));
    return {
      speakerId: bio.id,
      speakerName: bio.displayName,
      speakerEmoji: bio.emoji,
      accentColor: bio.accentColor,
      text: clean,
      wordCount: words,
      durationSec,
    };
  }

  private isLineValidInContext(line: string, context: DialogueContext): boolean {
    if (!context.strictContext) return true;
    const lower = line.toLowerCase();
    if ((lower.includes('brew') || lower.includes('kettle')) && context.room !== 'kitchen') {
      return false;
    }
    if (lower.includes('mug') && context.intactProps && !context.intactProps.has('coffee_mug')) {
      return false;
    }
    if (lower.includes('bowl') && context.roomObjects && !context.roomObjects.has('pet_bowls')) {
      return false;
    }
    if (lower.includes('ball') && context.presentObjects && !context.presentObjects.has('milo_ball')) {
      return false;
    }
    if (
      lower.includes('has she gone') ||
      lower.includes('velvet bed') ||
      lower.includes('velvet throne')
    ) {
      return false;
    }
    return true;
  }

  private pickRandom<T>(arr: readonly T[]): T | undefined {
    if (arr.length === 0) return undefined;
    return arr[Math.floor(Math.random() * arr.length)];
  }
}
