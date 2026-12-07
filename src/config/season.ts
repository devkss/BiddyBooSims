/**
 * Real-time UK Season helper (Spring, Summer, Autumn, Winter) for outdoor garden foliage,
 * lawn shading, bushes, and the seasonal Victoria Plum Tree.
 */

export type SeasonKind = 'spring' | 'summer' | 'autumn' | 'winter';
export type SeasonMode = 'auto' | SeasonKind;

export interface SeasonVisualMeta {
  id: SeasonKind;
  emoji: string;
  label: string;
  plumDescription: string;
}

export const SEASON_META: Record<SeasonKind, SeasonVisualMeta> = {
  spring: {
    id: 'spring',
    emoji: '🌸',
    label: 'Spring',
    plumDescription: 'Fresh pale-green shoots & white-pink plum blossoms',
  },
  summer: {
    id: 'summer',
    emoji: '☀️',
    label: 'Summer',
    plumDescription: 'Lush deep-green canopy heavy with ripe purple Victoria plums',
  },
  autumn: {
    id: 'autumn',
    emoji: '🍂',
    label: 'Autumn',
    plumDescription: 'Warm amber, copper & crimson canopy with fallen leaves below',
  },
  winter: {
    id: 'winter',
    emoji: '❄️',
    label: 'Winter',
    plumDescription: 'Graceful bare gnarled plum boughs & crisp frosty winter lawn',
  },
};

/**
 * Resolves the meteorological UK season from a JS Date (month 0 = Jan .. 11 = Dec):
 * - Spring: Mar–May (2, 3, 4)
 * - Summer: Jun–Aug (5, 6, 7)
 * - Autumn: Sep–Nov (8, 9, 10)
 * - Winter: Dec–Feb (11, 0, 1)
 */
export function getUkSeasonFromDate(date: Date = new Date()): SeasonKind {
  const m = date.getMonth();
  if (m >= 2 && m <= 4) return 'spring';
  if (m >= 5 && m <= 7) return 'summer';
  if (m >= 8 && m <= 10) return 'autumn';
  return 'winter';
}

export function resolveSeason(mode: SeasonMode, date?: Date): SeasonKind {
  return mode === 'auto' ? getUkSeasonFromDate(date) : mode;
}
