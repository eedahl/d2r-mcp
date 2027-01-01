import type {
  AccountSnapshot,
  CleanupItemAdvice,
  ParsedItem,
  StashOrgAction,
  StashOrgReport,
  StashPolicy,
  StashTabBudget,
  StashTabRule,
} from './types.js';

export const DEFAULT_STASH_TABS: StashTabRule[] = [
  {
    tab: 1,
    title: 'Inbox & Hot-Swaps',
    role: 'Keep >=60% open for post-run drop dumping + cross-char hot-swap tools (Teleport staff, shared Vipermagi/G-Face/Que-Hegan)',
    maxFillPct: 40,
  },
  {
    tab: 2,
    title: 'Shared Weapons & Shields',
    role: 'Cross-class keeper Weapons, Merc Polearms, and Shields (non-base). Single-class weapons go to Personal Stash.',
    maxFillPct: 80,
  },
  {
    tab: 3,
    title: 'Shared Armor & Twink Box',
    role: 'Cross-class Helms, Body Armor, Gloves, Belts, Boots, and the Leveling Twink Kit.',
    maxFillPct: 80,
  },
  {
    tab: 4,
    title: 'Runeword Bases',
    role: 'White/Superior socketed & Larzuk-eligible bases (armors, shields, weapons, helms). Max 1 copy per base+sockets.',
    maxFillPct: 80,
  },
  {
    tab: 5,
    title: 'Charms, Jewelry & Crafting',
    role: 'Left (x=0..5): Cross-class Charms, Rings, Amulets, keeper Socket Jewels & Crafts. Right (x=6..9): Junk Craft Jewels (cap 35).',
    maxFillPct: 80,
  },
];

const CLASS_ONLY_TYPES: Record<string, string> = {
  grim: 'Warlock',
  orb: 'Sorceress',
  phlm: 'Barbarian',
  h2h: 'Assassin',
  h2h2: 'Assassin',
  pelt: 'Druid',
  head: 'Necromancer',
  abow: 'Amazon',
  ajav: 'Amazon',
  aspe: 'Amazon',
  ashd: 'Paladin',
};

const CLASS_ONLY_MOD_RE = /\((Amazon|Assassin|Barbarian|Druid|Necromancer|Paladin|Sorceress|Warlock) Only\)/i;
const CLASS_SKILL_MOD_RE = /\+\d+ to (Amazon|Assassin|Barbarian|Druid|Necromancer|Paladin|Sorceress|Warlock) Skill Levels/i;

function detectItemClass(item: ParsedItem): string | null {
  if (CLASS_ONLY_TYPES[item.type]) return CLASS_ONLY_TYPES[item.type];
  const found = new Set<string>();
  for (const mod of item.mods) {
    const m1 = CLASS_ONLY_MOD_RE.exec(mod);
    if (m1) found.add(m1[1].charAt(0).toUpperCase() + m1[1].slice(1).toLowerCase());
    const m2 = CLASS_SKILL_MOD_RE.exec(mod);
    if (m2) found.add(m2[1].charAt(0).toUpperCase() + m2[1].slice(1).toLowerCase());
  }
  // Ignore multi-class / set full-bonus noise when more than 1 class appears
  if (found.size === 1) return [...found][0];
  return null;
}

function isRunewordBase(item: ParsedItem): boolean {
  if (item.runeword) return false;
  if (item.quality !== 'normal' && item.quality !== 'superior') return false;
  if (item.filledSockets > 0) return false; // e.g., 2xTir Cap is a finished twink helm
  if (item.kind !== 'weapon' && item.kind !== 'armor') return false;
  if (item.openSockets >= 2) return true;
  // Unsocketed elite/desirable Larzuk bases (Dusk Shroud, Mage Plate, Monarch, Thresher, etc.)
  const eliteBaseNames = [
    'monarch', 'dusk shroud', 'archon plate', 'mage plate', 'scarab husk', 'wyrmhide', 'wire fleece',
    'great hauberk', 'sacred armor', 'lacquered plate', 'shadow plate', 'colossus voulge', 'thresher',
    'giant thresher', 'cryptic axe', 'great poleaxe', 'mancatcher', 'phase blade', 'berserker axe',
    'crystal sword', 'broad sword', 'flail', 'sacred targe', 'sacred rondache', 'kurast shield',
    'vortex shield', 'zakarum shield', 'royal shield', 'heraldic shield', 'grim scythe', 'poleaxe',
  ];
  return eliteBaseNames.includes(item.baseName.toLowerCase());
}

