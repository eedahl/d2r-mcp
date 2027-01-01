import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { u16 } from '../vendor/horadric/bits.js';
import { BREAKPOINTS, breakpointStatus, characterStats } from '../vendor/horadric/charstats.js';
import { parseStash, StashTabType } from '../vendor/horadric/d2i.js';
import { parseCharacter, type D2Character } from '../vendor/horadric/d2s.js';
import { describeItem } from '../vendor/horadric/describe.js';
import { GD } from '../vendor/horadric/gamedata.js';
import { ItemMode, Quality, StorePage, type D2Item } from '../vendor/horadric/item.js';
import { mercInfo } from '../vendor/horadric/merc.js';
import { computeIasBreakpoints } from './ias.js';
import type {
  AccountSnapshot,
  BreakpointSummary,
  DifficultyQuests,
  ItemContainer,
  ItemQualityName,
  ParsedCharacter,
  ParsedItem,
  SharedStashData,
  SkillEntry,
  StackableCategory,
  Tab6Entry,
} from './types.js';

const BODY_SLOTS: Record<number, string> = {
  1: 'Helm',
  2: 'Amulet',
  3: 'Armor',
  4: 'Weapon',
  5: 'Shield/Offhand',
  6: 'Ring (L)',
  7: 'Ring (R)',
  8: 'Belt',
  9: 'Boots',
  10: 'Gloves',
  11: 'Swap Weapon',
  12: 'Swap Offhand',
};

const QUALITY_MAP: Record<number, ItemQualityName> = {
  [Quality.Inferior]: 'low',
  [Quality.Normal]: 'normal',
  [Quality.Superior]: 'superior',
  [Quality.Magic]: 'magic',
  [Quality.Set]: 'set',
  [Quality.Rare]: 'rare',
  [Quality.Unique]: 'unique',
  [Quality.Crafted]: 'crafted',
};

export function normalizeName(name: string): string {
  // Upstream runes.txt uses internal key "Hysteria" for the Hustle runeword.
  return name.replace(/\bHysteria\b/g, 'Hustle');
}

export function resolveSaveDir(explicitDir?: string): string {
  const dir = explicitDir || process.env.D2R_SAVE_DIR;
  if (!dir) {
    throw new Error(
      'Save directory not specified. Pass --save-dir <path> or set the D2R_SAVE_DIR environment variable.',
    );
  }
  const resolved = resolve(dir);
  if (!existsSync(resolved)) {
    throw new Error(`Save directory does not exist: ${resolved}`);
  }
  return resolved;
}

function classifyStackable(code: string, name: string): { category: StackableCategory; runeNumber?: number } {
  const m = /^r(\d{2})$/.exec(code);
  if (m) return { category: 'rune', runeNumber: Number(m[1]) };
  const def = GD.items[code];
  if (def?.flags.includes('g') || /\b(Topaz|Ruby|Sapphire|Emerald|Diamond|Amethyst|Skull)\b/i.test(name)) {
    return { category: 'gem' };
  }
  if (/Key of (Terror|Hate|Destruction)/i.test(name)) return { category: 'key' };
  if (/Essence of /i.test(name) || /Token of Absolution/i.test(name)) return { category: 'essence' };
  if (/Worldstone Shard|Ire\b|Standard of Heroes|Mephisto's Brain|Baal's Eye|Diablo's Horn/i.test(name)) {
    return { category: 'shard' };
  }
  if (/Potion/i.test(name)) return { category: 'potion' };
  return { category: 'other' };
}

function extractNumber(lines: string[], pattern: RegExp): number | undefined {
  for (const line of lines) {
    const m = pattern.exec(line);
    if (m) return Number(m[1]);
  }
  return undefined;
}

