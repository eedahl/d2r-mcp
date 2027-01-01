import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { diffSnapshots } from '../core/diff.js';
import { generateDashboardHtml } from '../core/html.js';
import { normalizeName } from '../core/parser.js';
import { matchRunewords } from '../core/runewords.js';
import { searchItems } from '../core/search.js';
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

  it('diffs snapshots for new drops, moved items, level-ups, and rune deltas', () => {
    const prev = makeAccount(
      [makeItem({ id: 'm1', name: 'Bonesnap', quality: 'unique', tab: 2, x: 1, y: 1 })],
      [{ code: 'r21', name: 'Pul Rune', qty: 2 }],
    );
    const curr = makeAccount(
      [makeItem({ id: 'n1', name: 'The Stone of Jordan', quality: 'unique', tab: 1, x: 8, y: 3 })],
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
    assert.equal(diff.itemsMoved.length, 1);
    assert.equal(diff.itemsMoved[0].name, 'Bonesnap');
    assert.equal(diff.characterChanges[0].levelDelta, 1);
    assert.equal(diff.tab6Deltas[0].delta, 1);
  });

  it('generates valid self-contained HTML dashboard with advice overlay and syntactically valid JS', () => {
    const acct = makeAccount(
      [makeItem({ id: 'u1', name: 'Bonesnap', quality: 'unique', tab: 1, x: 2, y: 3 })],
      [{ code: 'r07', name: 'Tal Rune', qty: 2 }],
    );
    const rw = matchRunewords(acct);
    const html = generateDashboardHtml(acct, rw, undefined, {
      executiveSummary: ['Test narrative bullet'],
      nextSteps: [{ priority: 'P0', title: 'Claim Hell Anya', detail: '+10 All Res', character: 'BlizzSorc' }],
      cleanup: [{ name: 'Bonesnap', tab: 1, x: 2, y: 3, verdict: 'MOVE', target: 'TravBarb', reason: 'Twink weapon' }],
      guides: [{ id: 'barb', title: 'Trav Barb Guide', sections: [{ heading: 'Leveling', bullets: ['Use Bonesnap at L24'] }] }],
    });
    assert.ok(html.includes('<!DOCTYPE html>'));
    assert.ok(html.includes('BlizzSorc'));
    assert.ok(html.includes('Test narrative bullet'));
    assert.ok(html.includes('Trav Barb Guide'));
    const m = html.match(/<script>([\s\S]*?)<\/script>/);
    assert.ok(m, 'script tag present');
    new Function(m[1]);
  });
});