export function isKeeperSocketJewel(item: ParsedItem): boolean {
  if (item.type !== 'jewl') return false;
  if (item.quality === 'unique') return true; // Rainbow Facet
  const blob = item.mods.join(' | ').toLowerCase();
  if (blob.includes('requirements -15%')) return true;
  if (blob.includes('increased attack speed')) return true;
  if (blob.includes('all resistances')) return true;
  if (/\+([2-9]\d)% enhanced damage/i.test(blob)) return true;
  if (/(fire|cold|lightning|poison) resist \+(2[5-9]|3\d)%/i.test(blob)) return true;
  if (/\+(1[4-9]|[2-9]\d) to maximum damage/i.test(blob)) return true;
  return false;
}

function isCharmOrJewelry(item: ParsedItem): boolean {
  return ['scha', 'mcha', 'lcha', 'ring', 'amul'].includes(item.type);
}

function buildClassLockers(account: AccountSnapshot, override?: Record<string, string>): Record<string, string> {
  const lockers: Record<string, string> = {};
  for (const ch of account.characters) {
    if (!lockers[ch.className]) lockers[ch.className] = ch.name;
  }
  if (override) {
    for (const [cls, name] of Object.entries(override)) {
      lockers[cls] = name;
    }
  }
  return lockers;
}

function formatSharedLoc(it: ParsedItem): string {
  return `Shared T${it.tab ?? '?'} (${it.x ?? 0},${it.y ?? 0})`;
}

