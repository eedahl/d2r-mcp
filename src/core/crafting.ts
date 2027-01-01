import { isKeeperSocketJewel } from './stash-org.js';
import type { AccountSnapshot, CraftingReadiness, CraftingRecipeCount, RuneLadderEntry } from './types.js';

const HIGH_RUNES = ['Pul', 'Um', 'Mal', 'Ist', 'Gul', 'Vex', 'Ohm', 'Lo', 'Sur', 'Ber', 'Jah', 'Cham', 'Zod'];

function gemQty(tab6Map: Map<string, number>, name: string): number {
  return tab6Map.get(name.toLowerCase()) ?? 0;
}

function runeQty(tab6Map: Map<string, number>, rune: string): number {
  return tab6Map.get(`${rune.toLowerCase()} rune`) ?? tab6Map.get(rune.toLowerCase()) ?? 0;
}

/**
 * Computes batch Horadric Cube crafting readiness from Tab 6 (runes + gems) and
 * Shared Stash junk jewels, plus a non-destructive High-Rune cube-up ladder (Pul -> Zod).
 */
export function computeCraftingReadiness(account: AccountSnapshot): CraftingReadiness {
  const tab6 = account.sharedStash?.tab6 ?? [];
  const stock = new Map<string, number>();
  for (const e of tab6) {
    stock.set(e.name.toLowerCase(), (stock.get(e.name.toLowerCase()) ?? 0) + e.quantity);
  }

  const allShared = (account.sharedStash?.tabs ?? []).flatMap((t) => t.items);
  const junkJewels = allShared.filter((it) => it.type === 'jewl' && !isKeeperSocketJewel(it)).length;

  const pAmethyst = gemQty(stock, 'Perfect Amethyst');
  const fAmethyst = gemQty(stock, 'Flawless Amethyst');
  const pRuby = gemQty(stock, 'Perfect Ruby');
  const fRuby = gemQty(stock, 'Flawless Ruby');
  const pSapphire = gemQty(stock, 'Perfect Sapphire');
  const fSapphire = gemQty(stock, 'Flawless Sapphire');
  const pTopaz = gemQty(stock, 'Perfect Topaz');
  const fTopaz = gemQty(stock, 'Flawless Topaz');
  const pEmerald = gemQty(stock, 'Perfect Emerald');
  const pDiamond = gemQty(stock, 'Perfect Diamond');
  const pSkull = gemQty(stock, 'Perfect Skull');

  const ral = runeQty(stock, 'Ral');
  const nef = runeQty(stock, 'Nef');
  const sol = runeQty(stock, 'Sol');
  const ith = runeQty(stock, 'Ith');
  const tal = runeQty(stock, 'Tal');
  const ort = runeQty(stock, 'Ort');
  const thul = runeQty(stock, 'Thul');
  const amn = runeQty(stock, 'Amn');

  const mkRecipe = (
    name: string,
    formula: string,
    parts: { label: string; have: number; withCube?: number }[],
  ): CraftingRecipeCount => {
    const readyNow = Math.min(...parts.map((p) => p.have));
    const withFlawlessCube = Math.min(...parts.map((p) => p.withCube ?? p.have));
    const sorted = [...parts].sort((a, b) => a.have - b.have);
    const bottleneck = `${sorted[0].label} (${sorted[0].have})`;
    const breakdown = parts.map((p) => `${p.label}: ${p.have}`).join(' · ');
    return { name, formula, readyNow, withFlawlessCube, bottleneck, breakdown };
  };

  const recipes: CraftingRecipeCount[] = [
    mkRecipe('Caster Amulet', 'Ral + P-Amethyst + Jewel + Magic Amulet', [
      { label: 'Ral', have: ral },
      { label: 'P-Amethyst', have: pAmethyst, withCube: pAmethyst + Math.floor(fAmethyst / 3) },
      { label: 'Junk Jewel', have: junkJewels },
    ]),
    mkRecipe('Blood Gloves', 'Nef + P-Ruby + Jewel + Magic Heavy/Sharkskin/Vampirebone', [
      { label: 'Nef', have: nef },
      { label: 'P-Ruby', have: pRuby, withCube: pRuby + Math.floor(fRuby / 3) },
      { label: 'Junk Jewel', have: junkJewels },
    ]),
    mkRecipe('Blood Ring', 'Sol + P-Ruby + Jewel + Magic Ring', [
      { label: 'Sol', have: sol },
      { label: 'P-Ruby', have: pRuby, withCube: pRuby + Math.floor(fRuby / 3) },
      { label: 'Junk Jewel', have: junkJewels },
    ]),
    mkRecipe('Caster Belt', 'Ith + P-Amethyst + Jewel + Magic Light/Sharkskin/Vampirefang', [
      { label: 'Ith', have: ith },
      { label: 'P-Amethyst', have: pAmethyst, withCube: pAmethyst + Math.floor(fAmethyst / 3) },
      { label: 'Junk Jewel', have: junkJewels },
    ]),
    mkRecipe('Blood Belt', 'Tal + P-Ruby + Jewel + Magic Belt/Mesh/Mithril', [
      { label: 'Tal', have: tal },
      { label: 'P-Ruby', have: pRuby, withCube: pRuby + Math.floor(fRuby / 3) },
      { label: 'Junk Jewel', have: junkJewels },
    ]),
    mkRecipe('Hit Power Gloves', 'Ort + P-Sapphire + Jewel + Magic Chain/Heavy/Vambraces', [
      { label: 'Ort', have: ort },
      { label: 'P-Sapphire', have: pSapphire, withCube: pSapphire + Math.floor(fSapphire / 3) },
      { label: 'Junk Jewel', have: junkJewels },
    ]),
    mkRecipe('Cube-Socket Body Armor', 'Tal + Thul + P-Topaz + 0os Normal Armor', [
      { label: 'Tal', have: tal },
      { label: 'Thul', have: thul },
      { label: 'P-Topaz', have: pTopaz, withCube: pTopaz + Math.floor(fTopaz / 3) },
    ]),
    mkRecipe('Cube-Socket Weapon', 'Ral + Amn + P-Amethyst + 0os Normal Weapon', [
      { label: 'Ral', have: ral },
      { label: 'Amn', have: amn },
      { label: 'P-Amethyst', have: pAmethyst, withCube: pAmethyst + Math.floor(fAmethyst / 3) },
    ]),
  ];

  const nonCraftPGems = pTopaz + pSapphire + pEmerald + pDiamond + pSkull;
  const gcRerollsNow = Math.floor(nonCraftPGems / 3);

  // High-Rune Cube-Up Ladder (Pul #21 -> Zod #33, 2:1 ratio at every step)
  const runeLadder: RuneLadderEntry[] = [];
  let carry = 0;
  let highestReachable = 'None';
  for (let i = 0; i < HIGH_RUNES.length; i++) {
    const rune = HIGH_RUNES[i];
    const direct = runeQty(stock, rune);
    const totalIfCubedFromBelow = direct + carry;
    if (totalIfCubedFromBelow > 0) highestReachable = rune;
    runeLadder.push({
      rune,
      runeNumber: 21 + i,
      owned: direct,
      reachableByCubing: totalIfCubedFromBelow,
    });
    carry = Math.floor(totalIfCubedFromBelow / 2);
  }

  return {
    junkJewels,
    gcRerollsNow,
    nonCraftPGems,
    recipes,
    highestReachableRune: highestReachable,
    runeLadder,
  };
}