function describeParsedItem(
  it: D2Item,
  owner: string,
  container: ItemContainer,
  extra: { tab?: number; slot?: string } = {},
): ParsedItem {
  const desc = describeItem(it);
  const rawLines = desc.lines.map((l) => normalizeName(l.text));
  const baseName = desc.baseName || it.def?.name || it.code;
  let name = normalizeName(desc.name || baseName);
  if (it.runeword && !name.includes('[')) {
    name = `${name} [${baseName}]`;
  }

  const quality: ItemQualityName = it.runeword
    ? 'runeword'
    : (QUALITY_MAP[it.quality ?? Quality.Normal] ?? 'normal');

  const totalSockets = it.socketCount ?? (it.socketed ? it.sockets.length : 0);
  const filledSockets = it.filledSockets ?? it.sockets.length;
  const openSockets = Math.max(0, totalSockets - filledSockets);
  const socketedItems = it.sockets.map((s) => normalizeName(describeItem(s).name || s.def?.name || s.code));

  const mods = desc.lines
    .filter((l) => l.kind === 'mod')
    .map((l) => normalizeName(l.text));

  const setBonusMods = desc.lines
    .filter((l) => l.kind === 'setbonus')
    .map((l) => {
      const txt = normalizeName(l.text);
      return l.bonus?.when ? `[${l.bonus.when}] ${txt}` : txt;
    });

  const defense = extractNumber(rawLines, /^Defense:\s*(\d+)/);
  const reqLevel = desc.requiredLevel || extractNumber(rawLines, /^Required Level:\s*(\d+)/);
  const reqStr = extractNumber(rawLines, /^Required Strength:\s*(\d+)/);
  const reqDex = extractNumber(rawLines, /^Required Dexterity:\s*(\d+)/);

  const idSeed = it.id ? it.id.toString(16) : `${it.code}-${container}-${extra.tab ?? 0}-${it.x}-${it.y}`;

  return {
    id: idSeed,
    name,
    baseName,
    code: it.code.trim(),
    type: it.def?.type ?? '',
    kind: it.def?.kind ?? 'misc',
    quality,
    itemLevel: it.itemLevel ?? 0,
    ethereal: Boolean(it.ethereal),
    runeword: Boolean(it.runeword),
    socketed: Boolean(it.socketed || totalSockets > 0),
    totalSockets,
    filledSockets,
    openSockets,
    socketedItems,
    defense,
    reqLevel,
    reqStr,
    reqDex,
    mods,
    ...(setBonusMods.length > 0 ? { setBonusMods } : {}),
    owner,
    container,
    slot: extra.slot,
    tab: extra.tab,
    x: container === 'equipped' || container === 'swap' || container === 'merc' ? undefined : it.x,
    y: container === 'equipped' || container === 'swap' || container === 'merc' ? undefined : it.y,
    w: it.def?.w ?? 1,
    h: it.def?.h ?? 1,
  };
}

function parseQuests(ch: D2Character): DifficultyQuests[] {
  const newHeader = ch.version >= 104;
  const charSize = newHeader ? 387 : 319;
  const questsBase = 16 + charSize + 10;
  const diffs: ('Normal' | 'Nightmare' | 'Hell')[] = ['Normal', 'Nightmare', 'Hell'];

  return diffs.map((difficulty, d) => {
    const word = (idx: number) => u16(ch.head, questsBase + d * 96 + idx * 2);
    const denWord = word(1);
    const radWord = word(9);
    // D2S Act 3 quest array order: 17 = Lam Esen's Tome, 20 = The Golden Bird
    const lamWord = word(17);
    const birdWord = word(20);
    const izualWord = word(25);
    const shenkWord = word(35);
    const anyaWord = word(37);
    const ancientsWord = word(39);
    const baalWord = word(40);
    const respecWord = word(41);

    const denOfEvil = (denWord & 0x0001) !== 0;
    const larzukUsed = (shenkWord & 0x0001) !== 0;
    const shenkSlain = larzukUsed || (shenkWord & 0x0020) !== 0 || (shenkWord & 0x0002) !== 0;
    const akaraRespecUsed = (respecWord & 0x0002) !== 0;

    return {
      difficulty,
      denOfEvil,
      radament: (radWord & 0x0001) !== 0,
      goldenBird: (birdWord & 0x0001) !== 0,
      lamEsen: (lamWord & 0x0001) !== 0,
      izual: (izualWord & 0x0001) !== 0,
      shenkSlain,
      larzukUsed,
      larzukAvailable: !larzukUsed && shenkSlain,
      anyaScroll: (anyaWord & 0x0001) !== 0,
      ancients: (ancientsWord & 0x0001) !== 0,
      baal: (baalWord & 0x0001) !== 0,
      akaraRespecUsed,
      akaraRespecAvailable: denOfEvil && !akaraRespecUsed,
    };
  });
}

