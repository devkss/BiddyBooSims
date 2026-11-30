import { describe, expect, it } from 'vitest';
import { BioRegistry } from '../src/dialogue/BioRegistry';
import { validateConversationBeats } from '../src/dialogue/CanonValidator';
import { ConversationGenerator } from '../src/dialogue/ConversationGen';
import { ShuffleBag } from '../src/sim/ShuffleBag';

describe('Bio-Driven Conversation Generator & Canon Validator', () => {
  it('ShuffleBag exhausts all items before repeating', () => {
    const bag = new ShuffleBag(['a', 'b', 'c', 'd']);
    const firstRound = [bag.next(), bag.next(), bag.next(), bag.next()];
    expect(new Set(firstRound).size).toBe(4);
  });

  it('generates varied Kandy + Queen Rani dialogues reactive to British rain', () => {
    const registry = new BioRegistry();
    const gen = new ConversationGenerator(registry);

    const rainy = gen.generate(['kandy', 'rani'], {
      room: 'living_room',
      weather: 'rain',
      timeOfDay: 'afternoon',
      activity: 'hanging_out',
    });

    expect(rainy.beats.length).toBeGreaterThanOrEqual(3);
    expect(rainy.issues.filter((i) => i.severity === 'error')).toHaveLength(0);

    // Draw multiple conversations and confirm anti-repeat variety
    const titles = new Set<string>([rainy.topicTitle]);
    for (let i = 0; i < 4; i++) {
      const next = gen.generate(['kandy', 'rani'], {
        room: 'living_room',
        weather: 'clear',
        timeOfDay: 'morning',
        activity: 'hanging_out',
      });
      titles.add(next.topicTitle);
    }
    expect(titles.size).toBeGreaterThanOrEqual(3);
  });

  it('supports 3-way planned pairs, pet-to-pet conspiracies, and user-supplied bio JSON edits', () => {
    const registry = new BioRegistry();
    const gen = new ConversationGenerator(registry);

    // 3-way pair: Kandy + Suky + Maggie
    const trio = gen.generate(['kandy', 'suky', 'maggie'], {
      room: 'living_room',
      weather: 'clear',
      timeOfDay: 'evening',
      activity: 'tea_coffee',
    });
    expect(trio.beats.length).toBeGreaterThanOrEqual(3);
    expect(trio.issues.filter((i) => i.severity === 'error')).toHaveLength(0);

    // Cats' Kitchen Conspiracy (3 pets!)
    const cats = gen.generate(['rani', 'raja', 'billie'], {
      room: 'kitchen',
      weather: 'clear',
      timeOfDay: 'evening',
      activity: 'pet_moment',
    });
    expect(cats.beats.some((b) => b.speakerId === 'rani')).toBe(true);
    expect(cats.beats.some((b) => b.speakerId === 'billie')).toBe(true);

    // Live import custom bio fact via BioRegistry JSON sandbox
    const kandyBio = registry.get('kandy')!;
    kandyBio.bioFacts = [
      {
        id: 'custom_curry',
        category: 'food_drink',
        summary: 'Makes legendary Sunday homemade curry.',
        shortHook: 'Sunday homemade curry',
      },
    ];
    const imported = registry.importBioJson(JSON.stringify(kandyBio));
    expect(imported.ok).toBe(true);
    expect(registry.get('kandy')!.bioFacts[0].shortHook).toBe('Sunday homemade curry');
  });

  it('strictly enforces Hope canon boundary (NEVER says "Uncle Kandy")', () => {
    const registry = new BioRegistry();
    const gen = new ConversationGenerator(registry);

    for (let i = 0; i < 6; i++) {
      const conv = gen.generate(['kandy', 'hope'], {
        room: 'living_room',
        weather: 'clear',
        timeOfDay: 'afternoon',
        activity: 'hanging_out',
      });
      for (const beat of conv.beats) {
        if (beat.speakerId === 'hope') {
          expect(beat.text.toLowerCase()).not.toContain('uncle kandy');
        }
      }
      expect(conv.issues.filter((iss) => iss.severity === 'error')).toHaveLength(0);
    }

    // Explicitly verify CanonValidator catches a bad beat if someone ever writes "Uncle Kandy"
    const issues = validateConversationBeats(
      [
        {
          speakerId: 'hope',
          speakerName: 'Hope',
          speakerEmoji: '🦋',
          accentColor: '#7c3aed',
          text: 'Hi Uncle Kandy!',
          wordCount: 3,
          durationSec: 2.5,
        },
      ],
      ['kandy', 'hope'],
      registry
    );
    expect(issues.some((i) => i.severity === 'error' && i.speakerId === 'hope')).toBe(true);
  });

  it('generates rich public-safe Gavin dialogues while blocking private details', () => {
    const registry = new BioRegistry();
    const gen = new ConversationGenerator(registry);

    // Test multiple Kandy + Gavin conversations across contexts
    const seenTopics = new Set<string>();
    for (let i = 0; i < 8; i++) {
      const conv = gen.generate(['kandy', 'gavin'], {
        room: 'living_room',
        weather: 'clear',
        timeOfDay: 'evening',
        activity: i % 2 === 0 ? 'watching_tv' : 'kitchen_disco',
      });
      seenTopics.add(conv.topicTitle);
      expect(conv.issues.filter((iss) => iss.severity === 'error')).toHaveLength(0);
    }
    expect(seenTopics.size).toBeGreaterThanOrEqual(5);

    // Verify Gavin + Queen Rani pet-lover banter works cleanly
    const gavinRani = gen.generate(['gavin', 'rani'], {
      room: 'living_room',
      weather: 'clear',
      timeOfDay: 'afternoon',
      activity: 'pet_moment',
    });
    expect(gavinRani.beats.length).toBeGreaterThanOrEqual(3);
    expect(gavinRani.issues.filter((iss) => iss.severity === 'error')).toHaveLength(0);

    // Verify CanonValidator blocks private boundary violations for Gavin
    const leaked = validateConversationBeats(
      [
        {
          speakerId: 'gavin',
          speakerName: 'Gavin',
          speakerEmoji: '🕶️',
          accentColor: '#4f46e5',
          text: 'Watch me dance after my divorce!',
          wordCount: 6,
          durationSec: 3.0,
        },
      ],
      ['kandy', 'gavin'],
      registry
    );
    expect(leaked.some((i) => i.severity === 'error' && i.speakerId === 'gavin')).toBe(true);
  });

  it('generates rich Suky dialogues (white wine, XRP, 70s comics) and rejects red wine', () => {
    const registry = new BioRegistry();
    const gen = new ConversationGenerator(registry);

    const seenTopics = new Set<string>();
    for (let i = 0; i < 8; i++) {
      const conv = gen.generate(['kandy', 'suky'], {
        room: 'living_room',
        weather: 'clear',
        timeOfDay: 'evening',
        activity: 'hanging_out',
      });
      seenTopics.add(conv.topicTitle);
      expect(conv.issues.filter((iss) => iss.severity === 'error')).toHaveLength(0);
      for (const beat of conv.beats) {
        if (beat.speakerId === 'suky') {
          expect(beat.text.toLowerCase()).not.toContain('red wine');
        }
      }
    }
    expect(seenTopics.size).toBeGreaterThanOrEqual(5);

    // Verify Suky + Maggie + Kandy 3-way XRP / white wine banter passes cleanly
    const trio = gen.generate(['kandy', 'suky', 'maggie'], {
      room: 'living_room',
      weather: 'clear',
      timeOfDay: 'evening',
      activity: 'tea_coffee',
    });
    expect(trio.beats.length).toBeGreaterThanOrEqual(4);
    expect(trio.issues.filter((iss) => iss.severity === 'error')).toHaveLength(0);
  });

  it('generates rich public-safe Lacey dialogues (Bambu A1, Amazon, Watch, 5 cats) with Lacey spelling', () => {
    const registry = new BioRegistry();
    expect(registry.get('lacy')?.displayName).toBe('Lacey');
    const gen = new ConversationGenerator(registry);

    const seenTopics = new Set<string>();
    for (let i = 0; i < 8; i++) {
      const conv = gen.generate(['kandy', 'lacy'], {
        room: i % 2 === 0 ? 'living_room' : 'front_door',
        weather: 'clear',
        timeOfDay: 'afternoon',
        activity: 'hanging_out',
      });
      seenTopics.add(conv.topicTitle);
      expect(conv.issues.filter((iss) => iss.severity === 'error')).toHaveLength(0);
    }
    expect(seenTopics.size).toBeGreaterThanOrEqual(5);

    // Verify 3-way Lacey + Hope + Kandy passes canon validator (Hope never says "Uncle Kandy")
    for (let i = 0; i < 4; i++) {
      const trio = gen.generate(['kandy', 'lacy', 'hope'], {
        room: 'living_room',
        weather: 'clear',
        timeOfDay: 'afternoon',
        activity: 'hanging_out',
      });
      expect(trio.issues.filter((iss) => iss.severity === 'error')).toHaveLength(0);
      for (const beat of trio.beats) {
        if (beat.speakerId === 'hope') {
          expect(beat.text.toLowerCase()).not.toContain('uncle kandy');
        }
      }
    }
  });
});
