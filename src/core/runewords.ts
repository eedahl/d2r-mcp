import { GD, isType, itemDef } from '../vendor/horadric/gamedata.js';
import { propLines, propStatsAt } from '../vendor/horadric/describe.js';
import type { ItemStat } from '../vendor/horadric/item.js';
import { formatItemLocation, getAllItems, normalizeName } from './parser.js';
import type { AccountSnapshot, BaseCandidate, ParsedItem, RunewordMatch, RunewordReport } from './types.js';

function slotForRunewordTypes(itypes: string[]): 'weapon' | 'helm' | 'shield' {
  const all = new Set(itypes.flatMap((t) => GD.types[t]?.all ?? [t]));
  if (all.has('weap')) return 'weapon';
  if (all.has('shld') && !all.has('tors') && !all.has('helm')) return 'shield';
  return 'helm';
}

function runewordSocketStats(runes: string[], slot: 'weapon' | 'helm' | 'shield'): ItemStat[] {
  const out: ItemStat[] = [];
  for (const r of runes) {
    for (const m of GD.gems[r]?.[slot] ?? []) {
      out.push(...propStatsAt(m.code, m.param, m.min, m.max, m.min).stats);
    }
  }
  return out;
}

function runewordReqLevel(runes: string[]): number {
  let max = 0;
  for (const r of runes) {
    const req = GD.items[r]?.levelReq ?? 0;
    if (req > max) max = req;
  }
  return max;
}

const RUNE_NAMES: Record<string, string> = {
  r01: 'El', r02: 'Eld', r03: 'Tir', r04: 'Nef', r05: 'Eth', r06: 'Ith',
  r07: 'Tal', r08: 'Ral', r09: 'Ort', r10: 'Thul', r11: 'Amn', r12: 'Sol',
  r13: 'Shael', r14: 'Dol', r15: 'Hel', r16: 'Io', r17: 'Lum', r18: 'Ko',
  r19: 'Fal', r20: 'Lem', r21: 'Pul', r22: 'Um', r23: 'Mal', r24: 'Ist',
  r25: 'Gul', r26: 'Vex', r27: 'Ohm', r28: 'Lo', r29: 'Sur', r30: 'Ber',
  r31: 'Jah', r32: 'Cham', r33: 'Zod',
};

const RUNE_ORDER = Object.keys(RUNE_NAMES);

function prevRuneCode(code: string): { prev: string; needed: number } | undefined {
  const idx = RUNE_ORDER.indexOf(code);
  if (idx <= 0) return undefined;
  // El(01)..Lem(20) require 3x to cube up; Pul(21)..Cham(32) require 2x
  const needed = idx <= 20 ? 3 : 2;
  return { prev: RUNE_ORDER[idx - 1], needed };
}

function collectRuneCounts(account: AccountSnapshot): Record<string, number> {
  const counts: Record<string, number> = {};
  if (account.sharedStash) {
    for (const entry of account.sharedStash.tab6) {
      if (entry.category === 'rune') {
        counts[entry.code] = (counts[entry.code] ?? 0) + entry.quantity;
      }
    }
  }
  // Also count loose runes in shared tabs or character stashes/inventories
  for (const it of getAllItems(account)) {
    if (RUNE_NAMES[it.code] && it.container !== 'equipped' && it.container !== 'swap' && it.container !== 'merc') {
      counts[it.code] = (counts[it.code] ?? 0) + 1;
    }
  }
  return counts;
}

function collectBaseItems(account: AccountSnapshot): ParsedItem[] {
  return getAllItems(account).filter(
    (it) =>
      !it.runeword &&
      (it.quality === 'normal' || it.quality === 'superior' || it.quality === 'low') &&
      (it.kind === 'weapon' || it.kind === 'armor') &&
      it.container !== 'equipped' &&
      it.container !== 'swap' &&
      it.container !== 'merc',
  );
}

function itemMaxSockets(it: ParsedItem): number {
  const def = itemDef(it.code);
  if (!def || !def.gemSockets) return 0;
  const typeDef = GD.types[def.type];
  if (!typeDef?.maxSockets?.length) return def.gemSockets;
  // maxSockets is [ilvl<=25, ilvl<=40, ilvl>=41]
  const ilvl = it.itemLevel || 85;
  const bucket = ilvl <= 25 ? 0 : ilvl <= 40 ? 1 : 2;
  const typeCap = typeDef.maxSockets[Math.min(bucket, typeDef.maxSockets.length - 1)] ?? def.gemSockets;
  return Math.min(def.gemSockets, typeCap);
}