export function auditStashOrganization(
  account: AccountSnapshot,
  cleanup: CleanupItemAdvice[] = [],
  policy?: StashPolicy,
): StashOrgReport {
  const tabRules: StashTabRule[] = (policy?.tabs && policy.tabs.length === 5)
    ? policy.tabs
    : DEFAULT_STASH_TABS;
  const tabByNum = new Map(tabRules.map((t) => [t.tab, t]));
  const classLockers = buildClassLockers(account, policy?.classLockers);
  const maxCraftJewels = policy?.maxCraftJewels ?? 35;

  const hotSwaps = new Set((policy?.hotSwaps ?? [
    'Battle Staff of Teleportation',
    'Skin of the Vipermagi',
    'Guillaume\'s Face',
    'Que-Hegan\'s Wisdom',
  ]).map((s) => s.toLowerCase()));

  const pinMap = new Map<string, number>();
  if (policy?.pinToTab) {
    for (const [name, tab] of Object.entries(policy.pinToTab)) {
      pinMap.set(name.toLowerCase(), tab);
    }
  }

  const cleanupByLoc = new Map<string, CleanupItemAdvice>();
  for (const c of cleanup) {
    if (c.tab !== undefined && c.x !== undefined && c.y !== undefined) {
      cleanupByLoc.set(`${c.tab}:${c.x}:${c.y}`, c);
    }
  }

  const sharedTabs = account.sharedStash?.tabs ?? [];
  const allShared = sharedTabs.flatMap((t) => t.items);

  const curItems = new Map<number, number>([[1, 0], [2, 0], [3, 0], [4, 0], [5, 0]]);
  const curCells = new Map<number, number>([[1, 0], [2, 0], [3, 0], [4, 0], [5, 0]]);
  const projItems = new Map<number, number>([[1, 0], [2, 0], [3, 0], [4, 0], [5, 0]]);
  const projCells = new Map<number, number>([[1, 0], [2, 0], [3, 0], [4, 0], [5, 0]]);

  const actions: StashOrgAction[] = [];
  let inPlaceCount = 0;
  let vendorCount = 0;
  let craftJewelCount = 0;

  const baseCounts = new Map<string, number>();

  for (const it of allShared) {
    const tab = it.tab ?? 1;
    const cells = (it.w || 1) * (it.h || 1);
    curItems.set(tab, (curItems.get(tab) ?? 0) + 1);
    curCells.set(tab, (curCells.get(tab) ?? 0) + cells);

    const cAdv = cleanupByLoc.get(`${tab}:${it.x ?? 0}:${it.y ?? 0}`);
    const lowerName = it.name.toLowerCase();

    if (it.type === 'jewl' && !isKeeperSocketJewel(it)) {
      craftJewelCount++;
    }

    if (isRunewordBase(it) && cAdv?.verdict !== 'SELL') {
      const bKey = `${it.ethereal ? 'ETH ' : ''}${it.openSockets}os ${it.baseName}`;
      baseCounts.set(bKey, (baseCounts.get(bKey) ?? 0) + 1);
    }

    // 1. Vendor trash flagged by cleanup advice
    if (cAdv?.verdict === 'SELL') {
      vendorCount++;
      actions.push({
        id: it.id,
        itemName: it.name,
        quality: it.quality,
        cells,
        fromLocation: formatSharedLoc(it),
        fromTab: tab,
        toLocation: 'VENDOR (Sell)',
        toTab: null,
        action: 'VENDOR',
        reason: cAdv.reason,
      });
      continue;
    }

    // 2. Explicit pin or hot-swap
    let expectedTab: number | null = null;
    let expectedChar: string | null = null;
    let reason = '';

    if (pinMap.has(lowerName)) {
      expectedTab = pinMap.get(lowerName)!;
      reason = `Pinned to Tab ${expectedTab} (${tabByNum.get(expectedTab)?.title ?? ''}).`;
    } else if (hotSwaps.has(lowerName)) {
      expectedTab = 1;
      reason = 'Cross-character hot-swap tool — keep handy in Tab 1.';
    } else if (isRunewordBase(it)) {
      expectedTab = 4;
      reason = `Runeword base (${it.openSockets ? `${it.openSockets}os` : 'Larzuk'} ${it.baseName}) belongs in Tab 4 (Runeword Bases).`;
    } else {
      // 3. Single-class items -> Class Personal Stash Locker (ignore Set full-set bonuses on cross-class set pieces like M'avina's Tenet)
      const cls = detectItemClass(it);
      const lockerChar = cls ? classLockers[cls] : undefined;
      if (cls && lockerChar && (it.quality !== 'set' || ['grim', 'orb', 'phlm', 'h2h', 'h2h2', 'pelt', 'head', 'abow', 'ajav', 'aspe'].includes(it.type))) {
        expectedChar = lockerChar;
        reason = `${cls}-specific ${it.baseName} — store in ${lockerChar}'s Personal Stash to keep Shared Stash lean.`;
      } else if (it.type === 'jewl') {
        expectedTab = 5;
        reason = isKeeperSocketJewel(it)
          ? 'Socket-worthy keeper jewel — store on the left side (x=0..5) of Tab 5 with Charms & Jewelry.'
          : 'Crafting junk jewel — stack on the right side (x=6..9) of Tab 5.';
      } else if (isCharmOrJewelry(it)) {
        expectedTab = 5;
        reason = 'Cross-class Charm / Ring / Amulet — store on the left side (x=0..5) of Tab 5.';
      } else if (it.quality === 'crafted') {
        expectedTab = 5;
        reason = 'Crafted item — keep on Tab 5 (left side) until equipped on a character.';
      } else if (it.kind === 'weapon' || it.type === 'shie' || it.type === 'ashd') {
        expectedTab = 2;
        reason = 'Cross-class Weapon / Shield belongs in Tab 2 (Shared Weapons & Shields).';
      } else {
        expectedTab = 3;
        reason = 'Cross-class Armor / Twink Kit piece belongs in Tab 3 (Shared Armor & Twink Box).';
      }
    }

    if (expectedChar) {
      actions.push({
        id: it.id,
        itemName: it.name,
        quality: it.quality,
        cells,
        fromLocation: formatSharedLoc(it),
        fromTab: tab,
        toLocation: `${expectedChar} Personal Stash`,
        toTab: null,
        action: 'MOVE_CHAR',
        reason,
      });
    } else if (expectedTab !== null) {
      projItems.set(expectedTab, (projItems.get(expectedTab) ?? 0) + 1);
      projCells.set(expectedTab, (projCells.get(expectedTab) ?? 0) + cells);
      if (expectedTab === tab) {
        inPlaceCount++;
      } else {
        const dstTitle = tabByNum.get(expectedTab)?.title ?? `Tab ${expectedTab}`;
        actions.push({
          id: it.id,
          itemName: it.name,
          quality: it.quality,
          cells,
          fromLocation: formatSharedLoc(it),
          fromTab: tab,
          toLocation: `Tab ${expectedTab} · ${dstTitle}`,
          toTab: expectedTab,
          action: 'MOVE_TAB',
          reason,
        });
      }
    }
  }

  // Personal stash audit: gently flag unrolled white runeword bases sitting in active characters' personal stashes
  const personalSuggestions: StashOrgAction[] = [];
  for (const ch of account.characters) {
    for (const it of ch.personalStash) {
      if (isRunewordBase(it)) {
        const cells = (it.w || 1) * (it.h || 1);
        personalSuggestions.push({
          id: it.id,
          itemName: it.name,
          quality: it.quality,
          cells,
          fromLocation: `${ch.name} Personal Stash (${it.x ?? 0},${it.y ?? 0})`,
          fromTab: null,
          toLocation: `Tab 4 · ${tabByNum.get(4)?.title ?? 'Runeword Bases'}`,
          toTab: 4,
          action: 'MOVE_TAB',
          reason: `Unrolled base (${it.openSockets ? `${it.openSockets}os` : '0os'} ${it.baseName}) in ${ch.name}'s personal stash — centralize in Tab 4 so all chars see it.`,
        });
      }
    }
  }

  // Sort actions neatly by source tab -> action priority (VENDOR first to free space, then MOVE_CHAR, then MOVE_TAB)
  const actOrder = { VENDOR: 0, MOVE_CHAR: 1, MOVE_TAB: 2 };
  actions.sort((a, b) => (a.fromTab ?? 9) - (b.fromTab ?? 9) || actOrder[a.action] - actOrder[b.action] || a.itemName.localeCompare(b.itemName));

  const tabs: StashTabBudget[] = tabRules.map((r) => {
    const cCells = curCells.get(r.tab) ?? 0;
    const pCells = projCells.get(r.tab) ?? 0;
    return {
      tab: r.tab,
      title: r.title,
      role: r.role,
      maxFillPct: r.maxFillPct,
      currentItems: curItems.get(r.tab) ?? 0,
      currentCells: cCells,
      projectedItems: projItems.get(r.tab) ?? 0,
      projectedCells: pCells,
      overBudgetNow: cCells > r.maxFillPct,
      overBudgetProjected: pCells > r.maxFillPct,
    };
  });

  const duplicateBases = [...baseCounts.entries()]
    .filter(([, n]) => n > 1)
    .map(([k, n]) => `${k} (×${n})`);

  const totalSharedItems = allShared.length;
  const misplacedCount = actions.length;
  const scorePct = totalSharedItems ? Math.round((inPlaceCount / totalSharedItems) * 100) : 100;

  return {
    totalSharedItems,
    inPlaceCount,
    misplacedCount,
    vendorCount,
    scorePct,
    craftJewelCount,
    maxCraftJewels,
    classLockers,
    tabs,
    actions,
    personalSuggestions,
    duplicateBases,
  };
}

