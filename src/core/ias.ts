import type { BreakpointSummary, ParsedItem, SkillEntry } from './types.js';

/**
 * Weapon Speed Modifiers (WSM) from D2R weapons.txt (lower = faster).
 * Covers common normal, exceptional, and elite bases across melee/jav/bow/claw classes.
 */
const WEAPON_WSM: Record<string, number> = {
  // Swords
  ssd: 0, scm: -20, sbr: -10, flc: 20, crs: 0, bsd: 0, lsd: -10, wsd: 0,
  '2hs': 0, clm: 10, gis: 0, bsw: 10, flb: -10, gsd: 10,
  '9ss': 0, '9sm': -20, '9sb': -10, '9fc': 20, '9cr': -10, '9bs': 0, '9ls': -10, '9wd': 0,
  '92h': 0, '9cm': 10, '9gs': 0, '9b9': 10, '9fb': -10, '9gd': 10,
  '7ss': 0, '7sm': -20, '7sb': -10, '7fc': 20, '7cr': -30, '7bs': 0, '7ls': -10, '7wd': 0,
  '72h': 0, '7cm': -5, '7gs': 0, '7b7': 0, '7fb': -10, '7gd': 5,
  // Axes
  hax: 0, axe: 10, '2ax': 10, mpi: -10, wax: 0, lax: -10, bax: 0, btx: 10, gax: 10, gix: 10,
  '9ha': 0, '9ax': 10, '92a': 10, '9mp': -10, '9wa': 0, '9la': -10, '9ba': 0, '9bt': 10, '9ga': 10, '9gi': 10,
  '7ha': 0, '7ax': 10, '72a': 10, '7mp': -10, '7wa': 0, '7la': -10, '7ba': 0, '7bt': 0, '7ga': -10, '7gi': 10,
  // Maces / Clubs / Scepters / Hammers
  clb: -10, spc: 0, mac: 0, mst: 10, fla: -10, whm: 20, mau: 10, gma: 20,
  scp: 0, gsc: 0, wsp: -10,
  '9cl': -10, '9sp': 0, '9ma': 0, '9mt': 10, '9fl': -10, '9wh': 20, '9m9': 10, '9gm': 20,
  '9sc': 0, '9qs': 0, '9ws': -10,
  '7cl': -10, '7sp': 0, '7ma': 0, '7mt': 10, '7fl': -10, '7wh': 20, '7m7': 10, '7gm': 20,
  '7sc': 0, '7qs': 0, '7ws': -10,
  // Polearms & Spears
  bar: 0, vou: 0, scy: -10, pax: 10, hal: 0, wsc: -10,
  spr: -10, tri: 0, brn: 0, spt: 0, pik: 20,
  '9b7': 0, '9vo': 0, '9s8': -10, '9pa': 10, '9h9': 0, '9wc': -10,
  '9sr': -10, '9tr': 0, '9br': 0, '9st': 0, '9p9': 20,
  '7o7': 0, '7vo': 10, '7s8': -10, '7pa': 10, '7h7': 0, '7wc': -10,
  '7sr': -20, '7tr': -10, '7br': -20, '7st': 0, '7p7': 20,
  // Javelins (Normal + Amazon)
  jav: -10, pil: 0, ssp: 0, glv: 20, tsp: -10,
  '9ja': -10, '9pi': 0, '9s9': 0, '9gl': 20, '9ts': -10,
  '7ja': -10, '7pi': 0, '7s7': 0, '7gl': 20, '7ts': -10,
  am5: -10, ama: -10, amf: -10,
  // Bows & Crossbows
  sbw: 0, hbw: -10, lbw: 0, cbw: -10, sbb: 0, lbb: 10, swb: 0, lwb: 10,
  '8sb': 0, '8hb': -10, '8lb': 0, '8cb': -10, '8s8': 0, '8l8': 10, '8sw': 0, '8lw': 10,
  '6sb': 0, '6hb': -10, '6lb': 0, '6cb': -10, '6s7': 0, '6l7': 10, '6sw': 0, '6lw': 10,
  am1: 0, am2: 10, am6: 0, am7: 10, amb: -10, amc: 10,
  // Claws (Assassin)
  ktr: 0, wrb: 0, axf: -10, ces: 0, clw: -10, btl: -30, skr: -10,
  '9ar': 0, '9wb': 0, '9xf': -10, '9cs': 0, '9lw': -10, '9tw': -30, '9qr': -10,
  '7ar': 0, '7wb': 0, '7xf': -10, '7cs': 0, '7lw': -10, '7tw': -30, '7qr': 0,
  // Daggers
  dgr: -20, dir: 0, kri: -20, bld: -10,
  '9dg': -20, '9di': 0, '9kr': -20, '9bl': -10,
  '7dg': -20, '7di': 0, '7kr': -20, '7bl': -10,
};

