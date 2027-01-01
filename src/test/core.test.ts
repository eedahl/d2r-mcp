import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computeCraftingReadiness } from '../core/crafting.js';
import { diffSnapshots } from '../core/diff.js';
import { generateDashboardHtml } from '../core/html.js';
import { computeIasBreakpoints } from '../core/ias.js';
import { normalizeName } from '../core/parser.js';
import { matchRunewords } from '../core/runewords.js';
import { searchItems } from '../core/search.js';
import { auditStashOrganization, syncCleanupWithStashOrg } from '../core/stash-org.js';
import { resolveDashboardAdvice, resolveLocationTokens } from '../core/triage.js';
import type { AccountSnapshot, ParsedItem } from '../core/types.js';

function makeItem(overrides: Partial<ParsedItem>): ParsedItem {
  return {
    id: 'abc1',
    name: 'Test Item',
    baseName: 'Crystal Sword',
    code: 'crs',
    type: 'swor',
    kind: 'weapon',
    quality: 'normal',
    itemLevel: 85,
    ethereal: false,
    runeword: false,
    socketed: false,
    totalSockets: 0,
    filledSockets: 0,
    openSockets: 0,
    socketedItems: [],
    mods: [],
    owner: 'Shared Stash',
    container: 'shared_stash',
    tab: 1,
    x: 0,
    y: 0,
    w: 1,
    h: 1,
    ...overrides,
  };
}

function makeAccount(items: ParsedItem[], runes: { code: string; name: string; qty: number }[]): AccountSnapshot {
  return {
    generatedAt: '2026-12-31T12:00:00.000Z',
    saveDir: '/fake/saves',
    characters: [
      {
        name: 'BlizzSorc',
        fileName: 'BlizzSorc.d2s',
        mtimeIso: '2026-12-31T12:00:00.000Z',
        version: 105,
        className: 'Sorceress',
        level: 80,
        hardcore: false,
        expansion: true,
        gameVersion: 3,
        gold: { inventory: 1000, stash: 50000 },
        baseStats: { strength: 156, dexterity: 64, vitality: 235, energy: 35, unusedStats: 0, unusedSkills: 0 },
        totalStats: {
          strength: 156, dexterity: 64, vitality: 235, energy: 35, life: 1000, mana: 500, defense: 1200,
          attackRating: 300, fcr: 82, fhr: 78, fbr: 0, frw: 20, ias: 0, magicFind: 317, swapMagicFind: 337,
          goldFind: 100, crushingBlow: 0, deadlyStrike: 0, openWounds: 0, lifeLeech: 0, manaLeech: 0,
          physDrPct: 0, allSkills: 3,
        },
        resists: {
          normal: { fire: 75, cold: 75, lightning: 75, poison: 75, caps: { fire: 75, cold: 75, lightning: 75, poison: 75 } },
          nightmare: { fire: 75, cold: 75, lightning: 75, poison: 75, caps: { fire: 75, cold: 75, lightning: 75, poison: 75 } },
          hell: { fire: 75, cold: 75, lightning: 75, poison: 75, caps: { fire: 75, cold: 75, lightning: 75, poison: 75 } },
        },
        breakpoints: [],
        quests: [
          {
            difficulty: 'Normal', denOfEvil: true, radament: true, goldenBird: true, lamEsen: true, izual: true,
            shenkSlain: true, larzukUsed: true, larzukAvailable: false, anyaScroll: true, ancients: true, baal: true,
            akaraRespecUsed: true, akaraRespecAvailable: false,
          },
        ],
        skills: [{ id: 59, name: 'Blizzard', points: 20, tab: 2 }],
        equipped: [makeItem({ id: 'eq1', name: 'Wizardspike', quality: 'unique', owner: 'BlizzSorc', container: 'equipped', slot: 'Weapon' })],
        swap: [],
        inventory: [],
        cube: [],
        personalStash: [],
        warnings: [],
      },
    ],
    sharedStash: {
      fileName: 'ModernSharedStashSoftCoreV2.d2i',
      mtimeIso: '2026-12-31T12:00:00.000Z',
      gold: 1000000,
      tabs: [{ tab: 1, name: 'Tab 1', items }],
      tab6: runes.map((r) => ({
        code: r.code,
        name: r.name,
        quantity: r.qty,
        category: 'rune',
        runeNumber: Number(r.code.slice(1)),
      })),
    },
  };
}