function parseSkills(ch: D2Character): SkillEntry[] {
  const newHeader = ch.version >= 104;
  const flagsOff = 16 + (newHeader ? 4 : 20);
  const numSkills = ch.head[flagsOff + 6];
  const skillsStart = ch.statsAt.end + 2;

  const classSkills = Object.entries(GD.skills)
    .map(([id, def]) => ({ id: Number(id), ...def }))
    .filter((s) => s.cls === ch.classId)
    .sort((a, b) => a.id - b.id);

  const out: SkillEntry[] = [];
  for (let i = 0; i < Math.min(numSkills, classSkills.length); i++) {
    const pts = ch.head[skillsStart + i];
    if (pts > 0) {
      out.push({
        id: classSkills[i].id,
        name: classSkills[i].name,
        points: pts,
        tab: classSkills[i].page,
      });
    }
  }
  return out.sort((a, b) => b.points - a.points || a.id - b.id);
}

function extractHandStats(items: D2Item[]): {
  mf: number;
  fcr: number;
  fire: number;
  cold: number;
  lightning: number;
  poison: number;
} {
  let mf = 0;
  let fcr = 0;
  let fire = 0;
  let cold = 0;
  let lightning = 0;
  let poison = 0;
  for (const it of items) {
    const lines = describeItem(it)
      .lines.filter((l) => l.kind === 'mod')
      .map((l) => l.text);
    for (const l of lines) {
      const mMf = /(\d+)% Better Chance of Getting Magic Items/.exec(l);
      if (mMf) mf += Number(mMf[1]);
      const mFcr = /\+(\d+)% Faster Cast Rate/.exec(l);
      if (mFcr) fcr += Number(mFcr[1]);
      const mAll = /All Resistances \+(\d+)/.exec(l);
      if (mAll) {
        const v = Number(mAll[1]);
        fire += v;
        cold += v;
        lightning += v;
        poison += v;
      }
      const mF = /Fire Resist \+(\d+)%/.exec(l);
      if (mF) fire += Number(mF[1]);
      const mC = /Cold Resist \+(\d+)%/.exec(l);
      if (mC) cold += Number(mC[1]);
      const mL = /Lightning Resist \+(\d+)%/.exec(l);
      if (mL) lightning += Number(mL[1]);
      const mP = /Poison Resist \+(\d+)%/.exec(l);
      if (mP) poison += Number(mP[1]);
    }
  }
  return { mf, fcr, fire, cold, lightning, poison };
}

