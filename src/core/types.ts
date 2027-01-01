export type ItemContainer =
  | 'equipped'
  | 'swap'
  | 'merc'
  | 'inventory'
  | 'cube'
  | 'personal_stash'
  | 'belt'
  | 'shared_stash';

export type ItemQualityName =
  | 'low'
  | 'normal'
  | 'superior'
  | 'magic'
  | 'set'
  | 'rare'
  | 'unique'
  | 'crafted'
  | 'runeword';

export interface ParsedItem {
  id: string;
  name: string;
  baseName: string;
  code: string;
  type: string;
  kind: 'weapon' | 'armor' | 'misc';
  quality: ItemQualityName;
  itemLevel: number;
  ethereal: boolean;
  runeword: boolean;
  socketed: boolean;
  totalSockets: number;
  filledSockets: number;
  openSockets: number;
  socketedItems: string[];
  defense?: number;
  reqLevel?: number;
  reqStr?: number;
  reqDex?: number;
  mods: string[];
  setBonusMods?: string[];
  owner: string;
  container: ItemContainer;
  slot?: string;
  tab?: number;
  x?: number;
  y?: number;
  w: number;
  h: number;
}

export interface DifficultyQuests {
  difficulty: 'Normal' | 'Nightmare' | 'Hell';
  denOfEvil: boolean;
  radament: boolean;
  goldenBird: boolean;
  lamEsen: boolean;
  izual: boolean;
  shenkSlain: boolean;
  larzukUsed: boolean;
  larzukAvailable: boolean;
  anyaScroll: boolean;
  ancients: boolean;
  baal: boolean;
  akaraRespecUsed: boolean;
  akaraRespecAvailable: boolean;
}

export interface BreakpointSummary {
  stat: 'fcr' | 'fhr' | 'fbr' | 'ias';
  variant?: string;
  value: number;
  currentBp: number;
  frames: number;
  nextBp?: number;
  nextFrames?: number;
  needForNext?: number;
}

export interface ResistSummary {
  fire: number;
  cold: number;
  lightning: number;
  poison: number;
  caps: { fire: number; cold: number; lightning: number; poison: number };
}

export interface SkillEntry {
  id: number;
  name: string;
  points: number;
  tab: number;
}

export interface SwapSummary {
  items: string[];
  fcr: number;
  magicFind: number;
  hellResists: { fire: number; cold: number; lightning: number; poison: number };
  likelyOnMfSwap: boolean;
}

export interface ParsedCharacter {
  name: string;
  fileName: string;
  mtimeIso: string;
  version: number;
  className: string;
  level: number;
  hardcore: boolean;
  expansion: boolean;
  gameVersion: number;
  gold: { inventory: number; stash: number };
  baseStats: {
    strength: number;
    dexterity: number;
    vitality: number;
    energy: number;
    unusedStats: number;
    unusedSkills: number;
  };
  totalStats: {
    strength: number;
    dexterity: number;
    vitality: number;
    energy: number;
    life: number;
    mana: number;
    defense: number;
    attackRating: number;
    fcr: number;
    fhr: number;
    fbr: number;
    frw: number;
    ias: number;
    magicFind: number;
    swapMagicFind: number;
    goldFind: number;
    crushingBlow: number;
    deadlyStrike: number;
    openWounds: number;
    lifeLeech: number;
    manaLeech: number;
    physDrPct: number;
    allSkills: number;
  };
  resists: {
    normal: ResistSummary;
    nightmare: ResistSummary;
    hell: ResistSummary;
  };
  swapSummary?: SwapSummary;
  breakpoints: BreakpointSummary[];
  quests: DifficultyQuests[];
  skills: SkillEntry[];
  merc?: {
    alive: boolean;
    name: string;
    description: string;
    level?: number;
    items: ParsedItem[];
  };
  equipped: ParsedItem[];
  swap: ParsedItem[];
  inventory: ParsedItem[];
  cube: ParsedItem[];
  personalStash: ParsedItem[];
  warnings: string[];
}

export type StackableCategory = 'rune' | 'gem' | 'key' | 'essence' | 'shard' | 'potion' | 'other';

export interface Tab6Entry {
  code: string;
  name: string;
  quantity: number;
  category: StackableCategory;
  runeNumber?: number;
}

export interface SharedStashData {
  fileName: string;
  mtimeIso: string;
  gold: number;
  tabs: { tab: number; name: string; items: ParsedItem[] }[];
  tab6: Tab6Entry[];
}

export interface AccountSnapshot {
  generatedAt: string;
  saveDir: string;
  characters: ParsedCharacter[];
  sharedStash?: SharedStashData;
}

export interface BaseCandidate {
  id: string;
  name: string;
  baseName: string;
  code: string;
  owner: string;
  location: string;
  ethereal: boolean;
  openSockets: number;
  maxSockets: number;
  needsLarzuk: boolean;
  defense?: number;
}

