#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { diffSnapshots, loadLatestSnapshot, saveSnapshot } from './core/diff.js';
import { writeDashboardHtml } from './core/html.js';
import { formatItemLocation, loadAccount } from './core/parser.js';
import { matchRunewords } from './core/runewords.js';
import { searchItems } from './core/search.js';
import { auditStashOrganization } from './core/stash-org.js';
import { resolveDashboardAdvice } from './core/triage.js';
import type { DashboardAdvice } from './core/types.js';
import { startMcpServer } from './mcp/server.js';

function getFlag(args: string[], flag: string): string | undefined {
  const i = args.indexOf(flag);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : undefined;
}

function hasFlag(args: string[], flag: string): boolean {
  return args.includes(flag);
}

function printHelp(): void {
  console.log(`d2r-mcp — Diablo II: Resurrected (Reign of the Warlock v105) CLI & MCP Server

Usage:
  d2r-mcp [serve]                          Start stdio MCP server (default)
  d2r-mcp overview [--save-dir <dir>] [--json]
  d2r-mcp char <name> [--save-dir <dir>] [--json]
  d2r-mcp stash [--tab 1-6] [--save-dir <dir>] [--json]
  d2r-mcp stash-audit [--advice <advice.json>] [--save-dir <dir>] [--json]
  d2r-mcp search <query> [--owner <name>] [--save-dir <dir>] [--json]
  d2r-mcp runewords [--near] [--no-cube] [--filter <name>] [--save-dir <dir>] [--json]
  d2r-mcp diff [--save] [--save-dir <dir>] [--snapshot-dir <dir>] [--json]
  d2r-mcp html [--out <file>] [--advice <advice.json>] [--save-dir <dir>]

Environment:
  D2R_SAVE_DIR       Path to D2R save directory containing *.d2s & *.d2i
  D2R_SNAPSHOT_DIR   Directory for drop-diff snapshots (default: ~/.cache/d2r-mcp/snapshots)
`);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const cmd = args[0] ?? 'serve';

  if (cmd === '-h' || cmd === '--help' || cmd === 'help') {
    printHelp();
    return;
  }

  if (cmd === 'serve') {
    await startMcpServer();
    return;
  }

  const saveDir = getFlag(args, '--save-dir');
  const snapshotDir = getFlag(args, '--snapshot-dir');
  const asJson = hasFlag(args, '--json');
  const account = loadAccount(saveDir);

  if (cmd === 'overview') {
    if (asJson) {
      console.log(JSON.stringify(account, null, 2));
      return;
    }
    const sharedCount = (account.sharedStash?.tabs ?? []).reduce((n, t) => n + t.items.length, 0);
    console.log(`D2R Account (${account.saveDir})`);
    console.log(`Shared Stash: ${sharedCount} items | Gold: ${(account.sharedStash?.gold ?? 0).toLocaleString()}\n`);
    for (const c of account.characters) {
      const h = c.resists.hell;
      const anya = c.quests.filter((q) => q.anyaScroll).length;
      const larzuk = c.quests.filter((q) => q.larzukAvailable).map((q) => q.difficulty[0]).join('') || '-';
      const swapTag = c.swapSummary?.likelyOnMfSwap
        ? ` [ON MF SWAP? Swap: ${c.swapSummary.items.join(' + ')}]`
        : '';
      console.log(
        `${c.name.padEnd(12)} L${String(c.level).padEnd(3)} ${c.className.padEnd(12)} | Hell Res ${h.fire}/${h.cold}/${h.lightning}/${h.poison} | FCR ${c.totalStats.fcr}% FHR ${c.totalStats.fhr}% IAS ${c.totalStats.ias}% MF ${c.totalStats.magicFind}% | Anya ${anya}/3 Larzuk ${larzuk}${swapTag}`,
      );
    }
    return;
  }

  if (cmd === 'char') {
    const target = args[1];
    if (!target) throw new Error('Usage: d2r-mcp char <name>');
    const ch = account.characters.find((c) => c.name.toLowerCase() === target.toLowerCase());
    if (!ch) throw new Error(`Character "${target}" not found. Available: ${account.characters.map((c) => c.name).join(', ')}`);
    if (asJson) {
      console.log(JSON.stringify(ch, null, 2));
      return;
    }
    console.log(`${ch.name} — L${ch.level} ${ch.className}`);
    console.log(`Base Stats: Str ${ch.baseStats.strength} | Dex ${ch.baseStats.dexterity} | Vit ${ch.baseStats.vitality} | Ene ${ch.baseStats.energy}`);
    console.log(`Life ${ch.totalStats.life} | Mana ${ch.totalStats.mana} | MF ${ch.totalStats.magicFind}% (swap ${ch.totalStats.swapMagicFind}%) | FCR ${ch.totalStats.fcr}% | FHR ${ch.totalStats.fhr}% | IAS ${ch.totalStats.ias}%`);
    const h = ch.resists.hell;
    console.log(`Hell Resists: FR ${h.fire} / CR ${h.cold} / LR ${h.lightning} / PR ${h.poison}`);
    if (ch.swapSummary) {
      const sh = ch.swapSummary.hellResists;
      console.log(
        `Swap Loadout: ${ch.swapSummary.items.join(' + ')} | Swap FCR ${ch.swapSummary.fcr}% | Swap MF ${ch.swapSummary.magicFind}% | Swap Hell Res ${sh.fire}/${sh.cold}/${sh.lightning}/${sh.poison}${ch.swapSummary.likelyOnMfSwap ? ' [ON MF SWAP]' : ''}`,
      );
    }
    console.log('\nEquipped:');
    for (const i of [...ch.equipped, ...ch.swap]) {
      console.log(`  [${i.slot}] ${i.name}${i.ethereal ? ' (ETH)' : ''}${i.totalSockets ? ` (${i.filledSockets}/${i.totalSockets}os)` : ''}`);
    }
    if (ch.merc) {
      console.log(`\nMerc (${ch.merc.name} — ${ch.merc.description}):`);
      for (const i of ch.merc.items) console.log(`  [${i.slot}] ${i.name}`);
    }
    return;
  }

  if (cmd === 'stash') {
    const tabArg = getFlag(args, '--tab');
    const tabNum = tabArg ? Number(tabArg) : undefined;
    const st = account.sharedStash;
    if (!st) throw new Error('No shared stash file found.');
    if (asJson) {
      console.log(JSON.stringify(st, null, 2));
      return;
    }
    if (tabNum === 6) {
      for (const e of st.tab6) console.log(`[${e.category.padEnd(7)}] ${e.name} x${e.quantity}`);
      return;
    }
    for (const t of st.tabs) {
      if (tabNum && t.tab !== tabNum) continue;
      console.log(`\n=== Tab ${t.tab} (${t.items.length} items) ===`);
      for (const it of t.items) {
        console.log(`  (${it.x},${it.y}) ${it.name}${it.ethereal ? ' [ETH]' : ''}${it.totalSockets ? ` [${it.filledSockets}/${it.totalSockets}os]` : ''}`);
      }
    }
    if (!tabNum) {
      console.log(`\n=== Tab 6 Non-Zero Stackables (${st.tab6.length}) ===`);
      const runes = st.tab6.filter((e) => e.category === 'rune').map((e) => `${e.name.replace(' Rune', '')}x${e.quantity}`);
      console.log('  Runes:', runes.join(', '));
    }
    return;
  }

  if (cmd === 'search') {
    const q = args[1] && !args[1].startsWith('--') ? args[1] : undefined;
    const owner = getFlag(args, '--owner');
    const hits = searchItems(account, { query: q, owner });
    if (asJson) {
      console.log(JSON.stringify(hits, null, 2));
      return;
    }
    console.log(`Found ${hits.length} item(s):`);
    for (const h of hits) {
      console.log(`  ${h.item.name} — ${formatItemLocation(h.item)}`);
    }
    return;
  }

  if (cmd === 'runewords') {
    const report = matchRunewords(account, {
      allowCubeUp: !hasFlag(args, '--no-cube'),
      filterName: getFlag(args, '--filter'),
    });
    if (asJson) {
      console.log(JSON.stringify(report, null, 2));
      return;
    }
    console.log(`Ready Now (${report.readyNow.length}):`);
    for (const rw of report.readyNow) {
      const b = rw.matchingBases.slice(0, 2).map((x) => `${x.openSockets}os ${x.baseName} @ ${x.location}`).join(', ');
      console.log(`  ${rw.name.padEnd(20)} [${rw.runes.join('+')}] -> ${b}${rw.cubeNotes.length ? ` (${rw.cubeNotes.join('; ')})` : ''}`);
    }
    if (hasFlag(args, '--near')) {
      console.log(`\nOne Rune Away (${report.oneRuneAway.length}):`);
      for (const rw of report.oneRuneAway.slice(0, 20)) {
        console.log(`  ${rw.name.padEnd(20)} [${rw.runes.join('+')}] missing ${rw.missingRune}${rw.matchingBases.length ? ` (have ${rw.matchingBases.length} base(s))` : ''}`);
      }
    }
    return;
  }

  if (cmd === 'diff') {
    const prev = loadLatestSnapshot(snapshotDir);
    if (!prev) {
      const path = saveSnapshot(account, snapshotDir);
      console.log(`No prior snapshot found. Saved initial baseline snapshot: ${path}`);
      return;
    }
    const diff = diffSnapshots(prev, account);
    if (hasFlag(args, '--save')) {
      saveSnapshot(account, snapshotDir);
    }
    if (asJson) {
      console.log(JSON.stringify(diff, null, 2));
      return;
    }
    console.log(`Diff since ${diff.previousTimestamp}:`);
    console.log(`  Shared Gold: ${diff.sharedGoldDelta >= 0 ? '+' : ''}${diff.sharedGoldDelta.toLocaleString()}`);
    if (diff.newCharacters.length) {
      console.log(`  New Characters (${diff.newCharacters.length}): ${diff.newCharacters.join(', ')}`);
    }
    if (diff.characterChanges.length) {
      console.log(`  Character Changes (${diff.characterChanges.length}):`);
      for (const cc of diff.characterChanges) {
        const parts: string[] = [];
        if (cc.levelDelta !== 0) parts.push(`L${cc.oldLevel} -> L${cc.newLevel}`);
        if (cc.newlyCompletedQuests.length) parts.push(`+${cc.newlyCompletedQuests.join(', ')}`);
        if (cc.equippedAdded.length) parts.push(`equipped: ${cc.equippedAdded.join(', ')}`);
        console.log(`    • ${cc.name}: ${parts.join(' | ')}`);
      }
    }
    if (diff.itemsAdded.length) {
      console.log(`  Added (${diff.itemsAdded.length}):`);
      for (const i of diff.itemsAdded) {
        const tags = [
          i.quality,
          i.ethereal ? 'ETH' : '',
          i.totalSockets ? `${i.totalSockets - i.openSockets}/${i.totalSockets}os` : '',
          i.itemLevel ? `ilvl ${i.itemLevel}` : '',
        ].filter(Boolean).join(', ');
        const mods = i.mods.length ? ` — ${i.mods.slice(0, 4).join(' | ')}` : '';
        console.log(`    • ${i.name} [${tags}] @ ${i.location}${mods}`);
      }
    } else {
      console.log('  Added (0): none');
    }
    console.log(`  Moved (${diff.itemsMoved.length}):`, diff.itemsMoved.map((i) => `${i.name} (${i.from} -> ${i.to})`).join(', ') || 'none');
    console.log(`  Removed (${diff.itemsRemoved.length}):`, diff.itemsRemoved.map((i) => i.name).join(', ') || 'none');
    if (diff.tab6Deltas.length) {
      console.log('  Tab 6:', diff.tab6Deltas.map((d) => `${d.name} ${d.delta > 0 ? '+' : ''}${d.delta}`).join(', '));
    }
    return;
  }

  if (cmd === 'stash-audit') {
    const advicePath = getFlag(args, '--advice');
    const advice: DashboardAdvice | undefined = advicePath
      ? (JSON.parse(readFileSync(resolve(advicePath), 'utf8')) as DashboardAdvice)
      : undefined;
    const rw = matchRunewords(account);
    const resolved = resolveDashboardAdvice(account, rw, advice);
    const report = auditStashOrganization(account, resolved.cleanup, advice?.stashPolicy);
    if (asJson) {
      console.log(JSON.stringify(report, null, 2));
      return;
    }
    console.log(
      `Stash Organization Score: ${report.scorePct}% (${report.inPlaceCount}/${report.totalSharedItems} in home tab · ${report.misplacedCount} actions, ${report.vendorCount} vendor · Craft Jewels: ${report.craftJewelCount}/${report.maxCraftJewels})`,
    );
    console.log('\n5-Tab Blueprint & Fill Budgets:');
    for (const t of report.tabs) {
      const warnNow = t.overBudgetNow ? ' [OVER]' : '';
      const warnProj = t.overBudgetProjected ? ' [STILL OVER]' : '';
      console.log(
        `  T${t.tab} ${t.title.padEnd(32)} Now: ${String(t.currentCells).padStart(2)}% (${t.currentItems})${warnNow}  ->  After: ${String(t.projectedCells).padStart(2)}% (${t.projectedItems}) [max ${t.maxFillPct}%]${warnProj}`,
      );
    }
    if (report.duplicateBases.length) {
      console.log(`\nDuplicate Bases: ${report.duplicateBases.join(' | ')}`);
    }
    if (report.actions.length) {
      console.log(`\nEnforcement Actions (${report.actions.length}):`);
      for (const a of report.actions) {
        console.log(`  [${a.action.padEnd(9)}] ${a.itemName} @ ${a.fromLocation} -> ${a.toLocation} (${a.reason})`);
      }
    } else {
      console.log('\n100% organized — zero misplaced items!');
    }
    if (report.personalSuggestions.length) {
      console.log(`\nOptional Personal Stash Base Consolidation (${report.personalSuggestions.length}):`);
      for (const p of report.personalSuggestions) {
        console.log(`  [MOVE_TAB ] ${p.itemName} @ ${p.fromLocation} -> ${p.toLocation}`);
      }
    }
    return;
  }

  if (cmd === 'html') {
    const outPath = resolve(getFlag(args, '--out') ?? 'dashboard.html');
    const advicePath = getFlag(args, '--advice');
    const advice: DashboardAdvice | undefined = advicePath
      ? (JSON.parse(readFileSync(resolve(advicePath), 'utf8')) as DashboardAdvice)
      : undefined;
    const rw = matchRunewords(account);
    const prev = loadLatestSnapshot(snapshotDir);
    const diff = prev ? diffSnapshots(prev, account) : undefined;
    writeDashboardHtml(outPath, account, rw, diff, advice);
    console.log(`Wrote self-contained HTML dashboard: ${outPath}`);
    const resolved = resolveDashboardAdvice(account, rw, advice);
    if (advice) {
      const { audit } = resolved;
      console.log(
        `Advice audit: ${audit.curatedCount}/${audit.totalSharedItems} curated · ${audit.heuristicCount} uncurated · ${audit.orphanedCleanupEntries.length} orphaned · ${audit.unresolvedTokens.length} unresolved [[loc:...]] tokens`,
      );
      if (audit.uncuratedItems.length) {
        console.log(
          '  Uncurated drops:',
          audit.uncuratedItems.slice(0, 10).map((u) => `${u.name} @ ${u.location} (${u.autoVerdict})`).join(' | '),
        );
      }
      if (audit.unresolvedTokens.length) {
        console.log('  Unresolved [[loc:...]] tokens:', audit.unresolvedTokens.join(', '));
      }
    }
    const org = auditStashOrganization(account, resolved.cleanup, advice?.stashPolicy);
    console.log(
      `Stash org: ${org.scorePct}% (${org.inPlaceCount}/${org.totalSharedItems} in place · ${org.misplacedCount} actions · ${org.vendorCount} vendor)`,
    );
    return;
  }

  throw new Error(`Unknown command: ${cmd}. Run "d2r-mcp --help" for usage.`);
}

main().catch((err) => {
  console.error((err as Error).message);
  process.exit(1);
});
