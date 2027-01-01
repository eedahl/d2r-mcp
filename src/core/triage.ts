import { GD, itemDef } from '../vendor/horadric/gamedata.js';
import type {
  AccountSnapshot,
  CharacterAdvice,
  CleanupItemAdvice,
  CleanupVerdict,
  DashboardAdvice,
  NextStepItem,
  ParsedCharacter,
  ParsedItem,
  RunewordReport,
} from './types.js';

function autoTriageItem(it: ParsedItem): { verdict: CleanupVerdict; reason: string } {
  if (it.runeword) {
    return { verdict: 'KEEP', reason: 'Completed runeword.' };
  }
  if (it.type === 'jewl' || it.baseName === 'Jewel') {
    const goodJewel = it.mods.some((m) =>
      /increased attack speed|all resistances|enhanced damage|fire resist.*(2[5-9]|30)|requirements -15/i.test(m),
    );
    if (goodJewel) return { verdict: 'KEEP', reason: 'Useful socketable jewel (IAS / Res / ED / -Req).' };
    return { verdict: 'CRAFT', reason: 'Junk jewel — keep for Blood/Caster cube crafting.' };
  }
  if (it.quality === 'magic' && (it.type === 'amul' || it.type === 'ring')) {
    const highSkill = it.mods.some((m) => /\+[23] to .*skill/i.test(m));
    const mf = it.mods.some((m) => /([3-5]\d)% better chance of getting magic/i.test(m));
    if (highSkill || mf) return { verdict: 'KEEP', reason: 'High +skills or high MF magic jewelry.' };
    if (it.itemLevel >= 80) return { verdict: 'CRAFT', reason: `ilvl ${it.itemLevel} crafting base (Caster/Blood recipe).` };
    return { verdict: 'SELL', reason: 'Low-impact magic jewelry.' };
  }
  if (it.quality === 'magic' && /glov|boot|belt/i.test(it.type)) {
    const goodMod = it.mods.some((m) => /\+[23] to .*skill|increased attack speed|teleport/i.test(m));
    if (goodMod) return { verdict: 'KEEP', reason: 'Strong utility or +skills magic piece.' };
    if (it.itemLevel >= 70 && /vampirebone|sharkskin|mesh|vambraces|battle|war|heavy|chain/i.test(it.baseName)) {
      return { verdict: 'CRAFT', reason: `ilvl ${it.itemLevel} Blood/Caster craft base.` };
    }
    return { verdict: 'SELL', reason: 'Outclassed magic armor piece.' };
  }
  if (it.quality === 'normal' || it.quality === 'superior' || it.quality === 'low') {
    const def = itemDef(it.code);
    const tier = def?.tier ?? 0;
    if (it.quality === 'low') return { verdict: 'SELL', reason: 'Low quality (cracked/crude) base.' };
    if (it.openSockets > 0 && it.filledSockets === 0) {
      if (it.ethereal && tier >= 2) {
        return { verdict: 'KEEP', reason: `Ethereal ${it.openSockets}os elite/exceptional runeword base.` };
      }
      if ([2, 3, 4, 5, 6].includes(it.openSockets)) {
        return { verdict: 'CRAFT', reason: `${it.openSockets}os runeword base (${it.baseName}).` };
      }
    }
    if (it.ethereal && tier >= 2 && it.totalSockets === 0) {
      return { verdict: 'CRAFT', reason: 'Ethereal 0os base — cube-socket or Larzuk candidate.' };
    }
    if (tier >= 2 && it.totalSockets === 0 && (def?.gemSockets ?? 0) >= 3) {
      return { verdict: 'CRAFT', reason: `0os elite/exceptional base (${it.baseName}) for Larzuk/cube socketing.` };
    }
    return { verdict: 'SELL', reason: 'Low-tier or awkward socket base.' };
  }
  if (it.type === 'scha' || it.type === 'mcha' || it.type === 'lcha') {
    const useful = it.mods.some((m) =>
      /resist|magic items|faster hit|faster run|life|skill|all resistances|maximum damage|sunder|break/i.test(m),
    );
    return useful
      ? { verdict: 'KEEP', reason: 'Useful charm stat roll (resists/life/MF/FHR/skills).' }
      : { verdict: 'SELL', reason: 'Low-value charm roll.' };
  }
  if (it.quality === 'unique' || it.quality === 'set') {
    const highUtility = it.mods.some((m) =>
      /\+[1-4] to .*skill|cannot be frozen|crushing blow|deadly strike|all resistances|faster cast|magic items|life stolen|teleport|life tap|lower resist|decrepify/i.test(
        m,
      ),
    );
    if (highUtility || (it.reqLevel ?? 0) >= 45) {
      return { verdict: 'KEEP', reason: `${it.quality === 'unique' ? 'Unique' : 'Set'} item with endgame or twink utility.` };
    }
    return { verdict: 'KEEP', reason: `Low/mid ${it.quality} — keep for leveling or sell if duplicate.` };
  }
  if (it.quality === 'rare' || it.quality === 'crafted') {
    const score = it.mods.filter((m) =>
      /\+[1-3] to .*skill|faster cast|faster run|faster hit|increased attack|resist|life|mana|leech|stolen|magic items|cannot be frozen|dual/i.test(
        m,
      ),
    ).length;
    if (score >= 3) return { verdict: 'KEEP', reason: 'Multi-mod rare/crafted piece with strong stat synergy.' };
    if (score >= 2) return { verdict: 'KEEP', reason: 'Decent rare/crafted piece — review vs equipped.' };
    return { verdict: 'SELL', reason: 'Weak rare roll with too few useful affixes.' };
  }
  if (it.mods.some((m) => /teleport|life tap|lower resist/i.test(m))) {
    return { verdict: 'KEEP', reason: 'Utility charges (Teleport / Life Tap / Lower Resist).' };
  }
  return { verdict: 'KEEP', reason: 'Review manually.' };
}