function toBaseCandidate(it: ParsedItem, needsLarzuk: boolean): BaseCandidate {
  return {
    id: it.id,
    name: it.name,
    baseName: it.baseName,
    code: it.code,
    owner: it.owner,
    location: formatItemLocation(it),
    ethereal: it.ethereal,
    openSockets: it.openSockets,
    maxSockets: itemMaxSockets(it),
    needsLarzuk,
    defense: it.defense,
  };
}

function evaluateRuneAvailability(
  neededCodes: string[],
  stock: Record<string, number>,
  allowCubeUp: boolean,
): { missing: string[]; usesCubeUp: boolean; cubeNotes: string[] } {
  const avail: Record<string, number> = { ...stock };
  const missing: string[] = [];
  const cubeNotes: string[] = [];
  let usesCubeUp = false;

  // First pass: satisfy direct matches
  const remaining: string[] = [];
  for (const r of neededCodes) {
    if ((avail[r] ?? 0) > 0) {
      avail[r]--;
    } else {
      remaining.push(r);
    }
  }

  // Second pass: try 1-tier cube-up for missing runes
  for (const r of remaining) {
    if (allowCubeUp) {
      const prev = prevRuneCode(r);
      if (prev && (avail[prev.prev] ?? 0) >= prev.needed) {
        avail[prev.prev] -= prev.needed;
        usesCubeUp = true;
        cubeNotes.push(`Cube ${prev.needed}x ${RUNE_NAMES[prev.prev]} -> 1x ${RUNE_NAMES[r]}`);
        continue;
      }
    }
    missing.push(r);
  }

  return { missing, usesCubeUp, cubeNotes };
}

export function matchRunewords(
  account: AccountSnapshot,
  options: { allowCubeUp?: boolean; filterName?: string } = {},
): RunewordReport {
  const allowCubeUp = options.allowCubeUp ?? true;
  const filterLower = options.filterName?.toLowerCase();

  const rawCounts = collectRuneCounts(account);
  const namedRuneCounts: Record<string, number> = {};
  for (const code of [...RUNE_ORDER].reverse()) {
    if ((rawCounts[code] ?? 0) > 0) {
      namedRuneCounts[RUNE_NAMES[code]] = rawCounts[code];
    }
  }

  const bases = collectBaseItems(account);
  const readyNow: RunewordMatch[] = [];
  const needBase: RunewordMatch[] = [];
  const oneRuneAway: RunewordMatch[] = [];

  for (const rw of GD.runewords) {
    if (!rw.complete || rw.runes.length === 0) continue;
    const rwName = normalizeName(rw.name);
    if (filterLower && !rwName.toLowerCase().includes(filterLower)) continue;

    const { missing, usesCubeUp, cubeNotes } = evaluateRuneAvailability(rw.runes, rawCounts, allowCubeUp);
    if (missing.length > 1) continue;

    const matchingBases: BaseCandidate[] = [];
    const larzukBases: BaseCandidate[] = [];

    for (const b of bases) {
      const fitsType = rw.itypes.some((t) => isType(b.code, t));
      if (!fitsType) continue;

      if (b.filledSockets === 0 && b.openSockets === rw.runes.length) {
        matchingBases.push(toBaseCandidate(b, false));
      } else if (b.totalSockets === 0 && itemMaxSockets(b) === rw.runes.length) {
        larzukBases.push(toBaseCandidate(b, true));
      }
    }

    const fixedStats = runewordSocketStats(rw.runes, slotForRunewordTypes(rw.itypes));
    const mods = propLines(rw.props, fixedStats).map((l) => l.text);

    const entry: RunewordMatch = {
      name: rwName,
      runes: rw.runes.map((c) => RUNE_NAMES[c] ?? c),
      runeCount: rw.runes.length,
      reqLevel: runewordReqLevel(rw.runes),
      itemTypes: rw.itypes.map((t) => GD.types[t]?.name ?? t),
      mods,
      status: missing.length === 1 ? 'one_rune_away' : matchingBases.length > 0 ? 'ready_now' : 'need_base',
      usesCubeUp,
      cubeNotes,
      missingRune: missing.length === 1 ? (RUNE_NAMES[missing[0]] ?? missing[0]) : undefined,
      matchingBases,
      larzukBases,
    };

    if (entry.status === 'ready_now') readyNow.push(entry);
    else if (entry.status === 'need_base') needBase.push(entry);
    else oneRuneAway.push(entry);
  }

  const byPower = (a: RunewordMatch, b: RunewordMatch) => b.runeCount - a.runeCount || a.name.localeCompare(b.name);
  readyNow.sort(byPower);
  needBase.sort(byPower);
  oneRuneAway.sort((a, b) => Number(b.matchingBases.length > 0) - Number(a.matchingBases.length > 0) || byPower(a, b));

  return {
    runeCounts: namedRuneCounts,
    readyNow,
    needBase,
    oneRuneAway,
  };
}