function computeSwapSummary(
  ch: D2Character,
  cs: ReturnType<typeof characterStats>,
  swapItems: ParsedItem[],
): ParsedCharacter['swapSummary'] {
  const mainHands = ch.items.filter(
    (i) => i.mode === ItemMode.Equipped && (i.bodyLoc === 4 || i.bodyLoc === 5),
  );
  const swapHands = ch.items.filter(
    (i) => i.mode === ItemMode.Equipped && (i.bodyLoc === 11 || i.bodyLoc === 12),
  );
  if (swapHands.length === 0) return undefined;

  const mainSt = extractHandStats(mainHands);
  const swapSt = extractHandStats(swapHands);

  const clampRes = (raw: number, cap: number) => Math.min(cap, Math.round(raw));
  const hellResists = {
    fire: clampRes(cs.fire.hell - mainSt.fire + swapSt.fire, cs.fire.max),
    cold: clampRes(cs.cold.hell - mainSt.cold + swapSt.cold, cs.cold.max),
    lightning: clampRes(cs.lightning.hell - mainSt.lightning + swapSt.lightning, cs.lightning.max),
    poison: clampRes(cs.poison.hell - mainSt.poison + swapSt.poison, cs.poison.max),
  };
  const swapFcr = Math.max(0, Math.round(cs.fcr - mainSt.fcr + swapSt.fcr));
  const swapMf = Math.max(0, Math.round(cs.magicFind - mainSt.mf + swapSt.mf));

  const mainResSum = cs.fire.hell + cs.cold.hell + cs.lightning.hell + cs.poison.hell;
  const swapResSum = hellResists.fire + hellResists.cold + hellResists.lightning + hellResists.poison;
  const likelyOnMfSwap =
    Math.round(cs.magicFind) >= swapMf &&
    (swapResSum - mainResSum >= 40 || swapFcr - Math.round(cs.fcr) >= 20);

  return {
    items: swapItems.map((i) => i.name),
    fcr: swapFcr,
    magicFind: swapMf,
    hellResists,
    likelyOnMfSwap,
  };
}