function autoNextSteps(account: AccountSnapshot, runewords: RunewordReport): NextStepItem[] {
  const steps: NextStepItem[] = [];
  const activeChars = account.characters.filter((c) => c.level >= 20);

  for (const c of activeChars) {
    const hell = c.quests.find((q) => q.difficulty === 'Hell');
    const nm = c.quests.find((q) => q.difficulty === 'Nightmare');
    const norm = c.quests.find((q) => q.difficulty === 'Normal');

    // Unclaimed Anya scrolls
    const missingAnya = c.quests.filter((q) => !q.anyaScroll && (q.difficulty === 'Normal' || (q.difficulty === 'Nightmare' && c.level >= 45) || (q.difficulty === 'Hell' && c.level >= 72)));
    if (missingAnya.length > 0) {
      steps.push({
        id: `auto-anya-${c.name}`,
        priority: 'P0',
        title: `${c.name}: Claim Anya Scroll (+${missingAnya.length * 10} All Res)`,
        detail: `Missing Scroll of Resistance in ${missingAnya.map((q) => q.difficulty).join(', ')}. Free permanent All Resistances.`,
        character: c.name,
        location: 'Act 5 Frozen River → Malah',
      });
    }

    // Unclaimed Larzuk sockets
    const larzuk = c.quests.filter((q) => q.larzukAvailable);
    if (larzuk.length > 0) {
      steps.push({
        id: `auto-larzuk-${c.name}`,
        priority: 'P1',
        title: `${c.name}: Unclaimed Larzuk Socket (${larzuk.map((q) => q.difficulty).join(', ')})`,
        detail: `Shenk is slain and Larzuk socket reward is ready to spend on a prime unique or guaranteed-max-socket base.`,
        character: c.name,
        location: 'Act 5 Harrogath',
      });
    }

    // Unused stats/skills
    if (c.baseStats.unusedSkills > 0 || c.baseStats.unusedStats >= 10) {
      steps.push({
        id: `auto-pts-${c.name}`,
        priority: 'P1',
        title: `${c.name}: Spend ${c.baseStats.unusedStats} stat / ${c.baseStats.unusedSkills} skill points`,
        detail: `Unallocated points sitting idle on L${c.level} ${c.className}.`,
        character: c.name,
      });
    }

    // Dangerous Hell Fire/Light resists
    if (c.level >= 70 && (c.resists.hell.fire < 50 || c.resists.hell.lightning < 50)) {
      steps.push({
        id: `auto-res-${c.name}`,
        priority: 'P0',
        title: `${c.name}: Shore up Hell Fire/Lightning Resists (${c.resists.hell.fire}% F / ${c.resists.hell.lightning}% L)`,
        detail: `Below 50% in Hell — prioritize Fire/Lightning charms, Ral/Ort sockets, or Smoke/Treachery/Ancients' Pledge.`,
        character: c.name,
      });
    }

    // Missing Lam Esen / Den / Izual in Normal or NM
    const missedQuests: string[] = [];
    for (const q of [norm, nm, hell]) {
      if (!q) continue;
      if (q.difficulty === 'Hell' && c.level < 75) continue;
      if (!q.denOfEvil) missedQuests.push(`${q.difficulty} Den (+1 skill)`);
      if (!q.lamEsen) missedQuests.push(`${q.difficulty} Lam Esen (+5 stats)`);
      if (!q.izual) missedQuests.push(`${q.difficulty} Izual (+2 skills)`);
      if (!q.goldenBird) missedQuests.push(`${q.difficulty} Golden Bird (+20 life)`);
    }
    if (missedQuests.length > 0) {
      steps.push({
        id: `auto-quests-${c.name}`,
        priority: 'P2',
        title: `${c.name}: Clean up ${missedQuests.length} permanent stat/skill quests`,
        detail: missedQuests.join(' · '),
        character: c.name,
      });
    }
  }

  // Highlight top ready runewords
  const topReady = runewords.readyNow.filter((r) => r.reqLevel >= 25).slice(0, 3);
  if (topReady.length > 0) {
    steps.push({
      id: 'auto-rw-ready',
      priority: 'P1',
      title: `Craftable Runewords Ready Now (${runewords.readyNow.length} total)`,
      detail: `Top ready with owned bases: ${topReady.map((r) => `${r.name} (${r.runes.join('+')})`).join(' · ')}.`,
      location: 'Tab 6 + Shared Stash',
    });
  }

  return steps;
}

