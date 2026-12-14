import { registerClassicCharacterBuilder } from '../src/render/CharacterRig';
import { buildClassicCharacter } from '../src/render/classic/ClassicCharacterBuilders';

// Register Classic procedural rigs synchronously for headless Node/Vitest runs
// (production browser builds lazy-load ClassicCharacterBuilders on demand via dynamic import).
registerClassicCharacterBuilder(buildClassicCharacter);
