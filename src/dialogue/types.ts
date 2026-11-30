export type Species = 'human' | 'cat' | 'dog';
export type WeatherKind = 'clear' | 'rain' | 'snow';
export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';
export type DialogueRoom =
  | 'living_room'
  | 'kitchen'
  | 'bedroom'
  | 'bathroom'
  | 'front_door';
export type DialogueActivity =
  | 'hanging_out'
  | 'tea_coffee'
  | 'watching_tv'
  | 'kitchen_disco'
  | 'pet_moment';

export interface BioFact {
  id: string;
  category:
    | 'hobby'
    | 'quirk'
    | 'job_life'
    | 'food_drink'
    | 'fandom'
    | 'memory'
    | 'possession'
    | 'pet_peeve';
  /** Full human-readable bio detail supplied by the user */
  summary: string;
  /** Crisp 2–6 word conversational hook woven cleanly into speech bubbles */
  shortHook: string;
  /** Optional context tags that boost relevance when active */
  contextHints?: string[];
}

export interface RelationshipBio {
  targetId: string;
  dynamic: string;
  sharedTopics: string[];
  runningJokes: string[];
  petAffinity?:
    | 'adore'
    | 'friendly'
    | 'avoid_bouncy'
    | 'polite_space'
    | 'jealous_leave'
    | 'disco_fan'
    | 'disco_hide'
    | 'not_animal_friendly';
}

export interface CharacterBio {
  id: string;
  displayName: string;
  emoji: string;
  accentColor: string;
  species: Species;
  role: string;
  age?: number;
  voice: {
    tone: string[];
    catchphrases: string[];
    openers: string[];
    reactions: string[];
    maxWordsPerBeat: number;
  };
  bioFacts: BioFact[];
  boundaries: {
    forbiddenPhrases: string[];
    canonRules: string[];
  };
  relationships: Record<string, RelationshipBio>;
}

export interface DialogueContext {
  room: DialogueRoom;
  weather: WeatherKind;
  timeOfDay: TimeOfDay;
  activity: DialogueActivity;
  nearbyPetId?: string;
}

export interface TopicBeatTemplate {
  /** Speaker ID (e.g. 'kandy') or role token ('A' | 'B' | 'C' | 'PET') */
  speaker: string;
  /** Template supporting {{A.fact:hobby}}, {{B.catchphrase}}, {{REL.joke}}, {{CTX.weather}} */
  text: string;
  durationSec?: number;
}

export interface TopicThreadDef {
  id: string;
  title: string;
  /** Specific speaker IDs required, or leave empty for generic bio-driven templates */
  participants: string[];
  tags: string[];
  /** Optional context boosters */
  rooms?: DialogueRoom[];
  weathers?: WeatherKind[];
  times?: TimeOfDay[];
  activities?: DialogueActivity[];
  nearbyPets?: string[];
  beats: TopicBeatTemplate[];
}

export interface DialogueBeat {
  speakerId: string;
  speakerName: string;
  speakerEmoji: string;
  accentColor: string;
  text: string;
  wordCount: number;
  durationSec: number;
}

export interface ValidationIssue {
  severity: 'error' | 'warning';
  speakerId: string;
  message: string;
}

export interface GeneratedConversation {
  id: string;
  threadId: string;
  topicTitle: string;
  source: 'topic_pack' | 'bio_synthesized';
  participants: string[];
  beats: DialogueBeat[];
  traceTags: string[];
  issues: ValidationIssue[];
}