export function weaponWsm(code: string): number {
  return WEAPON_WSM[code.trim().toLowerCase()] ?? 0;
}

export function gearEias(ias: number): number {
  if (ias <= 0) return 0;
  return Math.floor((120 * ias) / (120 + ias));
}

function diminishSkillEias(level: number, base: number, span: number): number {
  if (level <= 0) return 0;
  return base + Math.floor((span * Math.floor((110 * level) / (level + 6))) / 100);
}

export function fanaticismEias(level: number): number {
  return diminishSkillEias(level, 10, 30);
}

export function burstOfSpeedEias(level: number): number {
  return diminishSkillEias(level, 15, 45);
}

export function frenzyEias(level: number): number {
  return diminishSkillEias(level, 7, 43);
}

function framesAt(baseFrames: number, minFrames: number, totalEias: number): number {
  const effectiveSpeed = Math.floor((256 * Math.min(175, Math.max(15, 100 + totalEias))) / 100);
  const f = Math.ceil((256 * baseFrames) / effectiveSpeed) - 1;
  return Math.max(minFrames, f);
}

function buildIasBreakpoint(
  variant: string,
  baseFrames: number,
  minFrames: number,
  wsm: number,
  skillEias: number,
  currentGearIas: number,
): BreakpointSummary {
  const evalFrames = (ias: number) => framesAt(baseFrames, minFrames, skillEias + gearEias(ias) - wsm);
  const curFrames = evalFrames(currentGearIas);

  // Find lowest IAS that achieves current frame tier
  let currentBp = 0;
  for (let ias = 0; ias <= currentGearIas; ias++) {
    if (evalFrames(ias) === curFrames) {
      currentBp = ias;
      break;
    }
  }

  // Find next faster breakpoint up to 250% gear IAS
  let nextBp: number | undefined;
  let nextFrames: number | undefined;
  if (curFrames > minFrames) {
    for (let ias = currentGearIas + 1; ias <= 250; ias++) {
      const f = evalFrames(ias);
      if (f < curFrames) {
        nextBp = ias;
        nextFrames = f;
        break;
      }
    }
  }

  return {
    stat: 'ias',
    variant,
    value: currentGearIas,
    currentBp,
    frames: curFrames,
    nextBp,
    nextFrames,
    needForNext: nextBp !== undefined ? Math.max(0, nextBp - currentGearIas) : undefined,
  };
}

function itemOwnIas(it: ParsedItem | undefined): number {
  if (!it) return 0;
  let sum = 0;
  for (const m of it.mods) {
    const hit = /\+(\d+)% Increased Attack Speed/i.exec(m);
    if (hit) sum += Number(hit[1]);
  }
  return sum;
}

function skillLevel(skills: SkillEntry[], name: string, allSkills: number): number {
  const entry = skills.find((s) => s.name.toLowerCase() === name.toLowerCase());
  return entry && entry.points > 0 ? entry.points + allSkills : 0;
}

/**
 * Computes class-relevant Attack Speed (IAS) breakpoints from equipped/swap weapons,
 * live total IAS, and active class speed skills (Fanaticism, Burst of Speed, Frenzy).
 */