describe('d2r-mcp core', () => {
  it('normalizes internal Hysteria runeword name to Hustle', () => {
    assert.equal(normalizeName('Hysteria [Mage Plate]'), 'Hustle [Mage Plate]');
  });

  it('matches craftable runewords directly, via 1-tier cube-up, and 1 rune away', () => {
    const base4osSword = makeItem({
      id: 'b1',
      name: 'Crystal Sword',
      baseName: 'Crystal Sword',
      code: 'crs',
      socketed: true,
      totalSockets: 4,
      openSockets: 4,
      filledSockets: 0,
    });
    const base3osArmor = makeItem({
      id: 'b2',
      name: 'Mage Plate',
      baseName: 'Mage Plate',
      code: 'xtp',
      type: 'tors',
      kind: 'armor',
      socketed: true,
      totalSockets: 3,
      openSockets: 3,
      filledSockets: 0,
    });
    // Spirit needs Tal(r07)+Thul(r10)+Ort(r09)+Amn(r11). Give 3x Ort + Tal + Amn -> cube 3x Ort into Thul? Wait: Ort is r09, Thul is r10!
    // Give 4x Ort so 1 stays Ort and 3 cube up to Thul!
    const acct = makeAccount([base4osSword, base3osArmor], [
      { code: 'r07', name: 'Tal Rune', qty: 1 },
      { code: 'r09', name: 'Ort Rune', qty: 4 },
      { code: 'r11', name: 'Amn Rune', qty: 1 },
      { code: 'r13', name: 'Shael Rune', qty: 1 },
      { code: 'r19', name: 'Fal Rune', qty: 3 }, // cubes to Lem (r20) for Treachery (Shael+Thul+Lem) if Thul available
    ]);

    const rw = matchRunewords(acct, { allowCubeUp: true, filterName: 'Spirit' });
    assert.equal(rw.readyNow.length, 1);
    assert.equal(rw.readyNow[0].name, 'Spirit');
    assert.equal(rw.readyNow[0].usesCubeUp, true);
    assert.equal(rw.readyNow[0].matchingBases.length, 1);
    assert.equal(rw.readyNow[0].reqLevel, 25);
    assert.ok(rw.readyNow[0].mods.some((m) => /Faster Cast Rate/i.test(m)));
  });

  it('searches across characters and shared stash with filters', () => {
    const acct = makeAccount(
      [makeItem({ id: 'u1', name: 'Ethereal Edge', quality: 'unique', ethereal: true, mods: ['+12 Fire Absorb'] })],
      [],
    );
    const hits = searchItems(acct, { query: 'fire absorb', ethereal: true });
    assert.equal(hits.length, 1);
    assert.equal(hits[0].item.name, 'Ethereal Edge');
  });

  it('diffs snapshots for new drops (with rolled mods), moved items, level-ups, and rune deltas', () => {
    const prev = makeAccount(
      [makeItem({ id: 'm1', name: 'Bonesnap', quality: 'unique', tab: 2, x: 1, y: 1 })],
      [{ code: 'r21', name: 'Pul Rune', qty: 2 }],
    );
    const curr = makeAccount(
      [
        makeItem({
          id: 'n1',
          name: 'The Stone of Jordan',
          baseName: 'Ring',
          quality: 'unique',
          itemLevel: 87,
          ethereal: false,
          mods: ['+1 to All Skills', 'Increase Maximum Mana 25%'],
          tab: 1,
          x: 8,
          y: 3,
        }),
      ],
      [{ code: 'r21', name: 'Pul Rune', qty: 3 }],
    );
    curr.characters[0].level = 81;
    curr.characters[0].personalStash.push(
      makeItem({ id: 'm1', name: 'Bonesnap', quality: 'unique', owner: 'BlizzSorc', container: 'personal_stash', tab: undefined }),
    );
    curr.sharedStash!.gold = 1250000;

    const diff = diffSnapshots(prev, curr);
    assert.equal(diff.sharedGoldDelta, 250000);
    assert.equal(diff.itemsAdded.length, 1);
    assert.equal(diff.itemsAdded[0].name, 'The Stone of Jordan');
    assert.equal(diff.itemsAdded[0].itemLevel, 87);
    assert.ok(diff.itemsAdded[0].mods.includes('+1 to All Skills'));
    assert.equal(diff.itemsMoved.length, 1);
    assert.equal(diff.itemsMoved[0].name, 'Bonesnap');
    assert.equal(diff.characterChanges[0].levelDelta, 1);
    assert.equal(diff.tab6Deltas[0].delta, 1);
  });

  it('resolves [[loc:Item]] dynamic location tokens and reports advice audit drift', () => {
    const acct = makeAccount(
      [
        makeItem({ id: 'u1', name: 'Skin of the Vipermagi', quality: 'unique', tab: 1, x: 5, y: 0 }),
        makeItem({ id: 'u2', name: 'Measured Wrath', quality: 'unique', tab: 1, x: 8, y: 4 }),
        makeItem({ id: 'rw1', name: 'Stealth [Hard Leather Armor]', quality: 'runeword', runeword: true, tab: 1, x: 4, y: 7 }),
      ],
      [],
    );
    acct.characters[0].personalStash.push(
      makeItem({ id: 'p1', name: 'Bonesnap', quality: 'unique', owner: 'BlizzSorc', container: 'personal_stash', tab: undefined }),
    );
    const unresolved = new Set<string>();
    const resolvedStr = resolveLocationTokens(
      'Wear Vipermagi ([[loc:Skin of the Vipermagi]]), [[loc:Stealth [Hard Leather Armor]]], swing Bonesnap ([[loc:Bonesnap]]), hunt [[loc:Nonexistent Item]].',
      acct,
      unresolved,
    );
    assert.equal(
      resolvedStr,
      'Wear Vipermagi (T1 (5,0)), T1 (4,7), swing Bonesnap (BlizzSorc Stash), hunt Not found.',
    );
    assert.deepEqual([...unresolved], ['Nonexistent Item']);

    const rw = matchRunewords(acct);
    const resolved = resolveDashboardAdvice(acct, rw, {
      executiveSummary: ['Vipermagi is at [[loc:Skin of the Vipermagi]]'],
      cleanup: [
        { name: 'Skin of the Vipermagi', verdict: 'KEEP', reason: 'Caster armor' },
        { name: 'Already Sold Item', verdict: 'SELL', reason: 'Orphaned entry' },
      ],
      guides: [
        {
          id: 'g1',
          title: 'Test Guide',
          sections: [
            {
              heading: 'Gear',
              table: { headers: ['Item', 'Location'], rows: [['Bonesnap', '[[loc:Bonesnap]]']] },
            },
          ],
        },
      ],
    });
    assert.equal(resolved.executiveSummary[0], 'Vipermagi is at T1 (5,0)');
    assert.equal(resolved.guides[0].sections[0].table!.rows[0][1], 'BlizzSorc Stash');
    assert.equal(resolved.audit.curatedCount, 1);
    assert.equal(resolved.audit.heuristicCount, 2);
    assert.equal(resolved.audit.uncuratedItems[0].name, 'Measured Wrath');
    assert.deepEqual(resolved.audit.orphanedCleanupEntries, ['Already Sold Item']);
    assert.deepEqual(resolved.audit.unresolvedTokens, []);
  });

  it('generates valid self-contained HTML dashboard with advice overlay, MF swap badge, and valid JS', () => {
    const acct = makeAccount(
      [makeItem({ id: 'u1', name: 'Bonesnap', quality: 'unique', tab: 1, x: 2, y: 3 })],
      [{ code: 'r07', name: 'Tal Rune', qty: 2 }],
    );
    acct.characters[0].swapSummary = {
      items: ['Wizardspike', 'Spirit [Monarch]'],
      fcr: 82,
      magicFind: 317,
      hellResists: { fire: 36, cold: 75, lightning: 30, poison: 39 },
      likelyOnMfSwap: true,
    };
    const rw = matchRunewords(acct);
    const html = generateDashboardHtml(acct, rw, undefined, {
      executiveSummary: ['Test narrative bullet at [[loc:Bonesnap]]'],
      nextSteps: [{ priority: 'P0', title: 'Claim Hell Anya', detail: '+10 All Res', character: 'BlizzSorc' }],
      cleanup: [{ name: 'Bonesnap', tab: 1, x: 2, y: 3, verdict: 'MOVE', target: 'TravBarb', reason: 'Twink weapon' }],
      guides: [{ id: 'barb', title: 'Trav Barb Guide', sections: [{ heading: 'Leveling', bullets: ['Use Bonesnap at L24'] }] }],
    });
    assert.ok(html.includes('<!DOCTYPE html>'));
    assert.ok(html.includes('BlizzSorc'));
    assert.ok(html.includes('Test narrative bullet at T1 (2,3)'));
    assert.ok(html.includes('MF Swap Active'));
    assert.ok(html.includes('Trav Barb Guide'));
    assert.ok(html.includes('5-Tab Shared Stash Blueprint'));
    assert.ok(html.includes('stash-char-subtabs'));
    assert.ok(html.includes('function linkItemRefs'));
    assert.ok(!/press <b>W<\/b>|press W before farming/i.test(html));
    const m = html.match(/<script>([\s\S]*?)<\/script>/);
    assert.ok(m, 'script tag present');
    new Function(m[1]);
  });

  it('triages personal stash items and syncs personalSuggestions MOVE verdicts', () => {
    const acct = makeAccount([], []);
    acct.characters[0].personalStash.push(
      makeItem({
        id: 'pb1',
        name: 'Mage Plate',
        baseName: 'Mage Plate',
        type: 'tors',
        kind: 'armor',
        quality: 'normal',
        socketed: true,
        totalSockets: 3,
        openSockets: 3,
        owner: 'BlizzSorc',
        container: 'personal_stash',
        tab: undefined,
        x: 1,
        y: 2,
      }),
      makeItem({
        id: 'pu1',
        name: 'Bonesnap',
        quality: 'unique',
        owner: 'BlizzSorc',
        container: 'personal_stash',
        tab: undefined,
        x: 4,
        y: 0,
      }),
    );
    const rw = matchRunewords(acct);
    const resolved = resolveDashboardAdvice(acct, rw, {
      cleanup: [{ name: 'Bonesnap', owner: 'BlizzSorc', x: 4, y: 0, verdict: 'SELL', reason: 'Duplicate twink maul' }],
    });
    assert.equal(resolved.audit.uncuratedItems.length, 0);
    assert.equal(resolved.audit.orphanedCleanupEntries.length, 0);
    const org = auditStashOrganization(acct, resolved.cleanup);
    assert.equal(org.personalSuggestions.length, 1);
    const synced = syncCleanupWithStashOrg(acct, resolved.cleanup, org);
    const baseEntry = synced.find((c) => c.owner === 'BlizzSorc' && c.name === 'Mage Plate');
    const explicitEntry = synced.find((c) => c.owner === 'BlizzSorc' && c.name === 'Bonesnap');
    assert.equal(baseEntry?.verdict, 'MOVE');
    assert.equal(baseEntry?.target, 'Tab 4 · Runeword Bases');
    assert.equal(explicitEntry?.verdict, 'SELL');
  });

  it('audits 5-tab shared stash organization, class lockers, jewel split, and vendor clutter', () => {
    const acct = makeAccount([
      makeItem({ id: 'b1', name: 'Mage Plate', baseName: 'Mage Plate', type: 'tors', kind: 'armor', quality: 'normal', socketed: true, totalSockets: 3, openSockets: 3, tab: 1, x: 0, y: 0, w: 2, h: 3 }),
      makeItem({ id: 's1', name: 'Burning Grand Charm', baseName: 'Grand Charm', type: 'lcha', kind: 'misc', quality: 'magic', mods: ['+1 to Fire Skills (Sorceress Only)'], tab: 4, x: 0, y: 0, w: 1, h: 3 }),
      makeItem({ id: 'j1', name: 'Argent Jewel of Freedom', baseName: 'Jewel', type: 'jewl', kind: 'misc', quality: 'magic', mods: ['Requirements -15%'], tab: 5, x: 1, y: 0, w: 1, h: 1 }),
      makeItem({ id: 'j2', name: 'Jewel of Wrath', baseName: 'Jewel', type: 'jewl', kind: 'misc', quality: 'magic', mods: ['+8 to Maximum Damage'], tab: 5, x: 8, y: 0, w: 1, h: 1 }),
      makeItem({ id: 'v1', name: 'Vendor Trash', baseName: 'Bastard Sword', type: 'swor', kind: 'weapon', quality: 'unique', tab: 1, x: 9, y: 0, w: 1, h: 4 }),
    ], []);
    const report = auditStashOrganization(acct, [
      { name: 'Vendor Trash', tab: 1, x: 9, y: 0, verdict: 'SELL', reason: 'Low-value unique' },
    ]);
    assert.equal(report.totalSharedItems, 5);
    assert.equal(report.inPlaceCount, 2); // j1 on T4 + j2 on T5
    assert.equal(report.vendorCount, 1);
    assert.equal(report.craftJewelCount, 1);
    assert.ok(report.actions.some((a) => a.itemName === 'Mage Plate' && a.toTab === 4));
    assert.ok(report.actions.some((a) => a.itemName === 'Burning Grand Charm' && a.action === 'MOVE_CHAR' && a.toLocation === 'BlizzSorc Personal Stash'));
    assert.ok(report.actions.some((a) => a.itemName === 'Vendor Trash' && a.action === 'VENDOR'));

    const synced = syncCleanupWithStashOrg(acct, [
      { name: 'Mage Plate', tab: 1, x: 0, y: 0, verdict: 'KEEP', reason: '3os base' },
      { name: 'Argent Jewel of Freedom', tab: 5, x: 1, y: 0, verdict: 'MOVE', target: 'Old Target', reason: 'Keeper jewel' },
      { name: 'Vendor Trash', tab: 1, x: 9, y: 0, verdict: 'SELL', reason: 'Low-value unique' },
    ], report);
    assert.equal(synced[0].verdict, 'MOVE');
    assert.equal(synced[0].target, 'Tab 4 · Runeword Bases');
    assert.equal(synced[1].verdict, 'KEEP');
    assert.equal(synced[1].target, undefined);
    assert.equal(synced[2].verdict, 'SELL');
  });

  it('computes accurate D2R IAS breakpoints for Smite + Fanaticism and Javazon Throw', () => {
    const fleshrender = makeItem({
      id: 'w1',
      name: 'Fleshrender',
      baseName: 'Barbed Club',
      code: '9sp',
      type: 'club',
      kind: 'weapon',
      slot: 'Weapon',
      container: 'equipped',
    });
    const blackFlail = makeItem({
      id: 'w2',
      name: 'Black [Flail]',
      baseName: 'Flail',
      code: 'fla',
      type: 'mace',
      kind: 'weapon',
      slot: 'Swap Weapon',
      container: 'swap',
      mods: ['+15% Increased Attack Speed'],
    });
    const skills = [
      { id: 97, name: 'Smite', points: 1, tab: 0 },
      { id: 122, name: 'Fanaticism', points: 20, tab: 1 },
    ];
    // 0% IAS with L24 Fanat (36 EIAS) & WSM 0 -> 8f Smite; 65% IAS -> hard-capped 6f Smite
    const smite0 = computeIasBreakpoints('Paladin', [fleshrender], [blackFlail], skills, 0, 4);
    assert.equal(smite0.length, 2);
    assert.equal(smite0[0].frames, 8);
    assert.equal(smite0[0].nextFrames, 7);
    assert.equal(smite0[1].frames, 7); // Black Flail WSM -10 + 15% weapon IAS -> 7f

    const smite65 = computeIasBreakpoints('Paladin', [fleshrender], [], skills, 65, 4);
    assert.equal(smite65[0].frames, 6);
    assert.equal(smite65[0].nextBp, undefined);

    // Javazon Ceremonial Javelin (WSM -10): 52% IAS -> 10f, next BP 89% (9f)
    const titans = makeItem({
      id: 'j1',
      name: "Titan's Revenge",
      baseName: 'Ceremonial Javelin',
      code: 'ama',
      type: 'ajav',
      kind: 'weapon',
      slot: 'Weapon',
      container: 'equipped',
    });
    const jav = computeIasBreakpoints('Amazon', [titans], [], [], 52, 0);
    assert.equal(jav[0].frames, 10);
    assert.equal(jav[0].currentBp, 52);
    assert.equal(jav[0].nextBp, 89);
    assert.equal(jav[0].nextFrames, 9);
  });

  it('computes batch crafting readiness and High-Rune cube-up ladder', () => {
    const acct = makeAccount(
      [
        makeItem({ id: 'jj1', name: 'Jewel of Wrath', baseName: 'Jewel', type: 'jewl', mods: ['+5 to Maximum Damage'], tab: 5, x: 7, y: 0 }),
        makeItem({ id: 'jj2', name: 'Garnet Jewel', baseName: 'Jewel', type: 'jewl', mods: ['Fire Resist +10%'], tab: 5, x: 8, y: 0 }),
        makeItem({ id: 'jj3', name: 'Ruby Jewel', baseName: 'Jewel', type: 'jewl', mods: ['Fire Resist +12%'], tab: 5, x: 9, y: 0 }),
        makeItem({ id: 'kj1', name: 'Realgar Jewel of Fervor', baseName: 'Jewel', type: 'jewl', mods: ['+15% Increased Attack Speed'], tab: 5, x: 0, y: 0 }),
      ],
      [
        { code: 'r08', name: 'Ral Rune', qty: 5 },
        { code: 'r21', name: 'Pul Rune', qty: 2 },
        { code: 'r22', name: 'Um Rune', qty: 1 },
        { code: 'r23', name: 'Mal Rune', qty: 1 },
        { code: 'r24', name: 'Ist Rune', qty: 1 },
        { code: 'r25', name: 'Gul Rune', qty: 1 },
      ],
    );
    acct.sharedStash!.tab6.push(
      { code: 'gpv', name: 'Perfect Amethyst', category: 'gem', quantity: 2 },
      { code: 'gzv', name: 'Flawless Amethyst', category: 'gem', quantity: 3 },
      { code: 'gpy', name: 'Perfect Topaz', category: 'gem', quantity: 6 },
    );
    const cr = computeCraftingReadiness(acct);
    assert.equal(cr.junkJewels, 3);
    assert.equal(cr.gcRerollsNow, 2);
    const casterAmy = cr.recipes.find((r) => r.name === 'Caster Amulet')!;
    assert.equal(casterAmy.readyNow, 2);
    assert.equal(casterAmy.withFlawlessCube, 3);
    // 2 Pul -> 1 Um (+1=2 Um) -> 1 Mal (+1=2 Mal) -> 1 Ist (+1=2 Ist) -> 1 Gul (+1=2 Gul) -> 1 Vex!
    assert.equal(cr.highestReachableRune, 'Vex');
    assert.equal(cr.runeLadder.find((e) => e.rune === 'Vex')!.reachableByCubing, 1);
  });
});
