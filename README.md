# d2r-mcp

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Read-only **Diablo II: Resurrected (*Reign of the Warlock*, save v105)** account inspector, **MCP server**, **CLI**, **Copilot CLI skill**, and **interactive Sanctuary HTML dashboard generator**.

Parses live offline `.d2s` character saves and `ModernSharedStashSoftCoreV2.d2i` (including Tab 6 stacked runes, gems, keys, essences, and Worldstone Shards) directly in TypeScript/Node — **strictly read-only**, never modifying your saves.

## Highlights

- **Full v105 Binary Save Parser:** Characters (including Warlock), skills, exact `gf` attributes, `Woo!` quest flags (Anya scrolls, Lam Esen, Larzuk sockets, Akara respecs), rolled item defenses, socketed children, and non-zero Tab 6 stackables.
- **Interactive Self-Contained HTML Dashboard (`d2r-mcp html`):**
  - **True 10×10 Shared Stash Grids (Tabs 1–5):** Every item rendered at its exact `(x, y)` coordinates with true `w×h` footprint, Grid/Cleanup Table toggle, live highlight/dim filtering, and `localStorage`-persisted checkboxes.
  - **Authentic Diablo II Hover Tooltips:** Floating gold-framed tooltips for **every item** (quality colors, rolled mods, set bonuses, socketed children, coords) AND **every runeword** (exact `'RuneOrder'`, Req Level, complete v105 roll ranges straight from game tables, and live `✓/✗` rune stock checkmarks).
  - **Interactive Character Paperdolls & Weapon-Swap Awareness:** Equipped gear + live **`W` Weapon Swap**, automatic **`On MF Swap`** detection (so logging out on MF swap never looks like broken Hell resists), Mercenary mini-paperdoll, Hell Resist & FCR/FHR Breakpoint bars, Quest & Larzuk Matrix, and 10×4 Inventory / 10×10 Personal Stash grids.
  - **33-Rune Ladder (`El #1 → Zod #33`) + Gem Matrix** for Tab 6, plus **Global `/` or `⌘K` Spotlight Search** with 1-click jump & gold pulse.
  - **Smart Stash Cleanup, Live `[[loc:Item]]` Tokens & Advice Drift Audit (`--advice advice.json`):** Built-in heuristic triage (`MOVE / KEEP / CRAFT / SELL`) painted right onto the 10×10 stash tiles, overridable via JSON or MCP with custom executive narratives, `P0/P1/P2/FARM` Next Steps checklists, per-character upgrade plans, and Build/Leveling Guides. Use `[[loc:Skin of the Vipermagi]]` inside advice text or guide tables to auto-resolve live coordinates on every render, and get an automatic audit of any uncurated new drops or orphaned entries!
- **7-Tool MCP Server (`d2r-mcp serve`):** Ready for GitHub Copilot CLI, Claude Desktop, and VS Code:
  - `d2r_account_overview` — roster summary, Hell resists, weapon-swap summary (`likelyOnMfSwap`), breakpoints, unclaimed Anya/Larzuk/Respecs, gold, Tab 6 highlights
  - `d2r_inspect_character` — deep-dive into one character (stats, skills, breakpoints, gear, swap, merc, stash)
  - `d2r_get_stash` — Shared Tabs 1–5 + Tab 6 non-zero stackables
  - `d2r_search_items` — cross-account search by name, mod, quality, ethereal, or sockets with exact `(tab, x, y)` coords
  - `d2r_craftable_runewords` — matches Tab 6 runes (+ optional 1-tier cube-up) against owned socketed & Larzuk bases with full v105 stats
  - `d2r_diff_saves` — rich session snapshot & diff (new drops with rolled mods / `[ETH]` / `ilvl`, moved/sold items, new alts, level-ups, completed quests, Tab 6 deltas)
  - `d2r_generate_dashboard` — generates the self-contained Sanctuary HTML dashboard with optional inline `advice` or `advicePath` and returns an `adviceAudit` report
- **Copilot CLI Skill:** Bundled in `skill/SKILL.md`.

## Quick Start

Requires **Node.js 20+**.

```bash
git clone https://github.com/eedahl/d2r-mcp.git
cd d2r-mcp
npm install
npm run build
```

Point `D2R_SAVE_DIR` at your offline D2R save folder (e.g., `~/Saved Games/Diablo II Resurrected` or a Syncthing-synced Steam Deck folder):

```bash
export D2R_SAVE_DIR="/path/to/Diablo II Resurrected"

node dist/cli.js overview
node dist/cli.js char BlizzSorc
node dist/cli.js stash --tab 6
node dist/cli.js stash-audit --advice examples/advice.example.json
node dist/cli.js search "life tap"
node dist/cli.js runewords --near
node dist/cli.js diff --save
node dist/cli.js html --out dashboard.html
```

### Custom Narratives, Cleanup Verdicts & Guides (`--advice`)

Pass an optional advice JSON file (see [`examples/advice.example.json`](examples/advice.example.json)) or send the same object via the `d2r_generate_dashboard` MCP tool:

```bash
node dist/cli.js html --out dashboard.html --advice examples/advice.example.json
```

## MCP Server Setup

### GitHub Copilot CLI (`~/.copilot/mcp-config.json`)

```json
{
  "mcpServers": {
    "d2r": {
      "type": "local",
      "command": "node",
      "args": ["/absolute/path/to/d2r-mcp/dist/cli.js", "serve"],
      "env": {
        "D2R_SAVE_DIR": "/absolute/path/to/Diablo II Resurrected"
      }
    }
  }
}
```

### Claude Desktop (`claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "d2r": {
      "command": "node",
      "args": ["/absolute/path/to/d2r-mcp/dist/cli.js", "serve"],
      "env": {
        "D2R_SAVE_DIR": "/absolute/path/to/Diablo II Resurrected"
      }
    }
  }
}
```

### Installing the Copilot Skill

```bash
mkdir -p ~/.copilot/skills/d2r-advisor
cp skill/SKILL.md ~/.copilot/skills/d2r-advisor/SKILL.md
```

## Development & Tests

```bash
npm run typecheck
npm test
```

## Attribution & Disclaimer

Vendors the MIT-licensed D2R v105 binary save parser core and game tables from [pyrosplat/Horadric-Loot-Box](https://github.com/pyrosplat/Horadric-Loot-Box) (see `src/vendor/horadric/LICENSE`).

Diablo II: Resurrected is a trademark of Blizzard Entertainment, Inc. This project is an independent, read-only fan tool and is not affiliated with or endorsed by Blizzard Entertainment.