export function computeIasBreakpoints(
  className: string,
  equipped: ParsedItem[],
  swap: ParsedItem[],
  skills: SkillEntry[],
  totalIas: number,
  allSkills: number,
): BreakpointSummary[] {
  const out: BreakpointSummary[] = [];
  const mainWeap = equipped.find((i) => i.slot === 'Weapon');
  const swapWeap = swap.find((i) => i.slot === 'Swap Weapon');
  const mainIas = Math.max(0, Math.round(totalIas));
  const nonWeaponIas = Math.max(0, mainIas - itemOwnIas(mainWeap));

  if (className === 'Paladin') {
    const fanatLvl = skillLevel(skills, 'Fanaticism', allSkills);
    const fEias = fanaticismEias(fanatLvl);
    const hasSmite = skills.some((s) => s.name === 'Smite' && s.points > 0);
    const auraTag = fanatLvl > 0 ? `, L${fanatLvl} Fanat` : '';
    if (hasSmite && mainWeap) {
      const wsm = weaponWsm(mainWeap.code);
      out.push(
        buildIasBreakpoint(
          `Smite (${mainWeap.baseName}, WSM ${wsm}${auraTag})`,
          12,
          6,
          wsm,
          fEias,
          mainIas,
        ),
      );
    }
    if (hasSmite && swapWeap && swapWeap.kind === 'weapon' && swapWeap.code !== mainWeap?.code) {
      const wsm = weaponWsm(swapWeap.code);
      const swapIas = nonWeaponIas + itemOwnIas(swapWeap);
      out.push(
        buildIasBreakpoint(
          `Swap Smite (${swapWeap.baseName}, WSM ${wsm}${auraTag})`,
          12,
          6,
          wsm,
          fEias,
          swapIas,
        ),
      );
    }
  } else if (className === 'Amazon' && mainWeap) {
    const wsm = weaponWsm(mainWeap.code);
    if (mainWeap.type === 'ajav' || mainWeap.type === 'jave') {
      out.push(
        buildIasBreakpoint(`Lightning Fury / Throw (${mainWeap.baseName}, WSM ${wsm})`, 16, 9, wsm, 0, mainIas),
      );
      out.push(
        buildIasBreakpoint(`Charged Strike (${mainWeap.baseName}, WSM ${wsm})`, 15, 7, wsm, 0, mainIas),
      );
    } else if (mainWeap.type === 'bow' || mainWeap.type === 'abow') {
      out.push(buildIasBreakpoint(`Bow Shot (${mainWeap.baseName}, WSM ${wsm})`, 14, 7, wsm, 0, mainIas));
    }
  } else if (className === 'Assassin' && mainWeap) {
    const bosLvl = skillLevel(skills, 'Burst of Speed', allSkills);
    const bEias = burstOfSpeedEias(bosLvl);
    const wsm = weaponWsm(mainWeap.code);
    const tag = bosLvl > 0 ? `, L${bosLvl} BoS` : '';
    out.push(buildIasBreakpoint(`Trap Laying (${mainWeap.baseName}, WSM ${wsm}${tag})`, 16, 9, wsm, bEias, mainIas));
  } else if (className === 'Barbarian' && mainWeap) {
    const frenzyLvl = skillLevel(skills, 'Frenzy', allSkills);
    const frEias = frenzyEias(frenzyLvl);
    const wsm = weaponWsm(mainWeap.code);
    const isTwoHand = ['pole', 'spea', 'staf', 'bow', 'xbow'].includes(mainWeap.type) || /maul|blade|sword|axe/i.test(mainWeap.baseName) && mainWeap.h === 4;
    const base = isTwoHand ? 17 : 14;
    const tag = frenzyLvl > 0 ? `, L${frenzyLvl} Frenzy` : '';
    out.push(buildIasBreakpoint(`${isTwoHand ? '2H' : '1H'} Melee (${mainWeap.baseName}, WSM ${wsm}${tag})`, base, 7, wsm, frEias, mainIas));
  }

  return out;
}