function autoCharacterAdvice(c: ParsedCharacter): CharacterAdvice {
  const hr = c.resists.hell;
  const fcr = c.breakpoints.find((b) => b.stat === 'fcr');
  const fhr = c.breakpoints.find((b) => b.stat === 'fhr');
  const topSkills = c.skills.slice(0, 3).map((s) => `${s.name} (${s.points})`).join(', ') || 'No skills allocated yet';
  const larzuk = c.quests.filter((q) => q.larzukAvailable).map((q) => q.difficulty);
  const nextSteps: string[] = [];

  if (fcr?.needForNext && fcr.needForNext <= 15) {
    nextSteps.push(`Only ${fcr.needForNext}% FCR away from the ${fcr.nextBp}% (${fcr.nextFrames}-frame) breakpoint.`);
  }
  if (fhr?.needForNext && fhr.needForNext <= 15) {
    nextSteps.push(`Only ${fhr.needForNext}% FHR away from the ${fhr.nextBp}% (${fhr.nextFrames}-frame) breakpoint.`);
  }
  if (c.level >= 65 && (hr.fire < 60 || hr.lightning < 60)) {
    nextSteps.push(`Patch Hell Fire (${hr.fire}%) and Lightning (${hr.lightning}%) resists before pushing harder zones.`);
  }
  if (larzuk.length) {
    nextSteps.push(`Unclaimed Larzuk socket available in ${larzuk.join(', ')}.`);
  }
  if (!c.merc && c.level >= 25) {
    nextSteps.push('Hire and gear an Act 2 or Act 5 mercenary.');
  } else if (c.merc && !c.merc.alive) {
    nextSteps.push(`Mercenary (${c.merc.name}) is currently dead — revive in town.`);
  }

  return {
    headline: `Level ${c.level} ${c.className} · Core skills: ${topSkills}`,
    narrative:
      c.level < 15
        ? `Early-level ${c.className} (mule or fresh starter). Currently holding ${c.personalStash.length + c.inventory.length} items.`
        : `Hell Resists ${hr.fire}/${hr.cold}/${hr.lightning}/${hr.poison} · ${c.totalStats.fcr}% FCR · ${c.totalStats.fhr}% FHR · ${c.totalStats.magicFind}% MF${c.totalStats.swapMagicFind !== c.totalStats.magicFind ? ` (${c.totalStats.swapMagicFind}% on swap)` : ''}.`,
    nextSteps: nextSteps.length ? nextSteps : ['Solid baseline — focus on endgame runeword/unique upgrades or higher /players farming.'],
  };
}