export function loadCharacterFile(filePath: string): ParsedCharacter {
  const data = new Uint8Array(readFileSync(filePath));
  const mtimeIso = statSync(filePath).mtime.toISOString();
  const fileName = filePath.split(/[\\/]/).pop() ?? filePath;
  const ch = parseCharacter(data, fileName);
  const cs = characterStats(ch);

  const equipped: ParsedItem[] = [];
  const swap: ParsedItem[] = [];
  const inventory: ParsedItem[] = [];
  const cube: ParsedItem[] = [];
  const personalStash: ParsedItem[] = [];

  for (const it of ch.items) {
    if (it.mode === ItemMode.Equipped) {
      const slot = BODY_SLOTS[it.bodyLoc] ?? `Slot ${it.bodyLoc}`;
      if (it.bodyLoc === 11 || it.bodyLoc === 12) {
        swap.push(describeParsedItem(it, ch.name, 'swap', { slot }));
      } else {
        equipped.push(describeParsedItem(it, ch.name, 'equipped', { slot }));
      }
    } else if (it.mode === ItemMode.Stored) {
      if (it.page === StorePage.Inventory) {
        inventory.push(describeParsedItem(it, ch.name, 'inventory'));
      } else if (it.page === StorePage.Cube) {
        cube.push(describeParsedItem(it, ch.name, 'cube'));
      } else if (it.page === StorePage.Stash) {
        personalStash.push(describeParsedItem(it, ch.name, 'personal_stash'));
      }
    }
  }

  const mercItems = ch.mercItems.map((it) =>
    describeParsedItem(it, ch.name, 'merc', { slot: BODY_SLOTS[it.bodyLoc] ?? `Merc ${it.bodyLoc}` }),
  );
  const mInfo = mercInfo(ch);

  const skills = parseSkills(ch);
  let classSkillBonus = 0;
  const clsSkillRe = new RegExp(`\\+(\\d+) to ${ch.className} Skill Levels`, 'i');
  for (const it of equipped) {
    for (const m of it.mods) {
      const mAll = /\+(\d+) to All Skills/i.exec(m);
      if (mAll) classSkillBonus += Number(mAll[1]);
      const mCls = clsSkillRe.exec(m);
      if (mCls) classSkillBonus += Number(mCls[1]);
    }
  }

  const tables = BREAKPOINTS[ch.className] ?? [];
  const breakpoints: BreakpointSummary[] = [
    ...tables.map((tbl) => {
      const val = tbl.stat === 'fcr' ? cs.fcr : tbl.stat === 'fhr' ? cs.fhr : cs.fbr;
      const st = breakpointStatus(tbl, val);
      return {
        stat: tbl.stat,
        variant: tbl.variant,
        value: val,
        currentBp: tbl.pct[st.index],
        frames: st.frames,
        nextBp: st.next?.pct,
        nextFrames: st.next?.frames,
        needForNext: st.next?.need,
      };
    }),
    ...computeIasBreakpoints(ch.className, equipped, swap, skills, cs.ias, classSkillBonus),
  ];

  const makeRes = (key: 'normal' | 'nightmare' | 'hell') => ({
    fire: cs.fire[key],
    cold: cs.cold[key],
    lightning: cs.lightning[key],
    poison: cs.poison[key],
    caps: {
      fire: cs.fire.max,
      cold: cs.cold.max,
      lightning: cs.lightning.max,
      poison: cs.poison.max,
    },
  });

  const swapSummary = computeSwapSummary(ch, cs, swap);

  return {
    name: ch.name,
    fileName,
    mtimeIso,
    version: ch.version,
    className: ch.className,
    level: ch.level,
    hardcore: ch.hardcore,
    expansion: ch.expansion,
    gameVersion: ch.gameVersion,
    gold: {
      inventory: ch.stats['gold'] ?? 0,
      stash: ch.stats['goldbank'] ?? 0,
    },
    baseStats: {
      strength: ch.stats['strength'] ?? 0,
      dexterity: ch.stats['dexterity'] ?? 0,
      vitality: ch.stats['vitality'] ?? 0,
      energy: ch.stats['energy'] ?? 0,
      unusedStats: ch.stats['statpts'] ?? 0,
      unusedSkills: ch.stats['newskills'] ?? 0,
    },
    totalStats: {
      strength: Math.round(cs.strength),
      dexterity: Math.round(cs.dexterity),
      vitality: Math.round(cs.vitality),
      energy: Math.round(cs.energy),
      life: cs.life,
      mana: cs.mana,
      defense: cs.defense,
      attackRating: cs.attackRating,
      fcr: Math.round(cs.fcr),
      fhr: Math.round(cs.fhr),
      fbr: Math.round(cs.fbr),
      frw: Math.round(cs.frw),
      ias: Math.round(cs.ias),
      magicFind: Math.round(cs.magicFind),
      swapMagicFind: swapSummary?.magicFind ?? Math.round(cs.magicFind),
      goldFind: Math.round(cs.goldFind),
      crushingBlow: Math.round(cs.crushingBlow),
      deadlyStrike: Math.round(cs.deadlyStrike),
      openWounds: Math.round(cs.openWounds),
      lifeLeech: Math.round(cs.lifeLeech),
      manaLeech: Math.round(cs.manaLeech),
      physDrPct: Math.round(cs.physPct),
      allSkills: Math.round(cs.allSkills),
    },
    resists: {
      normal: makeRes('normal'),
      nightmare: makeRes('nightmare'),
      hell: makeRes('hell'),
    },
    swapSummary,
    breakpoints,
    quests: parseQuests(ch),
    skills,
    merc: ch.hasMerc
      ? {
          alive: !ch.merc?.dead,
          name: mInfo?.name ?? 'Mercenary',
          description: mInfo ? `Act ${mInfo.act} ${mInfo.className} (${mInfo.role || mInfo.difficulty})` : 'Mercenary',
          level: mInfo?.level,
          items: mercItems,
        }
      : undefined,
    equipped,
    swap,
    inventory,
    cube,
    personalStash,
    warnings: ch.warnings,
  };
}

const STASH_CANDIDATES = [
  'ModernSharedStashSoftCoreV2.d2i',
  'SharedStashSoftCoreV2.d2i',
  'ModernSharedStashHardCoreV2.d2i',
  'SharedStashHardCoreV2.d2i',
];

