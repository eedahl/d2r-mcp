import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { formatItemLocation, getAllItems } from './parser.js';
import type { AccountSnapshot, ParsedItem, SnapshotDiff } from './types.js';

export function resolveSnapshotDir(explicitDir?: string): string {
  const dir = explicitDir || process.env.D2R_SNAPSHOT_DIR || join(homedir(), '.cache', 'd2r-mcp', 'snapshots');
  return resolve(dir);
}

export function saveSnapshot(account: AccountSnapshot, explicitDir?: string): string {
  const dir = resolveSnapshotDir(explicitDir);
  mkdirSync(dir, { recursive: true });
  const stamp = account.generatedAt.replace(/[:.]/g, '-');
  const filePath = join(dir, `snapshot-${stamp}.json`);
  writeFileSync(filePath, JSON.stringify(account, null, 2), 'utf8');
  writeFileSync(join(dir, 'latest.json'), JSON.stringify(account, null, 2), 'utf8');
  return filePath;
}

export function loadLatestSnapshot(explicitDir?: string): AccountSnapshot | undefined {
  const dir = resolveSnapshotDir(explicitDir);
  const latestPath = join(dir, 'latest.json');
  if (existsSync(latestPath)) {
    return JSON.parse(readFileSync(latestPath, 'utf8')) as AccountSnapshot;
  }
  if (!existsSync(dir)) return undefined;
  const files = readdirSync(dir)
    .filter((f) => f.startsWith('snapshot-') && f.endsWith('.json'))
    .sort();
  if (files.length === 0) return undefined;
  return JSON.parse(readFileSync(join(dir, files[files.length - 1]), 'utf8')) as AccountSnapshot;
}

function itemFingerprint(it: ParsedItem): string {
  // Unique item id is stable across moves in D2R saves!
  return `${it.id}|${it.code}|${it.name}`;
}

function completedQuestLabels(ch: AccountSnapshot['characters'][number]): Set<string> {
  const set = new Set<string>();
  for (const q of ch.quests) {
    const p = q.difficulty;
    if (q.denOfEvil) set.add(`${p} Den of Evil`);
    if (q.radament) set.add(`${p} Radament`);
    if (q.goldenBird) set.add(`${p} Golden Bird`);
    if (q.lamEsen) set.add(`${p} Lam Esen`);
    if (q.izual) set.add(`${p} Izual`);
    if (q.shenkSlain) set.add(`${p} Shenk`);
    if (q.larzukUsed) set.add(`${p} Larzuk Socket Used`);
    if (q.anyaScroll) set.add(`${p} Anya Scroll`);
    if (q.ancients) set.add(`${p} Ancients`);
    if (q.baal) set.add(`${p} Baal`);
  }
  return set;
}

export function diffSnapshots(previous: AccountSnapshot, current: AccountSnapshot): SnapshotDiff {
  const sharedGoldDelta = (current.sharedStash?.gold ?? 0) - (previous.sharedStash?.gold ?? 0);

  const prevChars = new Map(previous.characters.map((c) => [c.name, c]));
  const newCharacters: string[] = [];
  const characterChanges: SnapshotDiff['characterChanges'] = [];

  for (const ch of current.characters) {
    const old = prevChars.get(ch.name);
    if (!old) {
      newCharacters.push(`${ch.name} (L${ch.level} ${ch.className})`);
      continue;
    }
    const oldQuests = completedQuestLabels(old);
    const curQuests = completedQuestLabels(ch);
    const newlyCompletedQuests = [...curQuests].filter((q) => !oldQuests.has(q));

    const oldEq = new Set(old.equipped.map((i) => `${i.slot}: ${i.name}`));
    const curEq = new Set(ch.equipped.map((i) => `${i.slot}: ${i.name}`));
    const equippedAdded = [...curEq].filter((x) => !oldEq.has(x));
    const equippedRemoved = [...oldEq].filter((x) => !curEq.has(x));

    if (
      ch.level !== old.level ||
      newlyCompletedQuests.length > 0 ||
      equippedAdded.length > 0 ||
      equippedRemoved.length > 0
    ) {
      characterChanges.push({
        name: ch.name,
        levelDelta: ch.level - old.level,
        oldLevel: old.level,
        newLevel: ch.level,
        newlyCompletedQuests,
        equippedAdded,
        equippedRemoved,
      });
    }
  }

  // Diff items across entire account by stable D2R item ID
  const prevByFp = new Map<string, ParsedItem>();
  for (const it of getAllItems(previous)) {
    prevByFp.set(itemFingerprint(it), it);
  }
  const curByFp = new Map<string, ParsedItem>();
  for (const it of getAllItems(current)) {
    curByFp.set(itemFingerprint(it), it);
  }

  const itemsAdded: SnapshotDiff['itemsAdded'] = [];
  const itemsRemoved: SnapshotDiff['itemsRemoved'] = [];
  const itemsMoved: SnapshotDiff['itemsMoved'] = [];

  for (const [fp, it] of curByFp) {
    const old = prevByFp.get(fp);
    if (!old) {
      itemsAdded.push({
        name: it.name,
        baseName: it.baseName,
        quality: it.quality,
        location: formatItemLocation(it),
        itemLevel: it.itemLevel,
        ethereal: it.ethereal,
        openSockets: it.openSockets,
        totalSockets: it.totalSockets,
        mods: it.mods.slice(0, 8),
      });
    } else {
      const from = formatItemLocation(old);
      const to = formatItemLocation(it);
      if (old.owner !== it.owner || old.container !== it.container || old.tab !== it.tab) {
        itemsMoved.push({ name: it.name, from, to });
      }
    }
  }

  for (const [fp, old] of prevByFp) {
    if (!curByFp.has(fp)) {
      itemsRemoved.push({ name: old.name, quality: old.quality, location: formatItemLocation(old) });
    }
  }

  // Tab 6 stackable deltas
  const prevTab6 = new Map((previous.sharedStash?.tab6 ?? []).map((e) => [e.code, e]));
  const curTab6 = new Map((current.sharedStash?.tab6 ?? []).map((e) => [e.code, e]));
  const allCodes = new Set([...prevTab6.keys(), ...curTab6.keys()]);
  const tab6Deltas: SnapshotDiff['tab6Deltas'] = [];

  for (const code of allCodes) {
    const oldQty = prevTab6.get(code)?.quantity ?? 0;
    const newQty = curTab6.get(code)?.quantity ?? 0;
    if (oldQty !== newQty) {
      const meta = curTab6.get(code) ?? prevTab6.get(code)!;
      tab6Deltas.push({
        name: meta.name,
        category: meta.category,
        oldQty,
        newQty,
        delta: newQty - oldQty,
      });
    }
  }
  tab6Deltas.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta) || a.name.localeCompare(b.name));

  return {
    previousTimestamp: previous.generatedAt,
    currentTimestamp: current.generatedAt,
    sharedGoldDelta,
    newCharacters,
    characterChanges,
    itemsAdded,
    itemsRemoved,
    itemsMoved,
    tab6Deltas,
  };
}
