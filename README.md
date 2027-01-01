# d2r-mcp

Read-only **Diablo II: Resurrected (*Reign of the Warlock*, save v105)** account inspector, **MCP server**, **CLI**, **Copilot CLI skill**, and **self-contained HTML dashboard generator**.

Parses live offline `.d2s` character files and `ModernSharedStashSoftCoreV2.d2i` (including Tab 6 stacked runes, gems, keys, essences, and Worldstone Shards) without ever modifying your saves.

## Features

- **Full v105 Binary Parsing:** Characters (including Warlock!), skills, exact `gf` attributes, `Woo!` quest flags (Anya scrolls, Lam Esen, Larzuk sockets, Akara respecs), rolled item defenses, exact socketed children, and non-zero Tab 6 stackables.
- **MCP Server (`d2r-mcp`):** 7 focused tools ready for GitHub Copilot CLI, Claude Desktop, or VS Code:
  - `d2r_account_overview` — roster summary, Hell resists, breakpoints, unclaimed quests, gold, Tab 6 highlights
  - `d2r_inspect_character` — deep-dive into one character (stats, skills, breakpoints, gear, swap, merc, stash)
  - `d2r_get_stash` — Shared Tabs 1–5 + Tab 6 non-zero stackables
  - `d2r_search_items` — cross-account search by name, mod, quality, ethereal, or sockets with exact `(tab, x, y)` coords
  - `d2r_craftable_runewords` — matches Tab 6 runes (+ optional 1-tier cube-up) against your owned socketed & Larzuk bases
  - `d2r_diff_saves` — snapshot & diff live saves (new drops, moved/sold items, level-ups, quests, Tab 6 deltas)
  - `d2r_generate_dashboard` — writes a self-contained Sanctuary-themed interactive HTML dashboard (10×10 visual stash grids with `MOVE/KEEP/CRAFT/SELL` cleanup verdicts & persistent checkboxes, authentic Diablo II item & runeword hover tooltips, interactive character paperdolls with live `W` weapon swap, Hell resist & FCR/FHR breakpoint bars, 33-rune ladder, gem matrix, global `/` / `⌘K` spotlight search, plus pluggable `--advice advice.json` for AI narratives, Next Steps checklists, and Build Guides)
- **CLI:** Same capabilities from your terminal (`overview`, `char`, `stash`, `search`, `runewords`, `diff`, `html`).
- **Copilot CLI Skill:** Bundled in `skill/SKILL.md`.

## Quick Start

```bash
npm install
npm run build
```

Point `D2R_SAVE_DIR` at your D2R save folder (e.g., Syncthing-synced Steam Deck saves):

```bash
export D2R_SAVE_DIR="/path/to/Diablo II Resurrected"

node dist/cli.js overview
node dist/cli.js char Adablada
node dist/cli.js search "life tap"
node dist/cli.js runewords --near
node dist/cli.js diff --save
node dist/cli.js html --out dashboard.html
node dist/cli.js html --out dashboard.html --advice advice.json
```

## MCP Server Configuration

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

### Installing the Copilot Skill

```bash
mkdir -p ~/.copilot/skills/d2r-advisor
cp skill/SKILL.md ~/.copilot/skills/d2r-advisor/SKILL.md
```

## Tests

```bash
npm test
```

## Attribution

Vendors the MIT-licensed D2R v105 binary save parser core and game tables from [pyrosplat/Horadric-Loot-Box](https://github.com/pyrosplat/Horadric-Loot-Box) (see `src/vendor/horadric/LICENSE`). Diablo II: Resurrected is © Blizzard Entertainment.
