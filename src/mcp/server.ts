import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';
import { computeCraftingReadiness } from '../core/crafting.js';
import { diffSnapshots, loadLatestSnapshot, saveSnapshot } from '../core/diff.js';
import { writeDashboardHtml } from '../core/html.js';
import { loadAccount } from '../core/parser.js';
import { matchRunewords } from '../core/runewords.js';
import { searchItems } from '../core/search.js';
import { auditStashOrganization } from '../core/stash-org.js';
import { resolveDashboardAdvice } from '../core/triage.js';
import type { DashboardAdvice } from '../core/types.js';

function jsonResult(data: unknown) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
  };
}

export function createD2rMcpServer(): McpServer {
  const server = new McpServer({
    name: 'd2r-mcp',
    version: '0.1.0',
  });

  server.tool(
    'd2r_account_overview',
    'Summarize all D2R characters (level, class, Hell resists, FCR/FHR/IAS/MF, unclaimed Anya/Larzuk/Respecs), shared gold, and Tab 6 highlights.',
    {
      saveDir: z.string().optional().describe('Override D2R_SAVE_DIR path'),
    },
    async ({ saveDir }) => {
      const account = loadAccount(saveDir);
      const overview = {
        saveDir: account.saveDir,
        generatedAt: account.generatedAt,
        sharedGold: account.sharedStash?.gold ?? 0,
        sharedStashSyncedAt: account.sharedStash?.mtimeIso,
        sharedStashItemCount: (account.sharedStash?.tabs ?? []).reduce((n, t) => n + t.items.length, 0),
        characters: account.characters.map((c) => ({
          name: c.name,
          level: c.level,
          className: c.className,
          hardcore: c.hardcore,
          mtimeIso: c.mtimeIso,
          baseStats: c.baseStats,
          hellResists: c.resists.hell,
          fcr: c.totalStats.fcr,
          fhr: c.totalStats.fhr,
          ias: c.totalStats.ias,
          magicFind: c.totalStats.magicFind,
          swapMagicFind: c.totalStats.swapMagicFind,
          swapSummary: c.swapSummary,
          anyaScrolls: c.quests.filter((q) => q.anyaScroll).length,
          openLarzuk: c.quests.filter((q) => q.larzukAvailable).map((q) => q.difficulty),
          openRespecs: c.quests.filter((q) => q.akaraRespecAvailable).map((q) => q.difficulty),
          missingLamEsen: c.quests.filter((q) => !q.lamEsen).map((q) => q.difficulty),
          hellBaalDone: c.quests.find((q) => q.difficulty === 'Hell')?.baal ?? false,
        })),
        tab6Runes: (account.sharedStash?.tab6 ?? [])
          .filter((e) => e.category === 'rune')
          .map((e) => `${e.name} x${e.quantity}`),
        tab6Specials: (account.sharedStash?.tab6 ?? [])
          .filter((e) => e.category === 'key' || e.category === 'essence' || e.category === 'shard')
          .map((e) => `${e.name} x${e.quantity}`),
      };
      return jsonResult(overview);
    },
  );

  server.tool(
    'd2r_inspect_character',
    'Inspect one D2R character in full detail: stats, skills, FCR/FHR/FBR breakpoints, resists, quests, equipped gear, swap, merc, charms, and personal stash.',
    {
      name: z.string().describe('Character name (case-insensitive)'),
      saveDir: z.string().optional().describe('Override D2R_SAVE_DIR path'),
    },
    async ({ name, saveDir }) => {
      const account = loadAccount(saveDir);
      const ch = account.characters.find((c) => c.name.toLowerCase() === name.toLowerCase());
      if (!ch) {
        return jsonResult({
          error: `Character "${name}" not found`,
          available: account.characters.map((c) => c.name),
        });
      }
      return jsonResult(ch);
    },
  );

  server.tool(
    'd2r_get_stash',
    'Read D2R shared stash tabs (1-5) and/or Tab 6 non-zero stackables (runes, gems, keys, essences, Worldstone Shards, potions).',
    {
      tab: z.number().int().min(1).max(6).optional().describe('Specific tab (1-5 for gear, 6 for stackables). Omit for all.'),
      quality: z
        .enum(['low', 'normal', 'superior', 'magic', 'set', 'rare', 'unique', 'crafted', 'runeword'])
        .optional()
        .describe('Filter Tabs 1-5 by quality'),
      saveDir: z.string().optional().describe('Override D2R_SAVE_DIR path'),
    },
    async ({ tab, quality, saveDir }) => {
      const account = loadAccount(saveDir);
      const st = account.sharedStash;
      if (!st) return jsonResult({ error: 'No shared stash file (.d2i) found in save directory.' });

      if (tab === 6) {
        return jsonResult({
          gold: st.gold,
          mtimeIso: st.mtimeIso,
          tab6: st.tab6,
          crafting: computeCraftingReadiness(account),
        });
      }
      const tabs = st.tabs
        .filter((t) => (tab ? t.tab === tab : true))
        .map((t) => ({
          tab: t.tab,
          items: quality ? t.items.filter((i) => i.quality === quality) : t.items,
        }));
      return jsonResult({
        fileName: st.fileName,
        mtimeIso: st.mtimeIso,
        gold: st.gold,
        tabs,
        tab6: tab ? undefined : st.tab6,
        crafting: tab ? undefined : computeCraftingReadiness(account),
      });
    },
  );

  server.tool(
    'd2r_search_items',
    'Search across all D2R characters (equipped, swap, merc, inventory, cube, personal stash) and shared stash by name, base, mod text, quality, ethereal, or sockets.',
    {
      query: z.string().optional().describe('Case-insensitive substring matched against item name, base, mods, and socketed items'),
      owner: z.string().optional().describe('Filter by character name or "Shared Stash"'),
      quality: z
        .enum(['low', 'normal', 'superior', 'magic', 'set', 'rare', 'unique', 'crafted', 'runeword'])
        .optional(),
      ethereal: z.boolean().optional(),
      minSockets: z.number().int().min(0).max(6).optional(),
      openSockets: z.number().int().min(0).max(6).optional(),
      runeword: z.boolean().optional(),
      saveDir: z.string().optional(),
    },
    async ({ query, owner, quality, ethereal, minSockets, openSockets, runeword, saveDir }) => {
      const account = loadAccount(saveDir);
      const hits = searchItems(account, {
        query,
        owner,
        quality,
        ethereal,
        minSockets,
        openSockets,
        runeword,
      });
      return jsonResult({ count: hits.length, results: hits });
    },
  );

  server.tool(
    'd2r_craftable_runewords',
    'Match Tab 6 runes (with optional 1-tier Horadric Cube upgrades) against all owned socketed and Larzuk-eligible bases.',
    {
      allowCubeUp: z.boolean().optional().default(true).describe('Allow 1-tier rune cubing (3x lower up to Lem, 2x from Pul+)'),
      filterName: z.string().optional().describe('Optional runeword name substring filter'),
      includeOneRuneAway: z.boolean().optional().default(true),
      saveDir: z.string().optional(),
    },
    async ({ allowCubeUp, filterName, includeOneRuneAway, saveDir }) => {
      const account = loadAccount(saveDir);
      const report = matchRunewords(account, { allowCubeUp, filterName });
      return jsonResult({
        runeCounts: report.runeCounts,
        readyNow: report.readyNow,
        needBase: report.needBase,
        oneRuneAway: includeOneRuneAway ? report.oneRuneAway : undefined,
      });
    },
  );

  server.tool(
    'd2r_diff_saves',
    'Compare current live D2R saves against the last saved snapshot (new drops, moved/sold items, level-ups, quests, Tab 6 rune/gem deltas). Optionally saves a new baseline snapshot.',
    {
      saveBaseline: z.boolean().optional().default(false).describe('Save current state as the new latest baseline snapshot'),
      snapshotDir: z.string().optional().describe('Override snapshot storage directory'),
      saveDir: z.string().optional(),
    },
    async ({ saveBaseline, snapshotDir, saveDir }) => {
      const current = loadAccount(saveDir);
      const prev = loadLatestSnapshot(snapshotDir);
      const diff = prev ? diffSnapshots(prev, current) : null;
      let savedPath: string | undefined;
      if (saveBaseline || !prev) {
        savedPath = saveSnapshot(current, snapshotDir);
      }
      return jsonResult({
        hadPreviousSnapshot: Boolean(prev),
        savedBaselinePath: savedPath,
        diff,
      });
    },
  );

  server.tool(
    'd2r_generate_dashboard',
    'Generate a self-contained dark-themed HTML account dashboard (roster, resists, breakpoints, filterable stash with persistent checkmarks, Tab 6 stock, craftable runewords, and latest diff).',
    {
      outputPath: z.string().describe('Destination path for the generated HTML file'),
      advicePath: z.string().optional().describe('Optional path to a DashboardAdvice JSON file with narratives, cleanup verdicts, next steps, and guides'),
      advice: z
        .object({
          title: z.string().optional(),
          subtitle: z.string().optional(),
          generatedNote: z.string().optional(),
          executiveSummary: z.array(z.string()).optional(),
          nextSteps: z
            .array(
              z.object({
                id: z.string().optional(),
                priority: z.enum(['P0', 'P1', 'P2', 'FARM']),
                title: z.string(),
                detail: z.string(),
                character: z.string().optional(),
                location: z.string().optional(),
              }),
            )
            .optional(),
          characterAdvice: z
            .record(
              z.string(),
              z.object({
                headline: z.string(),
                narrative: z.string(),
                nextSteps: z.array(z.string()).optional(),
                upgrades: z.array(z.string()).optional(),
              }),
            )
            .optional(),
          cleanup: z
            .array(
              z.object({
                name: z.string(),
                owner: z.string().optional(),
                tab: z.number().int().optional(),
                x: z.number().int().optional(),
                y: z.number().int().optional(),
                verdict: z.enum(['MOVE', 'KEEP', 'CRAFT', 'SELL']),
                reason: z.string(),
                target: z.string().optional(),
              }),
            )
            .optional(),
          guides: z
            .array(
              z.object({
                id: z.string(),
                title: z.string(),
                subtitle: z.string().optional(),
                character: z.string().optional(),
                sections: z.array(
                  z.object({
                    heading: z.string(),
                    note: z.string().optional(),
                    bullets: z.array(z.string()).optional(),
                    table: z
                      .object({
                        headers: z.array(z.string()),
                        rows: z.array(z.array(z.string())),
                      })
                      .optional(),
                  }),
                ),
              }),
            )
            .optional(),
        })
        .optional()
        .describe('Optional inline DashboardAdvice object (narratives, cleanup verdicts, next steps, build guides)'),
      saveDir: z.string().optional(),
      snapshotDir: z.string().optional(),
    },
    async ({ outputPath, advicePath, advice, saveDir, snapshotDir }) => {
      const account = loadAccount(saveDir);
      const runewords = matchRunewords(account);
      const prev = loadLatestSnapshot(snapshotDir);
      const diff = prev ? diffSnapshots(prev, account) : undefined;
      const loadedAdvice: DashboardAdvice | undefined =
        (advice as DashboardAdvice | undefined) ??
        (advicePath ? (JSON.parse(readFileSync(resolve(advicePath), 'utf8')) as DashboardAdvice) : undefined);
      const out = writeDashboardHtml(resolve(outputPath), account, runewords, diff, loadedAdvice);
      const { audit, cleanup } = resolveDashboardAdvice(account, runewords, loadedAdvice);
      const stashOrg = auditStashOrganization(account, cleanup, loadedAdvice?.stashPolicy);
      return jsonResult({
        outputPath: out,
        characters: account.characters.length,
        sharedItems: (account.sharedStash?.tabs ?? []).reduce((n, t) => n + t.items.length, 0),
        readyRunewords: runewords.readyNow.length,
        hasCustomAdvice: Boolean(loadedAdvice),
        adviceAudit: loadedAdvice ? audit : undefined,
        stashOrgSummary: {
          scorePct: stashOrg.scorePct,
          inPlaceCount: stashOrg.inPlaceCount,
          misplacedCount: stashOrg.misplacedCount,
          vendorCount: stashOrg.vendorCount,
        },
      });
    },
  );

  server.tool(
    'd2r_audit_stash',
    'Audit and enforce 5-tab shared stash + class-locker organization policy against live saves, returning an Organization Score, per-tab fill budgets, and exact MOVE/VENDOR enforcement actions.',
    {
      advicePath: z.string().optional().describe('Optional path to a DashboardAdvice JSON file containing cleanup verdicts and custom stashPolicy'),
      saveDir: z.string().optional(),
    },
    async ({ advicePath, saveDir }) => {
      const account = loadAccount(saveDir);
      const runewords = matchRunewords(account);
      const loadedAdvice: DashboardAdvice | undefined = advicePath
        ? (JSON.parse(readFileSync(resolve(advicePath), 'utf8')) as DashboardAdvice)
        : undefined;
      const { cleanup } = resolveDashboardAdvice(account, runewords, loadedAdvice);
      const report = auditStashOrganization(account, cleanup, loadedAdvice?.stashPolicy);
      return jsonResult(report);
    },
  );

  return server;
}

export async function startMcpServer(): Promise<void> {
  const server = createD2rMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}