/**
 * Merges optional advisor-supplied DashboardAdvice with smart built-in heuristics
 * so every shared stash item has a verdict and every dashboard works great out of the box.
 */
export function resolveDashboardAdvice(
  account: AccountSnapshot,
  runewords: RunewordReport,
  userAdvice?: DashboardAdvice,
): Required<Pick<DashboardAdvice, 'executiveSummary' | 'nextSteps' | 'characterAdvice' | 'cleanup' | 'guides'>> &
  Pick<DashboardAdvice, 'title' | 'subtitle' | 'generatedNote'> {
  const sharedItems = (account.sharedStash?.tabs ?? []).flatMap((t) => t.items);
  const explicitCleanup = userAdvice?.cleanup ?? [];

  // Match explicit cleanup entries by exact (tab, x, y) first, then by name+tab, then by name
  const usedExplicit = new Set<number>();
  const resolvedCleanup: CleanupItemAdvice[] = [];

  for (const it of sharedItems) {
    let idx = explicitCleanup.findIndex(
      (c, i) => !usedExplicit.has(i) && c.tab === it.tab && c.x === it.x && c.y === it.y,
    );
    if (idx < 0) {
      idx = explicitCleanup.findIndex(
        (c, i) =>
          !usedExplicit.has(i) &&
          c.x === undefined &&
          c.tab === it.tab &&
          c.name.toLowerCase() === it.name.toLowerCase(),
      );
    }
    if (idx < 0) {
      idx = explicitCleanup.findIndex(
        (c, i) =>
          !usedExplicit.has(i) &&
          c.x === undefined &&
          c.tab === undefined &&
          c.name.toLowerCase() === it.name.toLowerCase(),
      );
    }

    if (idx >= 0) {
      usedExplicit.add(idx);
      const c = explicitCleanup[idx];
      resolvedCleanup.push({
        name: it.name,
        tab: it.tab,
        x: it.x,
        y: it.y,
        verdict: c.verdict,
        reason: c.reason,
        target: c.target,
      });
    } else {
      const auto = autoTriageItem(it);
      resolvedCleanup.push({
        name: it.name,
        tab: it.tab,
        x: it.x,
        y: it.y,
        verdict: auto.verdict,
        reason: auto.reason,
      });
    }
  }

  const charAdvice: Record<string, CharacterAdvice> = {};
  for (const c of account.characters) {
    charAdvice[c.name] = userAdvice?.characterAdvice?.[c.name] ?? autoCharacterAdvice(c);
  }

  const highestRune = account.sharedStash?.tab6
    .filter((e) => e.category === 'rune')
    .sort((a, b) => (b.runeNumber ?? 0) - (a.runeNumber ?? 0))[0];

  const defaultSummary = [
    `${account.characters.length} characters parsed (${account.characters.filter((c) => c.level >= 70).length} in Hell) · ${sharedItems.length} shared stash items across Tabs 1–5.`,
    highestRune
      ? `Highest rune in Tab 6: ${highestRune.name} (#${highestRune.runeNumber}) · ${runewords.readyNow.length} runewords ready to craft right now with owned bases.`
      : `${runewords.readyNow.length} runewords ready to craft right now.`,
    `Auto-triaged ${sharedItems.length} shared stash items (${resolvedCleanup.filter((c) => c.verdict === 'SELL').length} SELL, ${resolvedCleanup.filter((c) => c.verdict === 'CRAFT').length} CRAFT, ${resolvedCleanup.filter((c) => c.verdict === 'KEEP').length} KEEP, ${resolvedCleanup.filter((c) => c.verdict === 'MOVE').length} MOVE). Pass --advice advice.json to overlay custom advisor narratives & verdicts.`,
  ];

  // Ensure GD is referenced cleanly if needed later
  void GD;

  return {
    title: userAdvice?.title,
    subtitle: userAdvice?.subtitle,
    generatedNote: userAdvice?.generatedNote,
    executiveSummary: userAdvice?.executiveSummary?.length ? userAdvice.executiveSummary : defaultSummary,
    nextSteps: userAdvice?.nextSteps?.length ? userAdvice.nextSteps : autoNextSteps(account, runewords),
    characterAdvice: charAdvice,
    cleanup: resolvedCleanup,
    guides: userAdvice?.guides ?? [],
  };
}