export interface RunewordMatch {
  name: string;
  runes: string[];
  runeCount: number;
  reqLevel: number;
  itemTypes: string[];
  mods: string[];
  status: 'ready_now' | 'need_base' | 'one_rune_away';
  usesCubeUp: boolean;
  cubeNotes: string[];
  missingRune?: string;
  matchingBases: BaseCandidate[];
  larzukBases: BaseCandidate[];
}

export type CleanupVerdict = 'MOVE' | 'KEEP' | 'CRAFT' | 'SELL';

export interface CleanupItemAdvice {
  name: string;
  owner?: string;
  tab?: number;
  x?: number;
  y?: number;
  verdict: CleanupVerdict;
  reason: string;
  target?: string;
}

export interface NextStepItem {
  id?: string;
  priority: 'P0' | 'P1' | 'P2' | 'FARM';
  title: string;
  detail: string;
  character?: string;
  location?: string;
}

export interface CharacterAdvice {
  headline: string;
  narrative: string;
  nextSteps?: string[];
  upgrades?: string[];
}

export interface BuildGuideSection {
  heading: string;
  note?: string;
  bullets?: string[];
  table?: { headers: string[]; rows: string[][] };
}

export interface BuildGuide {
  id: string;
  title: string;
  subtitle?: string;
  character?: string;
  sections: BuildGuideSection[];
}

export interface StashTabRule {
  tab: number;
  title: string;
  role: string;
  maxFillPct: number;
}

export interface StashPolicy {
  tabs?: StashTabRule[];
  classLockers?: Record<string, string>;
  hotSwaps?: string[];
  pinToTab?: Record<string, number>;
  maxCraftJewels?: number;
}

export interface StashOrgAction {
  id: string;
  itemName: string;
  quality: ParsedItem['quality'];
  cells: number;
  fromLocation: string;
  fromTab: number | null;
  toLocation: string;
  toTab: number | null;
  action: 'MOVE_TAB' | 'MOVE_CHAR' | 'VENDOR';
  reason: string;
}

export interface StashTabBudget {
  tab: number;
  title: string;
  role: string;
  maxFillPct: number;
  currentItems: number;
  currentCells: number;
  projectedItems: number;
  projectedCells: number;
  overBudgetNow: boolean;
  overBudgetProjected: boolean;
}

export interface CraftingRecipeCount {
  name: string;
  formula: string;
  readyNow: number;
  withFlawlessCube: number;
  bottleneck: string;
  breakdown: string;
}

export interface RuneLadderEntry {
  rune: string;
  runeNumber: number;
  owned: number;
  reachableByCubing: number;
}

export interface CraftingReadiness {
  junkJewels: number;
  gcRerollsNow: number;
  nonCraftPGems: number;
  recipes: CraftingRecipeCount[];
  highestReachableRune: string;
  runeLadder: RuneLadderEntry[];
}

export interface StashOrgReport {
  totalSharedItems: number;
  inPlaceCount: number;
  misplacedCount: number;
  vendorCount: number;
  scorePct: number;
  craftJewelCount: number;
  maxCraftJewels: number;
  classLockers: Record<string, string>;
  tabs: StashTabBudget[];
  actions: StashOrgAction[];
  personalSuggestions: StashOrgAction[];
  duplicateBases: string[];
}

export interface DashboardAdvice {
  title?: string;
  subtitle?: string;
  generatedNote?: string;
  executiveSummary?: string[];
  nextSteps?: NextStepItem[];
  characterAdvice?: Record<string, CharacterAdvice>;
  cleanup?: CleanupItemAdvice[];
  guides?: BuildGuide[];
  stashPolicy?: StashPolicy;
}

export interface RunewordReport {
  runeCounts: Record<string, number>;
  readyNow: RunewordMatch[];
  needBase: RunewordMatch[];
  oneRuneAway: RunewordMatch[];
}

export interface AdviceAudit {
  totalSharedItems: number;
  curatedCount: number;
  heuristicCount: number;
  uncuratedItems: { name: string; quality: string; location: string; autoVerdict: CleanupVerdict }[];
  orphanedCleanupEntries: string[];
  unresolvedTokens: string[];
}

export interface SnapshotDiff {
  previousTimestamp: string;
  currentTimestamp: string;
  sharedGoldDelta: number;
  newCharacters: string[];
  characterChanges: {
    name: string;
    levelDelta: number;
    oldLevel: number;
    newLevel: number;
    newlyCompletedQuests: string[];
    equippedAdded: string[];
    equippedRemoved: string[];
  }[];
  itemsAdded: {
    name: string;
    baseName: string;
    quality: string;
    location: string;
    itemLevel: number;
    ethereal: boolean;
    openSockets: number;
    totalSockets: number;
    mods: string[];
  }[];
  itemsRemoved: { name: string; quality: string; location: string }[];
  itemsMoved: { name: string; from: string; to: string }[];
  tab6Deltas: { name: string; category: string; oldQty: number; newQty: number; delta: number }[];
}