export function loadSharedStash(saveDir: string, explicitFile?: string): SharedStashData | undefined {
  const fileName = explicitFile ?? STASH_CANDIDATES.find((f) => existsSync(join(saveDir, f)));
  if (!fileName) return undefined;
  const fullPath = join(saveDir, fileName);
  if (!existsSync(fullPath)) return undefined;

  const data = new Uint8Array(readFileSync(fullPath));
  const mtimeIso = statSync(fullPath).mtime.toISOString();
  const stash = parseStash(data, fileName);

  const tabs: { tab: number; name: string; items: ParsedItem[] }[] = [];
  const tab6: Tab6Entry[] = [];
  let gold = 0;

  stash.tabs.forEach((t, idx) => {
    gold += t.gold ?? 0;
    if (t.type === StashTabType.Chronicle) return;
    const isAdvanced = t.type === StashTabType.Advanced;

    if (isAdvanced) {
      for (const it of t.items) {
        const qty = it.advancedStackSize ?? 0;
        if (qty <= 0) continue;
        const code = it.code.trim();
        const name = normalizeName(it.def?.name ?? code);
        const { category, runeNumber } = classifyStackable(code, name);
        tab6.push({ code, name, quantity: qty, category, runeNumber });
      }
    } else {
      const tabNum = idx + 1;
      const items = t.items
        .map((it) => describeParsedItem(it, 'Shared Stash', 'shared_stash', { tab: tabNum }))
        .sort((a, b) => (a.x ?? 0) - (b.x ?? 0) || (a.y ?? 0) - (b.y ?? 0));
      tabs.push({ tab: tabNum, name: `Tab ${tabNum}`, items });
    }
  });

  // Sort Tab 6 cleanly: runes descending by tier, then gems, keys, essences, shards, potions, other
  const catOrder: Record<StackableCategory, number> = {
    rune: 0,
    key: 1,
    essence: 2,
    shard: 3,
    gem: 4,
    potion: 5,
    other: 6,
  };
  tab6.sort(
    (a, b) =>
      catOrder[a.category] - catOrder[b.category] ||
      (b.runeNumber ?? 0) - (a.runeNumber ?? 0) ||
      a.name.localeCompare(b.name),
  );

  return { fileName, mtimeIso, gold, tabs, tab6 };
}

export function loadAccount(explicitSaveDir?: string): AccountSnapshot {
  const saveDir = resolveSaveDir(explicitSaveDir);
  const files = readdirSync(saveDir)
    .filter((f) => f.toLowerCase().endsWith('.d2s'))
    .sort();

  const characters = files
    .map((f) => loadCharacterFile(join(saveDir, f)))
    .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name));

  const sharedStash = loadSharedStash(saveDir);

  return {
    generatedAt: new Date().toISOString(),
    saveDir,
    characters,
    sharedStash,
  };
}

export function formatItemLocation(it: ParsedItem): string {
  if (it.container === 'shared_stash') {
    return `Shared T${it.tab ?? '?'} (${it.x ?? 0},${it.y ?? 0})`;
  }
  if (it.container === 'equipped' || it.container === 'swap' || it.container === 'merc') {
    return `${it.owner} [${it.container}: ${it.slot ?? ''}]`;
  }
  return `${it.owner} ${it.container.replace('_', ' ')} (${it.x ?? 0},${it.y ?? 0})`;
}

export function getAllItems(account: AccountSnapshot): ParsedItem[] {
  const out: ParsedItem[] = [];
  for (const ch of account.characters) {
    out.push(...ch.equipped, ...ch.swap, ...ch.inventory, ...ch.cube, ...ch.personalStash);
    if (ch.merc) out.push(...ch.merc.items);
  }
  if (account.sharedStash) {
    for (const t of account.sharedStash.tabs) {
      out.push(...t.items);
    }
  }
  return out;
}