/**
 * Keeps Shared Stash cleanup verdicts (`MOVE` / `KEEP` / `CRAFT` / `SELL`) in sync
 * with the live Stash Organization blueprint so both tabs show identical move targets
 * and automatically clear `MOVE` back to `KEEP` once an item reaches its home tab.
 */
export function syncCleanupWithStashOrg(
  account: AccountSnapshot,
  cleanup: CleanupItemAdvice[],
  org: StashOrgReport,
): CleanupItemAdvice[] {
  const sharedByLoc = new Map<string, ParsedItem>();
  for (const t of account.sharedStash?.tabs ?? []) {
    for (const it of t.items) {
      sharedByLoc.set(`${it.tab ?? t.tab}:${it.x ?? 0}:${it.y ?? 0}`, it);
    }
  }
  const personalByLoc = new Map<string, ParsedItem>();
  for (const ch of account.characters) {
    for (const it of ch.personalStash) {
      personalByLoc.set(`${ch.name}:${it.x ?? 0}:${it.y ?? 0}`, it);
    }
  }
  const actionById = new Map(org.actions.map((a) => [a.id, a]));
  const personalById = new Map(org.personalSuggestions.map((a) => [a.id, a]));

  return cleanup.map((c) => {
    if (c.owner && c.x !== undefined && c.y !== undefined) {
      const it = personalByLoc.get(`${c.owner}:${c.x}:${c.y}`);
      if (!it) return c;
      const act = personalById.get(it.id);
      if (act) {
        return {
          ...c,
          verdict: 'MOVE',
          target: act.toLocation,
          reason: act.reason,
        };
      }
      return c;
    }
    if (c.tab === undefined || c.x === undefined || c.y === undefined) return c;
    const it = sharedByLoc.get(`${c.tab}:${c.x}:${c.y}`);
    if (!it) return c;
    const act = actionById.get(it.id);
    if (act && (act.action === 'MOVE_CHAR' || act.action === 'MOVE_TAB')) {
      return {
        ...c,
        verdict: 'MOVE',
        target: act.toLocation,
      };
    }
    if (!act && c.verdict === 'MOVE') {
      const { target: _drop, ...rest } = c;
      return { ...rest, verdict: 'KEEP' };
    }
    return c;
  });
}
