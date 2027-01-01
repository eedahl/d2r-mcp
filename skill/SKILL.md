---
name: d2r-advisor
description: Inspect and optimize offline Diablo II: Resurrected (Reign of the Warlock v105) characters and shared stash via the d2r-mcp server or CLI. Use when the user asks about their D2R characters, stash cleanup, drops, runewords, breakpoints, respecs, or leveling guides.
---

# Diablo II: Resurrected (v105) Account Advisor

Use the `d2r-mcp` MCP tools (or `d2r-mcp` CLI fallback) to read live binary `.d2s` and `ModernSharedStashSoftCoreV2.d2i` saves directly — never guess item stats, socket counts, or rune quantities from stale dumps.

## Tool Workflow

1. **Start with `d2r_account_overview`** (or `d2r_diff_saves` when the user says "refresh", "what dropped", or "I played some more") to see live sync timestamps, character roster, Hell resists, **`swapSummary`** (check `likelyOnMfSwap` before flagging low resists — characters often log out on their MF weapon swap!), unclaimed Anya/Larzuk/Respecs, and Tab 6 rune highlights.
   - `d2r_diff_saves` now returns **character level/quest deltas** and **rolled mods + `[ETH]` + `ilvl` on every newly added item**, so inspect those rolls right away before calling extra searches.
2. **Use `d2r_inspect_character`** before recommending any gear swap, respec, or charm move — always verify:
   - Exact **Strength / Dexterity requirements** against `baseStats` + gear bonuses.
   - Exact **FCR / FHR / FBR / IAS breakpoints** (including Weapon Speed Modifier + Fanaticism/BoS/Frenzy IAS frames!).
   - **`mods` vs `setBonusMods`**: standalone set items keep 2-piece+/full-set bonuses in `setBonusMods` (never treat inactive set bonuses as active gear stats!).
   - Unclaimed **Lam Esen (+5 stats)**, **Anya (+10 All Res)**, **Larzuk sockets**, and **Akara respecs**.
3. **Use `d2r_get_stash` / `d2r_search_items`** for exact `(tab, x, y)` coordinates, actual rolled defense / socket counts, and Tab 6 **Batch Crafting Readiness + High-Rune Cube Ladder** (`crafting` field). Tab 6 already filters out `0`-quantity empty stackable slots.
4. **Use `d2r_craftable_runewords`** to check ready-now and 1-rune-away crafts (including 1-tier Horadric Cube upgrades) against owned socketed and Larzuk-eligible bases.
5. **Use `d2r_audit_stash`** (or `d2r-mcp stash-audit`) whenever the user asks to organize, audit, or enforce their stash — it scores all 5 shared tabs against the 5-Tab + Class-Lockers blueprint (`Inbox & Hot-Swaps`, `Shared Weapons & Shields`, `Shared Armor & Twink Box`, `Runeword Bases`, `Charms, Jewelry & Crafting`), flags tab fill-budget violations and duplicate bases, and emits exact `VENDOR` / `MOVE_CHAR` / `MOVE_TAB` instructions.
6. **Use `d2r_generate_dashboard`** with an inline `advice` object (or `advicePath`) whenever the user wants a full assessment, stash cleanup, next steps, or leveling guides:
   - Prefer dynamic **`[[loc:Item Name]]`** tokens inside `advice.json` (narratives, next steps, and Build Guide tables) so coordinates auto-resolve to live locations (`T1 (5,0)`, `Hork Stash`, etc.) on every render and never drift when items are muled or reorganized.
   - Always inspect the returned **`adviceAudit`** (`uncuratedItems`, `orphanedCleanupEntries`, `unresolvedTokens`) after generating a dashboard so new drops never silently fall back to generic heuristics!

## Guardrails

- **Read-only:** Never modify `.d2s` or `.d2i` save files.
- **Whole-account SSF mindset:** Don't recommend vendoring strong future-class items or universal twinking staples unless they are strictly outclassed duplicates.
- **Travincal / Hork Barbarian rule:** Never recommend Cold Damage (e.g., Raven Frost, Holy Freeze merc, 2pc IK Maul) for a Find Item Travincal farmer because shattered corpses cannot be horked.
- **Normalization:** `d2r-mcp` automatically normalizes internal `"Hysteria"` → `"Hustle"`.
