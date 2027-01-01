import { writeFileSync } from 'node:fs';
import { computeCraftingReadiness } from './crafting.js';
import { auditStashOrganization, syncCleanupWithStashOrg } from './stash-org.js';
import { resolveDashboardAdvice } from './triage.js';
import type { AccountSnapshot, DashboardAdvice, RunewordReport, SnapshotDiff } from './types.js';

function safeJson(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

export function generateDashboardHtml(
  account: AccountSnapshot,
  runewords: RunewordReport,
  diff?: SnapshotDiff,
  userAdvice?: DashboardAdvice,
): string {
  const resolvedAdvice = resolveDashboardAdvice(account, runewords, userAdvice);
  const stashOrg = auditStashOrganization(account, resolvedAdvice.cleanup, userAdvice?.stashPolicy);
  const crafting = computeCraftingReadiness(account);
  const advice = {
    ...resolvedAdvice,
    cleanup: syncCleanupWithStashOrg(account, resolvedAdvice.cleanup, stashOrg),
  };
  const payload = {
    account,
    runewords,
    diff: diff ?? null,
    advice,
    stashOrg,
    crafting,
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>D2R Sanctuary Dashboard</title>
<style>
:root{
  --bg:#0b0d12;--bg2:#11151e;--card:#151a25;--card2:#1b2130;--border:#293145;--border-gold:#6d5830;
  --text:#e7eaf2;--muted:#8d96ad;--gold:#dfb86e;--gold-dim:#9c7f47;--crimson:#9e2a2b;
  --good:#56d388;--warn:#e8a848;--bad:#f26868;
  --q-unique:#c9a66b;--q-set:#3ee049;--q-rare:#f2e25c;--q-magic:#7394ff;--q-crafted:#f3943c;--q-runeword:#ecc676;--q-normal:#d6dae4;--q-superior:#e8ebf3;--q-low:#8e95a6;
  --eth:#8fd0ff;
}
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:radial-gradient(ellipse at top,#17131a 0%,var(--bg) 52%);color:var(--text);font:13.5px/1.48 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;min-height:100vh}
.wrap{max-width:1360px;margin:0 auto;padding:16px 20px 48px}
header.topbar{position:sticky;top:0;z-index:40;background:rgba(11,13,18,.92);backdrop-filter:blur(10px);border-bottom:1px solid var(--border);margin:-16px -20px 16px;padding:12px 20px}
.topbar-in{max-width:1360px;margin:0 auto;display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap}
.brand{display:flex;align-items:center;gap:10px}
.crest{width:30px;height:30px;border-radius:7px;background:linear-gradient(135deg,#611618,#b5883b);border:1px solid var(--gold-dim);display:grid;place-items:center;font-weight:800;color:#fff;font-size:13px;letter-spacing:-.5px;box-shadow:0 0 16px rgba(223,184,110,.22)}
.brand h1{margin:0;font-size:17px;color:var(--gold);letter-spacing:.03em;font-weight:700}
.brand .sub{font-size:11.5px;color:var(--muted)}
.gsearch-wrap{position:relative;flex:1;max-width:440px;min-width:220px}
.gsearch{width:100%;background:#0e121a;border:1px solid var(--border);border-radius:8px;padding:7px 54px 7px 12px;color:var(--text);font-size:13px;outline:none;transition:border-color .15s,box-shadow .15s}
.gsearch:focus{border-color:var(--gold);box-shadow:0 0 0 2px rgba(223,184,110,.15)}
.kbd{position:absolute;right:8px;top:50%;transform:translateY(-50%);font-size:11px;color:var(--muted);background:var(--card2);border:1px solid var(--border);border-radius:4px;padding:1px 5px;pointer-events:none}
.gresults{position:absolute;left:0;right:0;top:calc(100% + 6px);background:#121621;border:1px solid var(--border-gold);border-radius:10px;max-height:420px;overflow:auto;box-shadow:0 16px 40px rgba(0,0,0,.7);display:none;z-index:60}
.gresults.open{display:block}
.gres-item{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 12px;border-bottom:1px solid #1e2433;cursor:pointer}
.gres-item:hover{background:#1d2436}
.gres-item:last-child{border-bottom:none}
.nav{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:16px}
.tab-btn{background:var(--card);color:var(--text);border:1px solid var(--border);border-radius:7px;padding:6px 12px;cursor:pointer;font-size:12.5px;transition:all .12s;display:inline-flex;align-items:center;gap:6px}
.tab-btn:hover{border-color:var(--gold-dim)}
.tab-btn.active{background:linear-gradient(180deg,#e4c27c,#b99044);color:#111;border-color:var(--gold);font-weight:700;box-shadow:0 2px 10px rgba(223,184,110,.25)}
.tab-btn .badge{font-size:10.5px;opacity:.8;background:rgba(0,0,0,.22);padding:0 5px;border-radius:9px}
.panel{display:none}.panel.active{display:block}

.card{background:var(--card);border:1px solid var(--border);border-radius:11px;padding:14px 16px;margin-bottom:14px;box-shadow:0 4px 18px rgba(0,0,0,.24)}
.card h3{margin:0 0 10px;font-size:12.5px;color:var(--gold);text-transform:uppercase;letter-spacing:.07em;display:flex;align-items:center;justify-content:space-between;gap:8px}
.muted{color:var(--muted)}.small{font-size:12px}
.kpi-row{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:14px}
.kpi{background:var(--card);border:1px solid var(--border);border-radius:10px;padding:11px 14px}
.kpi .lbl{font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:.05em}
.kpi .val{font-size:20px;font-weight:700;color:var(--gold);margin-top:2px}
.roster-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(290px,1fr));gap:12px;margin-bottom:14px}
.char-card{background:linear-gradient(180deg,var(--card2),var(--card));border:1px solid var(--border);border-radius:11px;padding:13px 15px;cursor:pointer;transition:transform .12s,border-color .15s,box-shadow .15s}
.char-card:hover{transform:translateY(-2px);border-color:var(--gold-dim);box-shadow:0 8px 24px rgba(0,0,0,.38)}
.char-card-top{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px}
.char-name{font-size:16px;font-weight:700;color:var(--text)}
.char-cls{font-size:12px;color:var(--gold)}

.pills{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}
.pill{background:#0f131c;border:1px solid var(--border);border-radius:6px;padding:3px 8px;font-size:12px;display:inline-flex;align-items:center;gap:4px}
.pill.ok{border-color:rgba(86,211,136,.35);color:var(--good)}
.pill.warn{border-color:rgba(232,168,72,.4);color:var(--warn)}

.res-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:8px 0}
.res-cell{background:#0f131c;border:1px solid var(--border);border-radius:7px;padding:6px 8px}
.res-top{display:flex;justify-content:space-between;font-size:11.5px;font-weight:700;margin-bottom:4px}
.bar-bg{height:5px;border-radius:99px;background:#202739;overflow:hidden}
.bar-fill{height:100%;border-radius:99px;transition:width .25s}
.bp-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:8px;margin-top:8px}
.bp-box{background:#0f131c;border:1px solid var(--border);border-radius:7px;padding:7px 10px}
.bp-head{display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px}

.char-layout{display:grid;grid-template-columns:360px 1fr;gap:14px;align-items:start}
@media(max-width:960px){.char-layout{grid-template-columns:1fr}}
.paperdoll{display:grid;grid-template-columns:repeat(5,1fr);grid-template-rows:repeat(4,62px);gap:6px;background:radial-gradient(circle at center,#1d1921,#0d1017);border:1px solid var(--border-gold);border-radius:10px;padding:10px}
.pd-slot{background:rgba(12,15,22,.85);border:1px dashed #2e364c;border-radius:6px;padding:4px 5px;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;position:relative;overflow:hidden;cursor:default;transition:border-color .15s,box-shadow .15s}
.pd-slot.filled{border-style:solid;cursor:pointer}
.pd-slot.filled:hover{box-shadow:0 0 12px rgba(223,184,110,.35);z-index:2}
.pd-slot .sl-lbl{font-size:9px;text-transform:uppercase;color:#667089;letter-spacing:.05em;position:absolute;top:2px;left:4px}
.pd-slot .sl-name{font-size:11px;font-weight:650;line-height:1.18;margin-top:6px;word-break:break-word;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.pd-helm{grid-column:3;grid-row:1}
.pd-amu{grid-column:4;grid-row:1}
.pd-weap{grid-column:1/3;grid-row:1/3}
.pd-armor{grid-column:3;grid-row:2/4}
.pd-shield{grid-column:4/6;grid-row:2/4}
.pd-gloves{grid-column:1;grid-row:3/5}
.pd-ringl{grid-column:2;grid-row:3}
.pd-belt{grid-column:3;grid-row:4}
.pd-ringr{grid-column:4;grid-row:4}
.pd-boots{grid-column:5;grid-row:4}
.pd-swap-btn{grid-column:2;grid-row:4;background:#1e2436;border:1px solid var(--gold-dim);color:var(--gold);border-radius:6px;cursor:pointer;font-size:11px;font-weight:700;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px}
.pd-swap-btn:hover{background:#2b3248}
.pd-swap-btn.swapped{background:var(--gold);color:#111}
.item-ref{border-bottom:1px dotted currentColor;cursor:help;font-weight:500}
.item-ref:hover{filter:brightness(1.18)}
.merc-doll{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:8px}
.merc-doll .pd-slot{height:64px}

.stash-toolbar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px}
.subtabs{display:flex;flex-wrap:wrap;gap:5px}
.subtab{background:#0f131c;color:var(--text);border:1px solid var(--border);border-radius:6px;padding:5px 10px;cursor:pointer;font-size:12px}
.subtab.active{border-color:var(--gold);color:var(--gold);background:#1f1c16;font-weight:700}
input[type=search],select{background:#0e121a;color:var(--text);border:1px solid var(--border);border-radius:6px;padding:5px 9px;font-size:12.5px}
.grid-scroll{overflow-x:auto;padding-bottom:4px}
.d2-grid{
  --cell:54px;
  position:relative;
  display:grid;
  grid-template-columns:repeat(10,var(--cell));
  grid-template-rows:repeat(10,var(--cell));
  gap:2px;
  background:#0a0c11;
  border:2px solid var(--border-gold);
  border-radius:8px;
  padding:4px;
  width:max-content;
  box-shadow:inset 0 0 30px rgba(0,0,0,.85);
}
.d2-grid.inv-grid{grid-template-rows:repeat(4,var(--cell))}
.d2-cell{background:#121620;border:1px solid #1b2130;border-radius:3px}
.d2-tile{
  position:absolute;
  border-radius:5px;
  padding:3px 4px;
  display:flex;
  flex-direction:column;
  justify-content:center;
  align-items:center;
  text-align:center;
  cursor:pointer;
  overflow:hidden;
  user-select:none;
  transition:transform .1s,box-shadow .12s,opacity .15s;
  z-index:2;
}
.d2-tile:hover{z-index:10;transform:scale(1.03);box-shadow:0 0 16px rgba(223,184,110,.55)}
.d2-tile.dim{opacity:.16;filter:grayscale(.7)}
.d2-tile.hit{box-shadow:0 0 0 2px var(--gold),0 0 18px rgba(223,184,110,.7);z-index:8}
.d2-tile.pulse{animation:pulseGold 1.1s ease-in-out 3}
@keyframes pulseGold{0%,100%{box-shadow:0 0 0 2px var(--gold),0 0 14px var(--gold)}50%{box-shadow:0 0 0 4px #fff,0 0 28px var(--gold)}}
.d2-tile.done{opacity:.28}
.d2-tile.done::after{content:"✓";position:absolute;inset:0;display:grid;place-items:center;font-size:22px;font-weight:800;color:var(--good);background:rgba(0,0,0,.45)}
.d2-tile .t-name{font-size:10px;font-weight:650;line-height:1.12;word-break:break-word;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.d2-tile.sz-1x1 .t-name{font-size:9px;-webkit-line-clamp:2}
.d2-tile .t-pips{position:absolute;bottom:2px;right:3px;font-size:8.5px;letter-spacing:1px;line-height:1}
.d2-tile .t-eth{position:absolute;top:1px;left:3px;font-size:8px;font-weight:800;color:var(--eth);text-shadow:0 1px 2px #000}
.d2-tile .t-verd{position:absolute;top:2px;right:2px;font-size:8px;font-weight:800;line-height:1;padding:1px 3px;border-radius:3px;letter-spacing:.03em;box-shadow:0 1px 3px rgba(0,0,0,.7)}
.v-MOVE{background:#123846;color:#5ce1ff;border:1px solid #2b8ca8}
.v-KEEP{background:#143622;color:#56d388;border:1px solid #2b7a4b}
.v-CRAFT{background:#2d1a47;color:#c792ff;border:1px solid #6b3fa0}
.v-SELL{background:#471619;color:#ff7b7b;border:1px solid #a83238}
.vbadge{display:inline-block;font-size:10px;font-weight:750;padding:1px 6px;border-radius:4px;letter-spacing:.04em;white-space:nowrap}
.briefing{border-left:3px solid var(--gold);background:linear-gradient(90deg,rgba(223,184,110,.08),var(--card) 38%);padding:16px 20px}
.briefing ul{margin:6px 0 0;padding-left:18px;display:grid;gap:8px}
.briefing li{margin:0;color:#dce1ec;line-height:1.62;font-size:13.5px}
.step-row{display:flex;align-items:flex-start;gap:12px;padding:11px 12px;border-bottom:1px solid #202738;border-radius:7px;transition:background .12s}
.step-row:hover{background:#1b2233}
.step-row:last-child{border-bottom:none}
.step-row.done{opacity:.38;text-decoration:line-through}
.step-title{font-weight:650;font-size:13.5px;line-height:1.4;margin-bottom:3px}
.step-detail{font-size:12.5px;color:#aeb7ca;line-height:1.58}
.pri{font-size:10px;font-weight:800;padding:2px 6px;border-radius:4px;letter-spacing:.04em;flex-shrink:0;margin-top:2px}
.pri-P0{background:#4a1719;color:#ff8080;border:1px solid #a83238}
.pri-P1{background:#3d2b10;color:#f5c062;border:1px solid #966b22}
.pri-P2{background:#1a2842;color:#8bb4ff;border:1px solid #3c5c94}
.pri-FARM{background:#143622;color:#56d388;border:1px solid #2b7a4b}
.prog-wrap{display:flex;align-items:center;gap:8px;min-width:140px}
.prog-bar{flex:1;height:6px;background:#1e2436;border-radius:99px;overflow:hidden}
.prog-fill{height:100%;background:linear-gradient(90deg,var(--gold-dim),var(--good));transition:width .2s}
.char-advice{border-left:3px solid var(--gold);background:linear-gradient(90deg,rgba(223,184,110,.07),var(--card) 45%);padding:16px 20px}
.char-advice p{margin:6px 0 12px;color:#dce1ec;line-height:1.62;font-size:13.5px}
.char-advice ul{margin:6px 0 0;padding-left:18px;font-size:13px;display:grid;gap:7px;line-height:1.55}
.char-advice li{margin:0}
.guide-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(460px,1fr));gap:14px}
@media(max-width:600px){.guide-grid{grid-template-columns:1fr}}
.guide-card{padding:16px 20px}
.guide-card.wide{grid-column:1 / -1}
.guide-note{color:#aeb7ca;font-size:13px;line-height:1.58;margin:0 0 12px}
.guide-list{margin:0;padding-left:18px;display:grid;gap:9px}
.guide-list li{color:#dce1ec;font-size:13px;line-height:1.6}
.guide-tbl-wrap{overflow-x:auto;margin-top:6px}
.guide-tbl th{background:#0f131c;padding:7px 10px}
.guide-tbl td{padding:8px 10px;line-height:1.48;font-size:12.8px}
.loc-chip{display:inline-block;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;padding:1px 6px;border-radius:4px;background:#1e1a12;border:1px solid #594626;color:var(--gold);white-space:nowrap}
.lvl-chip{display:inline-block;font-size:11px;font-weight:700;padding:0 5px;border-radius:4px;background:#192338;border:1px solid #32466e;color:#99bdff;white-space:nowrap}
.lead{color:#f4f6fb;font-weight:650}
.arr{color:var(--gold);font-weight:700;padding:0 2px}
.rw-hover{cursor:help}
.rw-hover:hover{background:#1f2638}
#d2tip .tip-rw-runes{font-size:12.5px;color:var(--q-crafted);font-weight:700;margin-bottom:4px;letter-spacing:.02em}
#d2tip .tip-stock{font-size:11px;color:#b8becf;margin-top:6px;border-top:1px solid #222738;padding-top:5px;line-height:1.4}
#d2tip .tip-advice{font-size:11.5px;margin-top:6px;padding:5px 7px;border-radius:4px;text-align:left;line-height:1.35}

.qt-unique{background:linear-gradient(155deg,#2d2415,#18130b);border:1px solid #8c6e3b;color:var(--q-unique)}
.qt-set{background:linear-gradient(155deg,#122917,#0a170d);border:1px solid #2b8a36;color:var(--q-set)}
.qt-rare{background:linear-gradient(155deg,#2b2812,#17150a);border:1px solid #96892d;color:var(--q-rare)}
.qt-magic{background:linear-gradient(155deg,#141d35,#0b101e);border:1px solid #3c58a8;color:var(--q-magic)}
.qt-crafted{background:linear-gradient(155deg,#311e10,#1a1008);border:1px solid #a85e24;color:var(--q-crafted)}
.qt-runeword{background:linear-gradient(155deg,#342814,#1a140a);border:1.5px solid #d4aa55;color:var(--q-runeword);box-shadow:inset 0 0 10px rgba(236,198,118,.18)}
.qt-normal,.qt-superior,.qt-low{background:linear-gradient(155deg,#212633,#13161f);border:1px solid #485269;color:var(--q-normal)}
.qt-eth{box-shadow:inset 0 0 12px rgba(143,208,255,.26)}

.q-unique{color:var(--q-unique);font-weight:650}.q-set{color:var(--q-set);font-weight:650}.q-rare{color:var(--q-rare);font-weight:650}
.q-magic{color:var(--q-magic)}.q-crafted{color:var(--q-crafted);font-weight:650}.q-runeword{color:var(--q-runeword);font-weight:700}
.q-normal,.q-superior,.q-low{color:var(--q-normal)}

table{width:100%;border-collapse:collapse;font-size:12.5px}
th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #22293a;vertical-align:top}
th{color:var(--muted);font-size:11px;text-transform:uppercase;letter-spacing:.04em}
tr.hoverable:hover{background:#1c2232}
tr.done{opacity:.36;text-decoration:line-through}
.tag{display:inline-block;font-size:10px;padding:1px 5px;border-radius:4px;margin-left:3px;background:#22283a;color:var(--muted)}
.tag.eth{color:var(--eth)}.tag.sock{color:var(--gold)}

.qmatrix td,.qmatrix th{text-align:center;padding:5px 6px;font-size:11.5px}
.qmatrix td:first-child,.qmatrix th:first-child{text-align:left;font-weight:650}
.q-ok{color:var(--good)}.q-open{color:var(--gold);font-weight:700}.q-miss{color:#5e677d}

.rune-ladder{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:7px}
.rune-tile{background:#0f131c;border:1px solid #22283a;border-radius:7px;padding:7px 8px;display:flex;flex-direction:column;gap:2px;position:relative}
.rune-tile.owned{background:linear-gradient(160deg,#292112,#14110b);border-color:var(--gold-dim)}
.rune-tile.empty{opacity:.38}
.rune-num{font-size:9.5px;color:var(--muted)}
.rune-name{font-size:13px;font-weight:700;color:var(--gold)}
.rune-tile.empty .rune-name{color:var(--muted)}
.rune-qty{position:absolute;top:6px;right:7px;font-size:12px;font-weight:700;color:#fff;background:#3a2d15;border:1px solid var(--gold-dim);border-radius:5px;padding:0 5px}
.rune-cube{font-size:9.5px;color:var(--good)}
.gem-matrix td,.gem-matrix th{text-align:center}
.gem-matrix td:first-child{text-align:left;font-weight:650}
.gem-n{font-weight:700;color:var(--text)}.gem-z{color:#3c4357}

#d2tip{
  position:fixed;z-index:999;pointer-events:none;display:none;
  min-width:230px;max-width:340px;
  background:rgba(7,8,12,.96);
  border:1.5px solid var(--gold-dim);
  border-radius:6px;
  padding:10px 13px;
  text-align:center;
  box-shadow:0 14px 40px rgba(0,0,0,.9),0 0 0 1px rgba(0,0,0,.8);
}
#d2tip .tip-title{font-size:14.5px;font-weight:700;line-height:1.25}
#d2tip .tip-base{font-size:12.5px;color:#b8becf;margin-bottom:4px}
#d2tip .tip-meta{font-size:11.5px;color:#d6dae4;line-height:1.35}
#d2tip .tip-mod{font-size:12px;color:#7a9cff;line-height:1.38}
#d2tip .tip-set{font-size:12px;color:#3ee049;line-height:1.38}
#d2tip .tip-eth{font-size:11.5px;color:var(--eth);margin-top:3px}
#d2tip .tip-sock{font-size:11.5px;color:var(--gold);margin-top:4px;border-top:1px solid #222738;padding-top:4px}
#d2tip .tip-loc{font-size:10.5px;color:var(--muted);margin-top:6px;border-top:1px solid #222738;padding-top:4px}
code{background:#0e121a;border:1px solid #232a3d;padding:1px 5px;border-radius:4px;font-size:11.5px;color:var(--gold)}
</style>
</head>
<body>
<header class="topbar">
  <div class="topbar-in">
    <div class="brand">
      <div class="crest">D2R</div>
      <div>
        <h1>Sanctuary Account Dashboard</h1>
        <div class="sub" id="hdr-sub"></div>
      </div>
    </div>
    <div class="gsearch-wrap">
      <input type="search" id="gsearch" class="gsearch" placeholder="Search entire account (items, mods, sockets, runes)..." autocomplete="off">
      <span class="kbd">/</span>
      <div id="gresults" class="gresults"></div>
    </div>
  </div>
</header>

<div class="wrap">
  <nav class="nav" id="main-nav"></nav>
  <main id="main-panels"></main>
</div>

<div id="d2tip"></div>

<script>
window.__D2R_DATA__ = ${safeJson(payload)};

const { account, runewords, diff, advice, stashOrg, crafting } = window.__D2R_DATA__;
const LS_KEY = 'd2r_mcp_checked_v2';
const checkedSet = new Set(JSON.parse(localStorage.getItem(LS_KEY) || '[]'));
const ITEM_BY_UID = new Map();
const UID_BY_ITEM_OBJ = new WeakMap();
const UID_BY_ITEM_ID = new Map();
const RW_BY_UID = new Map();
const UID_BY_RW_OBJ = new WeakMap();
const CLEANUP_BY_LOC = new Map();
for (const c of (advice.cleanup || [])) {
  if (c.owner && c.x !== undefined && c.y !== undefined) {
    CLEANUP_BY_LOC.set('personal:' + c.owner + ':' + c.x + ':' + c.y, c);
  } else if (c.tab !== undefined && c.x !== undefined && c.y !== undefined) {
    CLEANUP_BY_LOC.set('shared:' + c.tab + ':' + c.x + ':' + c.y, c);
  }
}
const ALL_RUNES = [
  'El','Eld','Tir','Nef','Eth','Ith','Tal','Ral','Ort','Thul','Amn','Sol','Shael','Dol','Hel','Io',
  'Lum','Ko','Fal','Lem','Pul','Um','Mal','Ist','Gul','Vex','Ohm','Lo','Sur','Ber','Jah','Cham','Zod'
];

function esc(s) {
  return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
function reEsc(s) {
  return s.replace(/[.*+?^\\x24{}()|[\\]\\\\]/g, '\\\\$&');
}
function registerItem(it) {
  if (UID_BY_ITEM_OBJ.has(it)) return UID_BY_ITEM_OBJ.get(it);
  const uid = 'i_' + ITEM_BY_UID.size;
  ITEM_BY_UID.set(uid, it);
  UID_BY_ITEM_OBJ.set(it, uid);
  if (it.id && !UID_BY_ITEM_ID.has(it.id)) UID_BY_ITEM_ID.set(it.id, uid);
  return uid;
}
function registerRw(rw) {
  if (UID_BY_RW_OBJ.has(rw)) return UID_BY_RW_OBJ.get(rw);
  const uid = 'rw_' + RW_BY_UID.size;
  RW_BY_UID.set(uid, rw);
  UID_BY_RW_OBJ.set(rw, uid);
  return uid;
}

// Pre-register all owned items & runewords so item references in text get live D2 tooltips
const TEXT_REF_MAP = new Map();
const COMMON_UNOWNED_RW_SKIP = new Set([
  'Edge','Peace','Wealth','Memory','Pride','Faith','Brand','Dream','Wind','Rain','Mist','Myth',
  'Strength','Silence','Wisdom','Pattern','Steel','Honor','Passion','Fury','Law','Voice','Death',
  'Leaf','Malice','Nadir','Radiance','Venom','Sanctuary','Bramble','Chaos','Doom','Eternity',
  'Exile','Famine','Gloom','Kingslayer','Stone','Harmony','Obedience','Principle','Prudence',
  'Rift','Splendor','Wrath','Bone','Enlightenment','Obsession','Temper','Ground','Hearth','Mania'
]);
(function buildTextRefIndex() {
  const allOwned = [];
  for (const ch of (account.characters || [])) {
    for (const it of [...ch.equipped, ...ch.swap, ...(ch.merc?.items || []), ...ch.inventory, ...ch.cube, ...ch.personalStash]) {
      registerItem(it);
      allOwned.push(it);
    }
  }
  for (const t of (account.sharedStash?.tabs || [])) {
    for (const it of t.items) {
      registerItem(it);
      allOwned.push(it);
    }
  }
  const rwByName = new Map();
  for (const list of [runewords.readyNow || [], runewords.needBase || [], runewords.oneRuneAway || []]) {
    for (const rw of list) {
      const uid = registerRw(rw);
      if (!rwByName.has(rw.name)) rwByName.set(rw.name, uid);
    }
  }

  const ownedShortRw = new Map();
  for (const it of allOwned) {
    const uid = registerItem(it);
    const isDistinctiveMagic = it.quality === 'magic' && it.name !== it.baseName && it.name.length >= 12 && !/^Jewel of /i.test(it.name);
    const isNamed = ['unique','set','runeword','crafted','rare'].includes(it.quality) || isDistinctiveMagic;
    if (isNamed && it.name.length >= 4) {
      const key = esc(it.name);
      if (!TEXT_REF_MAP.has(key)) TEXT_REF_MAP.set(key, { kind: 'item', uid, quality: it.quality });
      if (it.runeword) {
        const shortName = it.name.replace(/\\s*\\[[^\\]]+\\]$/, '').trim();
        if (shortName.length >= 4) {
          const list = ownedShortRw.get(shortName) || [];
          list.push({ uid, quality: it.quality });
          ownedShortRw.set(shortName, list);
        }
      }
    }
  }
  for (const [shortName, copies] of ownedShortRw.entries()) {
    const key = esc(shortName);
    if (TEXT_REF_MAP.has(key)) continue;
    if (copies.length === 1) {
      TEXT_REF_MAP.set(key, { kind: 'item', uid: copies[0].uid, quality: 'runeword' });
    } else if (rwByName.has(shortName)) {
      TEXT_REF_MAP.set(key, { kind: 'rw', uid: rwByName.get(shortName), quality: 'runeword' });
    } else {
      TEXT_REF_MAP.set(key, { kind: 'item', uid: copies[0].uid, quality: 'runeword' });
    }
  }
  for (const [rwName, uid] of rwByName.entries()) {
    if (rwName.length < 4 || COMMON_UNOWNED_RW_SKIP.has(rwName)) continue;
    const key = esc(rwName);
    if (!TEXT_REF_MAP.has(key)) TEXT_REF_MAP.set(key, { kind: 'rw', uid, quality: 'runeword' });
  }
})();

const TEXT_REF_KEYS = [...TEXT_REF_MAP.keys()].sort((a, b) => b.length - a.length);
const TEXT_REF_RE = TEXT_REF_KEYS.length
  ? new RegExp('(?<![A-Za-z0-9\\x27])(' + TEXT_REF_KEYS.map(reEsc).join('|') + ')(?![A-Za-z0-9\\x27])', 'g')
  : null;

function linkItemRefs(html) {
  if (!TEXT_REF_RE) return html;
  const parts = html.split(/(<[^>]+>)/g);
  let skipDepth = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (!p) continue;
    if (p[0] === '<') {
      if (/^<(code|a)\\b/i.test(p) || /data-(?:tip|rw)-uid=/.test(p)) skipDepth++;
      else if (/^<\\/(code|a|span)>/i.test(p) && skipDepth > 0) skipDepth--;
      continue;
    }
    if (skipDepth > 0) continue;
    parts[i] = p.replace(TEXT_REF_RE, m => {
      const ref = TEXT_REF_MAP.get(m);
      if (!ref) return m;
      const attr = ref.kind === 'rw' ? 'data-rw-uid="' + ref.uid + '"' : 'data-tip-uid="' + ref.uid + '"';
      return '<span class="item-ref q-' + ref.quality + '" ' + attr + '>' + m + '</span>';
    });
  }
  return parts.join('');
}

function fmtRich(s, boldLead = false) {
  let out = esc(s);
  if (boldLead) {
    out = out.replace(/^([^:]{2,48}:)(\\s+)/, '<span class="lead">$1</span>$2');
  }
  out = out
    .replace(/\\*\\*([^*]+)\\*\\*/g, '<strong class="lead">$1</strong>')
    .replace(/\`([^\`]+)\`/g, '<code>$1</code>')
    .replace(/\\b((?:Shared\\s+)?(?:Tab\\s+\\d+|T\\d+)\\s*(?:\\(\\d+,\\d+(?:\\s*\\/\\s*\\d+,\\d+)*\\)|\\d+,\\d+))\\b/g, '<span class="loc-chip">$1</span>')
    .replace(/\\b(L\\d+(?:[–-]L?\\d+|\\+)?)\\b/g, '<span class="lvl-chip">$1</span>')
    .replace(/(\\/(?:players\\s*\\d|p\\d(?:[–-]\\d)?))/gi, '<code>$1</code>')
    .replace(/→/g, '<span class="arr">→</span>');
  return linkItemRefs(out);
}
function fmtGold(n) { return Number(n || 0).toLocaleString('en-US'); }
function resColor(v, cap) { return v >= cap ? 'var(--good)' : v >= 45 ? 'var(--gold)' : v >= 0 ? 'var(--warn)' : 'var(--bad)'; }
function itemAdvice(it) {
  if (it.container === 'shared_stash') {
    return CLEANUP_BY_LOC.get('shared:' + (it.tab || 0) + ':' + (it.x ?? 0) + ':' + (it.y ?? 0)) || null;
  }
  if (it.container === 'personal_stash') {
    return CLEANUP_BY_LOC.get('personal:' + it.owner + ':' + (it.x ?? 0) + ':' + (it.y ?? 0)) || null;
  }
  return null;
}
function itemStashTabKey(it) {
  if (it.container === 'shared_stash') return 'shared:' + (it.tab || 0);
  if (it.container === 'personal_stash') return 'char:' + it.owner;
  return '';
}
function matchesStashTab(itemTabKey, activeKey) {
  if (activeKey === 'all') return true;
  if (activeKey === 'all-shared') return itemTabKey.startsWith('shared:');
  if (activeKey === 'all-personal') return itemTabKey.startsWith('char:');
  return itemTabKey === activeKey;
}
function itemLoc(it) {
  if (it.container === 'shared_stash') return 'Shared T' + (it.tab || '?') + ' (' + (it.x ?? 0) + ',' + (it.y ?? 0) + ')';
  if (it.container === 'equipped' || it.container === 'swap' || it.container === 'merc') return it.owner + ' [' + it.container + ': ' + (it.slot || '') + ']';
  return it.owner + ' ' + it.container.replace('_',' ') + ' (' + (it.x ?? 0) + ',' + (it.y ?? 0) + ')';
}
function itemKey(it) { return it.owner + ':' + it.container + ':' + (it.tab || 0) + ':' + it.id + ':' + (it.x ?? '') + ':' + (it.y ?? ''); }
function saveChecked() { localStorage.setItem(LS_KEY, JSON.stringify([...checkedSet])); }
function toggleCheck(key) {
  if (checkedSet.has(key)) checkedSet.delete(key); else checkedSet.add(key);
  saveChecked();
  document.querySelectorAll('[data-chk-key]').forEach(el => {
    if (el.dataset.chkKey !== key) return;
    const isDone = checkedSet.has(key);
    el.classList.toggle('done', isDone);
    const cb = el.querySelector('input[type=checkbox]');
    if (cb) cb.checked = isDone;
  });
  applyStashFilter();
  applyStepsFilter();
  applyOrgFilter();
}

// ---------- Floating Diablo II Tooltip (Items + Runewords) ----------
const tipEl = document.getElementById('d2tip');
function showTip(uid, ev) {
  const it = ITEM_BY_UID.get(uid);
  if (!it) return;
  const meta = [];
  if (it.defense) meta.push('Defense: ' + it.defense);
  if (it.reqLevel) meta.push('Required Level: ' + it.reqLevel);
  if (it.reqStr) meta.push('Required Strength: ' + it.reqStr);
  if (it.reqDex) meta.push('Required Dexterity: ' + it.reqDex);
  if (it.itemLevel) meta.push('Item Level: ' + it.itemLevel);

  const modLines = (it.mods || []).map(m => '<div class="tip-mod">' + esc(m) + '</div>').join('');
  const setBonusHtml = (it.setBonusMods && it.setBonusMods.length)
    ? '<div style="margin-top:6px;padding-top:5px;border-top:1px dashed #2a3a2d">' +
      '<div class="muted" style="font-size:10px;text-transform:uppercase;letter-spacing:.05em;margin-bottom:2px">Set Bonuses (inactive standalone)</div>' +
      it.setBonusMods.map(m => '<div class="tip-set" style="opacity:.82">' + esc(m) + '</div>').join('') +
      '</div>'
    : '';

  const sockHtml = it.totalSockets > 0
    ? '<div class="tip-sock">Socketed (' + it.filledSockets + '/' + it.totalSockets + ')' +
      (it.socketedItems && it.socketedItems.length ? ': ' + esc(it.socketedItems.join(', ')) : ' — Open') + '</div>'
    : '';

  const adv = itemAdvice(it);
  const advHtml = adv
    ? '<div class="tip-advice v-' + esc(adv.verdict) + '"><b>' + esc(adv.verdict) + (adv.target ? ' → ' + esc(adv.target) : '') + ':</b> ' + fmtRich(adv.reason) + '</div>'
    : '';

  tipEl.style.borderColor = 'var(--q-' + it.quality + ', var(--gold-dim))';
  tipEl.innerHTML =
    '<div class="tip-title q-' + esc(it.quality) + '">' + esc(it.name) + '</div>' +
    (it.name !== it.baseName ? '<div class="tip-base">' + esc(it.baseName) + '</div>' : '') +
    (meta.length ? '<div class="tip-meta">' + esc(meta.join(' · ')) + '</div>' : '') +
    modLines +
    (it.ethereal ? '<div class="tip-eth">Ethereal (Cannot be Repaired)</div>' : '') +
    sockHtml +
    setBonusHtml +
    advHtml +
    '<div class="tip-loc">' + esc(itemLoc(it)) + '</div>';
  tipEl.style.display = 'block';
  moveTip(ev);
}

function showRwTip(uid, ev) {
  const rw = RW_BY_UID.get(uid);
  if (!rw) return;
  const rc = runewords.runeCounts || {};
  const needCounts = {};
  for (const r of rw.runes) needCounts[r] = (needCounts[r] || 0) + 1;
  const stockHtml = Object.entries(needCounts).map(([r, need]) => {
    const have = rc[r] || 0;
    const ok = have >= need;
    return '<span style="color:' + (ok ? 'var(--good)' : 'var(--bad)') + '">' + (ok ? '✓' : '✗') + ' ' + esc(r) + ' (' + have + '/' + need + ')</span>';
  }).join(' · ');
  const modLines = (rw.mods || []).map(m => '<div class="tip-mod">' + esc(m) + '</div>').join('');
  const cubeHtml = rw.cubeNotes && rw.cubeNotes.length
    ? '<div class="tip-eth" style="color:var(--good)">' + esc(rw.cubeNotes.join(' · ')) + '</div>'
    : '';

  tipEl.style.borderColor = 'var(--q-runeword)';
  tipEl.innerHTML =
    '<div class="tip-title q-runeword">' + esc(rw.name) + '</div>' +
    '<div class="tip-rw-runes">\\'' + esc(rw.runes.join('')) + '\\'</div>' +
    '<div class="tip-meta">' + rw.runeCount + ' Sockets · ' + esc(rw.itemTypes.join(', ')) + (rw.reqLevel ? ' · Req Lvl ' + rw.reqLevel : '') + '</div>' +
    (modLines || '<div class="tip-meta muted">Runeword stats unavailable</div>') +
    cubeHtml +
    '<div class="tip-stock">' + stockHtml + '</div>';
  tipEl.style.display = 'block';
  moveTip(ev);
}

function moveTip(ev) {
  if (tipEl.style.display !== 'block') return;
  const pad = 16;
  const r = tipEl.getBoundingClientRect();
  let x = ev.clientX + pad;
  let y = ev.clientY + pad;
  if (x + r.width > window.innerWidth - 8) x = Math.max(8, ev.clientX - r.width - pad);
  if (y + r.height > window.innerHeight - 8) y = Math.max(8, window.innerHeight - r.height - 8);
  tipEl.style.left = x + 'px';
  tipEl.style.top = y + 'px';
}
function hideTip() { tipEl.style.display = 'none'; }

document.addEventListener('mouseover', ev => {
  const itemEl = ev.target.closest('[data-tip-uid]');
  if (itemEl) { showTip(itemEl.dataset.tipUid, ev); return; }
  const rwEl = ev.target.closest('[data-rw-uid]');
  if (rwEl) { showRwTip(rwEl.dataset.rwUid, ev); return; }
});
document.addEventListener('mousemove', moveTip);
document.addEventListener('mouseout', ev => {
  if (ev.target.closest('[data-tip-uid],[data-rw-uid]')) hideTip();
});

// ---------- Visual 10x10 / 10x4 Grid Renderer ----------
function renderVisualGrid(items, rows = 10, gridId = '') {
  const cellPx = 54, gap = 2, pad = 4;
  let cells = '';
  for (let i = 0; i < 10 * rows; i++) cells += '<div class="d2-cell"></div>';

  const tiles = items.map(it => {
    const uid = registerItem(it);
    const key = itemKey(it);
    const w = Math.max(1, Math.min(10, it.w || 1));
    const h = Math.max(1, Math.min(rows, it.h || 1));
    const x = Math.max(0, Math.min(10 - w, it.x ?? 0));
    const y = Math.max(0, Math.min(rows - h, it.y ?? 0));
    const left = pad + x * (cellPx + gap);
    const top = pad + y * (cellPx + gap);
    const width = w * cellPx + (w - 1) * gap;
    const height = h * cellPx + (h - 1) * gap;
    const pips = it.totalSockets > 0
      ? '<span class="t-pips">' + '●'.repeat(it.filledSockets) + '○'.repeat(it.openSockets) + '</span>'
      : '';
    const eth = it.ethereal ? '<span class="t-eth">ETH</span>' : '';
    const adv = itemAdvice(it);
    const verd = adv ? '<span class="t-verd v-' + esc(adv.verdict) + '" title="' + esc(adv.verdict + ': ' + adv.reason) + '">' + esc(adv.verdict[0]) + '</span>' : '';
    const doneCls = checkedSet.has(key) ? ' done' : '';
    const szCls = (w === 1 && h === 1) ? ' sz-1x1' : '';
    const searchBlob = esc((it.name + ' ' + it.baseName + ' ' + (it.mods || []).join(' ') + ' ' + (it.socketedItems || []).join(' ') + ' ' + (adv ? adv.verdict + ' ' + adv.reason + ' ' + (adv.target || '') : '')).toLowerCase());
    return '<div class="d2-tile qt-' + esc(it.quality) + (it.ethereal ? ' qt-eth' : '') + doneCls + szCls + '"' +
      ' data-tip-uid="' + uid + '" data-chk-key="' + esc(key) + '" data-q="' + esc(it.quality) + '"' +
      ' data-verdict="' + esc(adv ? adv.verdict : '') + '"' +
      ' data-eth="' + (it.ethereal ? '1' : '0') + '" data-sock="' + it.totalSockets + '" data-search="' + searchBlob + '"' +
      ' style="left:' + left + 'px;top:' + top + 'px;width:' + width + 'px;height:' + height + 'px"' +
      ' onclick="toggleCheck(this.dataset.chkKey)">' +
      eth + verd + '<span class="t-name">' + esc(it.name) + '</span>' + pips + '</div>';
  }).join('');

  return '<div class="grid-scroll"><div class="d2-grid' + (rows === 4 ? ' inv-grid' : '') + '"' +
    (gridId ? ' id="' + gridId + '"' : '') + '>' + cells + tiles + '</div></div>';
}

function renderItemTable(items, showLoc = true, tableId = '') {
  const rows = items.map(it => {
    const uid = registerItem(it);
    const key = itemKey(it);
    const done = checkedSet.has(key);
    const adv = itemAdvice(it);
    const tags = [];
    if (it.ethereal) tags.push('<span class="tag eth">ETH</span>');
    if (it.totalSockets > 0) tags.push('<span class="tag sock">' + it.filledSockets + '/' + it.totalSockets + 'os</span>');
    if (it.defense) tags.push('<span class="tag">' + it.defense + ' def</span>');
    if (it.reqLevel) tags.push('<span class="tag">L' + it.reqLevel + '</span>');
    if (it.reqStr) tags.push('<span class="tag">' + it.reqStr + ' Str</span>');
    const searchBlob = esc((it.name + ' ' + it.baseName + ' ' + (it.mods || []).join(' ') + ' ' + (adv ? adv.verdict + ' ' + adv.reason + ' ' + (adv.target || '') : '')).toLowerCase());
    const verdCell = adv
      ? '<span class="vbadge v-' + esc(adv.verdict) + '">' + esc(adv.verdict) + (adv.target ? ' → ' + esc(adv.target) : '') + '</span>'
      : '<span class="muted">—</span>';
    const noteText = adv ? adv.reason : (it.mods || []).slice(0, 4).join(' · ');
    return '<tr class="hoverable' + (done ? ' done' : '') + '" data-tip-uid="' + uid + '" data-chk-key="' + esc(key) + '"' +
      ' data-q="' + esc(it.quality) + '" data-verdict="' + esc(adv ? adv.verdict : '') + '" data-tab="' + (it.tab || 0) + '" data-stab="' + esc(itemStashTabKey(it)) + '" data-eth="' + (it.ethereal ? '1' : '0') + '"' +
      ' data-sock="' + it.totalSockets + '" data-search="' + searchBlob + '">' +
      '<td style="width:26px"><input type="checkbox"' + (done ? ' checked' : '') + ' data-row-chk="1"></td>' +
      '<td>' + verdCell + '</td>' +
      '<td><span class="q-' + esc(it.quality) + '">' + esc(it.name) + '</span>' + tags.join('') + '</td>' +
      '<td class="muted small" style="white-space:nowrap">' + esc(showLoc ? itemLoc(it) : (it.slot || '')) + '</td>' +
      '<td class="small" style="color:#c2c9d8;line-height:1.5">' + (adv ? fmtRich(noteText) : esc(noteText)) + '</td></tr>';
  }).join('');
  return '<table' + (tableId ? ' id="' + tableId + '"' : '') + '><thead><tr><th></th><th>Verdict</th><th>Item</th><th>' + (showLoc ? 'Location' : 'Slot') + '</th><th>Advisor Note / Key Mods</th></tr></thead><tbody>' +
    (rows || '<tr><td colspan="5" class="muted">None</td></tr>') + '</tbody></table>';
}

document.addEventListener('change', ev => {
  if (ev.target && ev.target.dataset && ev.target.dataset.rowChk) {
    const tr = ev.target.closest('tr');
    if (tr) toggleCheck(tr.dataset.chkKey);
  }
});

// ---------- Paperdoll Renderer ----------
function renderSlot(slotClass, label, it) {
  if (!it) return '<div class="pd-slot ' + slotClass + '"><span class="sl-lbl">' + esc(label) + '</span><span class="muted small">—</span></div>';
  const uid = registerItem(it);
  const pips = it.totalSockets > 0 ? '<span style="position:absolute;bottom:2px;right:4px;font-size:8.5px">' + '●'.repeat(it.filledSockets) + '○'.repeat(it.openSockets) + '</span>' : '';
  return '<div class="pd-slot filled ' + slotClass + ' qt-' + esc(it.quality) + (it.ethereal ? ' qt-eth' : '') + '" data-tip-uid="' + uid + '">' +
    '<span class="sl-lbl">' + esc(label) + '</span><span class="sl-name">' + esc(it.name) + '</span>' + pips + '</div>';
}

function buildPaperdollHtml(ch, swapped) {
  const bySlot = new Map(ch.equipped.map(i => [i.slot, i]));
  const swBySlot = new Map(ch.swap.map(i => [i.slot, i]));
  const weap = swapped ? swBySlot.get('Swap Weapon') : bySlot.get('Weapon');
  const off = swapped ? swBySlot.get('Swap Offhand') : bySlot.get('Shield/Offhand');
  return renderSlot('pd-helm', 'Helm', bySlot.get('Helm')) +
    renderSlot('pd-amu', 'Amulet', bySlot.get('Amulet')) +
    renderSlot('pd-weap', swapped ? 'Swap I' : 'Weapon', weap) +
    renderSlot('pd-armor', 'Armor', bySlot.get('Armor')) +
    renderSlot('pd-shield', swapped ? 'Swap II' : 'Offhand', off) +
    renderSlot('pd-gloves', 'Gloves', bySlot.get('Gloves')) +
    renderSlot('pd-ringl', 'Ring L', bySlot.get('Ring (L)')) +
    renderSlot('pd-belt', 'Belt', bySlot.get('Belt')) +
    renderSlot('pd-ringr', 'Ring R', bySlot.get('Ring (R)')) +
    renderSlot('pd-boots', 'Boots', bySlot.get('Boots')) +
    '<button class="pd-swap-btn' + (swapped ? ' swapped' : '') + '" data-swap-char="' + esc(ch.name) + '" title="Toggle Weapon Swap (I ↔ II)">' +
      '<span>⇄</span><span style="font-size:9px">' + (swapped ? 'SWAP II' : 'MAIN I') + '</span></button>';
}

const swapState = {};
document.addEventListener('click', ev => {
  const btn = ev.target.closest('[data-swap-char]');
  if (btn) {
    const name = btn.dataset.swapChar;
    swapState[name] = !swapState[name];
    const ch = account.characters.find(c => c.name === name);
    const el = document.getElementById('pd-' + name);
    if (ch && el) el.innerHTML = buildPaperdollHtml(ch, Boolean(swapState[name]));
  }
});

// ---------- Character Panel ----------
function renderCharacterPanel(ch) {
  const h = ch.resists.hell;
  const resItems = [
    ['Fire', h.fire, h.caps.fire],
    ['Cold', h.cold, h.caps.cold],
    ['Light', h.lightning, h.caps.lightning],
    ['Poison', h.poison, h.caps.poison],
  ].map(([lbl, val, cap]) => {
    const pct = Math.max(0, Math.min(100, ((val + 100) / (cap + 100)) * 100));
    const col = resColor(val, cap);
    return '<div class="res-cell"><div class="res-top"><span>' + lbl + '</span><span style="color:' + col + '">' + val + '% / ' + cap + '</span></div>' +
      '<div class="bar-bg"><div class="bar-fill" style="width:' + pct + '%;background:' + col + '"></div></div></div>';
  }).join('');

  const bps = (ch.breakpoints || []).filter(b => b.stat === 'fcr' || b.stat === 'fhr').slice(0, 4).map(b => {
    const lbl = b.variant ? b.stat.toUpperCase() + ' (' + b.variant + ')' : b.stat.toUpperCase();
    const pct = b.nextBp ? Math.min(100, Math.round((b.value / b.nextBp) * 100)) : 100;
    const sub = b.nextBp !== undefined ? 'Next ' + b.nextBp + '% (+' + b.needForNext + ')' : 'MAX BP';
    return '<div class="bp-box"><div class="bp-head"><b>' + esc(lbl) + ': ' + b.value + '% (' + b.frames + 'f)</b><span class="muted small">' + esc(sub) + '</span></div>' +
      '<div class="bar-bg"><div class="bar-fill" style="width:' + pct + '%;background:var(--gold)"></div></div></div>';
  }).join('');

  const qRows = ch.quests.map(q => {
    const chk = v => v ? '<span class="q-ok">✓</span>' : '<span class="q-miss">·</span>';
    const larz = q.larzukUsed ? '<span class="q-ok">Used</span>' : q.larzukAvailable ? '<span class="q-open">READY</span>' : '<span class="q-miss">Shenk</span>';
    const resp = q.akaraRespecUsed ? '<span class="q-ok">Used</span>' : q.akaraRespecAvailable ? '<span class="q-open">OPEN</span>' : '<span class="q-miss">·</span>';
    return '<tr><td>' + q.difficulty + '</td><td>' + chk(q.denOfEvil) + '</td><td>' + chk(q.radament) + '</td><td>' + chk(q.goldenBird) +
      '</td><td>' + chk(q.lamEsen) + '</td><td>' + chk(q.izual) + '</td><td>' + larz + '</td><td>' + chk(q.anyaScroll) + '</td><td>' + chk(q.ancients) + '</td><td>' + chk(q.baal) + '</td><td>' + resp + '</td></tr>';
  }).join('');

  const mercHtml = ch.merc ? (() => {
    const mMap = new Map(ch.merc.items.map(i => [i.slot, i]));
    return '<div class="card"><h3>Mercenary — ' + esc(ch.merc.name) + ' <span class="muted small">' + esc(ch.merc.description) + '</span></h3>' +
      '<div class="merc-doll">' +
        renderSlot('', 'Helm', mMap.get('Helm')) +
        renderSlot('', 'Weapon', mMap.get('Weapon')) +
        renderSlot('', 'Armor', mMap.get('Armor')) +
      '</div></div>';
  })() : '';

  const skillsHtml = ch.skills.length
    ? '<div class="card"><h3>Allocated Skills</h3><div class="pills">' +
      ch.skills.slice(0, 12).map(s => '<span class="pill">' + esc(s.name) + ' <b>' + s.points + '</b></span>').join('') + '</div></div>'
    : '';

  const cAdv = advice.characterAdvice?.[ch.name];
  const advCardHtml = cAdv ? '<div class="card char-advice"><h3>Advisor Assessment <span class="muted small">' + esc(cAdv.headline) + '</span></h3>' +
    '<p>' + fmtRich(cAdv.narrative) + '</p>' +
    (cAdv.nextSteps && cAdv.nextSteps.length ? '<div class="small" style="color:var(--gold);font-weight:700;margin-top:8px">Next Steps</div><ul>' +
      cAdv.nextSteps.map((s, idx) => {
        const skey = 'cstep:' + ch.name + ':' + idx;
        const done = checkedSet.has(skey);
        return '<li style="list-style:none;margin-left:-14px" class="' + (done ? 'done' : '') + '" data-chk-key="' + esc(skey) + '">' +
          '<label style="cursor:pointer;display:flex;gap:8px;align-items:flex-start"><input type="checkbox"' + (done ? ' checked' : '') + ' onchange="toggleCheck(\\'' + esc(skey) + '\\')" style="margin-top:3px"><span>' + fmtRich(s, true) + '</span></label></li>';
      }).join('') + '</ul>' : '') +
    (cAdv.upgrades && cAdv.upgrades.length ? '<div class="small" style="color:var(--good);font-weight:700;margin-top:12px">Target Upgrades</div><ul>' +
      cAdv.upgrades.map(u => '<li>' + fmtRich(u, true) + '</li>').join('') + '</ul>' : '') +
  '</div>' : '';

  const swapBannerHtml = ch.swapSummary && ch.swapSummary.likelyOnMfSwap
    ? '<div class="pills" style="margin-top:8px"><span class="pill warn"><b>MF Swap Active:</b> Logged out on ' + ch.totalStats.magicFind + '% MF swap — swap weapons for ' +
      esc(ch.swapSummary.items.join(' + ')) + ' (' + ch.swapSummary.fcr + '% FCR · Hell Res ' +
      ch.swapSummary.hellResists.fire + '/' + ch.swapSummary.hellResists.cold + '/' + ch.swapSummary.hellResists.lightning + '/' + ch.swapSummary.hellResists.poison + ')</span></div>'
    : '';

  return '<section class="panel" id="panel-char-' + esc(ch.name) + '">' +
    '<div class="char-layout">' +
      '<div>' +
        '<div class="card"><h3>' + esc(ch.name) + ' — L' + ch.level + ' ' + esc(ch.className) + ' <span class="muted small">Hover slots</span></h3>' +
          '<div class="paperdoll" id="pd-' + esc(ch.name) + '">' + buildPaperdollHtml(ch, false) + '</div>' +
        '</div>' +
        mercHtml +
      '</div>' +
      '<div>' +
        advCardHtml +
        '<div class="card"><h3>Stats, Hell Resists &amp; Breakpoints <span class="muted small">Synced ' + esc(ch.mtimeIso.replace('T',' ').slice(0,16)) + ' UTC</span></h3>' +
          '<div class="pills">' +
            '<span class="pill"><b>Base:</b> ' + ch.baseStats.strength + ' Str · ' + ch.baseStats.dexterity + ' Dex · ' + ch.baseStats.vitality + ' Vit · ' + ch.baseStats.energy + ' Ene</span>' +
            '<span class="pill"><b>Life/Mana:</b> ' + ch.totalStats.life + ' / ' + ch.totalStats.mana + '</span>' +
            '<span class="pill"><b>MF:</b> ' + ch.totalStats.magicFind + '%' + (ch.totalStats.swapMagicFind !== ch.totalStats.magicFind ? ' (swap ' + ch.totalStats.swapMagicFind + '%)' : '') + '</span>' +
            '<span class="pill"><b>IAS:</b> ' + ch.totalStats.ias + '%</span>' +
            '<span class="pill"><b>CB/DS:</b> ' + ch.totalStats.crushingBlow + '% / ' + ch.totalStats.deadlyStrike + '%</span>' +
            '<span class="pill"><b>Gold:</b> ' + fmtGold(ch.gold.inventory + ch.gold.stash) + '</span>' +
          '</div>' +
          swapBannerHtml +
          '<div class="res-grid">' + resItems + '</div>' +
          '<div class="bp-grid">' + bps + '</div>' +
        '</div>' +
        skillsHtml +
        '<div class="card"><h3>Quest &amp; Reward Matrix</h3>' +
          '<table class="qmatrix"><thead><tr><th>Diff</th><th>Den</th><th>Rad</th><th>Bird</th><th>Lam +5</th><th>Izual</th><th>Larzuk</th><th>Anya</th><th>Anc</th><th>Baal</th><th>Respec</th></tr></thead><tbody>' + qRows + '</tbody></table>' +
        '</div>' +
      '</div>' +
    '</div>' +
    (ch.inventory.length ? '<div class="card"><h3>Inventory &amp; Charms (' + ch.inventory.length + ')</h3>' + renderVisualGrid(ch.inventory, 4) + '</div>' : '') +
    (ch.personalStash.length ? '<div class="card"><h3>Personal Stash (' + ch.personalStash.length + ')</h3>' + renderVisualGrid(ch.personalStash, 10) + '</div>' : '') +
  '</section>';
}

// ---------- Shared & Personal Stash Cleanup Panel (Visual 10x10 Grid + Cleanup Table) ----------
let activeStashTab = 'shared:1';
let stashMode = 'grid';
let activeVerdict = '';

function renderStashPanel() {
  const tabs = account.sharedStash?.tabs || [];
  const allShared = tabs.flatMap(t => t.items);
  const chars = account.characters || [];
  const allPersonal = chars.flatMap(c => c.personalStash || []);
  const allStash = [...allShared, ...allPersonal];

  const orgTabsByNum = new Map((stashOrg?.tabs || []).map(ot => [ot.tab, ot]));
  const lockerClassesByChar = new Map();
  for (const [cls, chName] of Object.entries(stashOrg?.classLockers || {})) {
    const list = lockerClassesByChar.get(chName) || [];
    list.push(cls);
    lockerClassesByChar.set(chName, list);
  }

  const shortTabName = n => {
    const t = orgTabsByNum.get(n);
    if (!t) return 'Tab ' + n;
    return 'T' + n + ' · ' + t.title.split('&')[0].trim().replace(/^Shared\\s+/i, '');
  };
  const sharedBtns = '<span class="small muted" style="align-self:center;margin-right:2px;font-weight:700">Shared:</span>' +
    tabs.map(t => {
      const key = 'shared:' + t.tab;
      const ot = orgTabsByNum.get(t.tab);
      const tip = ot ? ' title="' + esc(ot.title + ' — ' + ot.role) + '"' : '';
      return '<button class="subtab' + (key === activeStashTab ? ' active' : '') + '" data-stab="' + key + '"' + tip + '>' + esc(shortTabName(t.tab)) + ' (' + t.items.length + ')</button>';
    }).join('') +
    '<button class="subtab" data-stab="all-shared">All Shared (' + allShared.length + ')</button>';

  const charBtns = '<span class="small muted" style="align-self:center;margin-right:2px;font-weight:700">Personal:</span>' +
    chars.map(ch => {
      const key = 'char:' + ch.name;
      const items = ch.personalStash || [];
      const cells = items.reduce((n, it) => n + (it.w || 1) * (it.h || 1), 0);
      const lockerCls = lockerClassesByChar.get(ch.name);
      const lockerNote = lockerCls ? ' · ' + lockerCls.join('/') + ' Locker' : '';
      const tip = ' title="' + esc(ch.name + ' (L' + ch.level + ' ' + ch.className + ') Personal Stash — ' + items.length + ' items (' + cells + '% full)' + lockerNote) + '"';
      return '<button class="subtab" data-stab="' + esc(key) + '"' + tip + '>' + esc(ch.name) + ' (' + items.length + ')</button>';
    }).join('') +
    '<button class="subtab" data-stab="all-personal">All Personal (' + allPersonal.length + ')</button>' +
    '<button class="subtab" data-stab="all">All Stashes (' + allStash.length + ')</button>';

  const verdBtns = [
    ['', 'All Verdicts'],
    ['MOVE', 'MOVE'],
    ['SELL', 'SELL'],
    ['CRAFT', 'CRAFT'],
    ['KEEP', 'KEEP'],
  ].map(([val, lbl]) =>
    '<button class="subtab' + (val === '' ? ' active' : '') + '" data-vfilter="' + val + '" onclick="setVerdictFilter(\\'' + val + '\\')">' +
    (val ? '<span class="vbadge v-' + val + '" style="margin-right:4px">' + val[0] + '</span>' : '') + lbl + ' <span data-vcount="' + val + '">(0)</span></button>'
  ).join('');

  const sharedGridPanels = tabs.map(t => {
    const key = 'shared:' + t.tab;
    const ot = orgTabsByNum.get(t.tab);
    const hdr = ot
      ? 'Tab ' + t.tab + ' · ' + esc(ot.title) + ' — ' + t.items.length + ' items (' + ot.currentCells + '% full · target ≤' + ot.maxFillPct + '%)'
      : 'Tab ' + t.tab + ' — ' + t.items.length + ' items';
    return '<div class="stash-grid-wrap" data-grid-tab="' + key + '" style="' + (key === activeStashTab ? '' : 'display:none') + '">' +
      '<div class="muted small" style="margin-bottom:6px">' + hdr + ' · Hover for D2 tooltip · Click tile to check off (syncs with Stash Org)</div>' +
      renderVisualGrid(t.items, 10, 'sgrid-' + t.tab) +
    '</div>';
  }).join('');

  const personalGridPanels = chars.map(ch => {
    const key = 'char:' + ch.name;
    const items = ch.personalStash || [];
    const cells = items.reduce((n, it) => n + (it.w || 1) * (it.h || 1), 0);
    const lockerCls = lockerClassesByChar.get(ch.name);
    const lockerBadge = lockerCls ? ' · <span style="color:var(--gold)">' + esc(lockerCls.join('/')) + ' Class Locker</span>' : '';
    const hdr = esc(ch.name) + ' (L' + ch.level + ' ' + esc(ch.className) + ') Personal Stash — ' + items.length + ' items (' + cells + '% full)' + lockerBadge;
    return '<div class="stash-grid-wrap" data-grid-tab="' + esc(key) + '" style="display:none">' +
      '<div class="muted small" style="margin-bottom:6px">' + hdr + ' · Hover for D2 tooltip · Click tile to check off</div>' +
      (items.length
        ? renderVisualGrid(items, 10, 'sgrid-char-' + esc(ch.name))
        : '<div class="muted small" style="padding:18px 12px;border:1px dashed var(--border);border-radius:8px;margin-bottom:10px">Personal stash is empty — ready to store ' + esc(ch.className) + '-specific gear.</div>') +
    '</div>';
  }).join('');

  return '<section class="panel" id="panel-stash"><div class="card">' +
    '<div class="stash-toolbar">' +
      '<div class="subtabs" id="stash-subtabs">' + sharedBtns + '</div>' +
      '<div style="margin-left:auto;display:flex;gap:6px">' +
        '<button class="subtab active" id="mode-grid" data-smode="grid">10×10 Grid</button>' +
        '<button class="subtab" id="mode-table" data-smode="table">Cleanup Table</button>' +
      '</div>' +
    '</div>' +
    '<div class="stash-toolbar">' +
      '<div class="subtabs" id="stash-char-subtabs">' + charBtns + '</div>' +
    '</div>' +
    '<div class="stash-toolbar">' +
      '<div class="subtabs" id="stash-vtabs">' + verdBtns + '</div>' +
      '<div class="prog-wrap" style="margin-left:auto"><span class="small muted" id="sf-prog-txt">0 / 0 done</span><div class="prog-bar"><div class="prog-fill" id="sf-prog-fill" style="width:0%"></div></div></div>' +
    '</div>' +
    '<div class="stash-toolbar">' +
      '<input type="search" id="sf-q" placeholder="Highlight / filter items, mods, or advisor notes..." oninput="applyStashFilter()" style="min-width:240px">' +
      '<select id="sf-qual" onchange="applyStashFilter()">' +
        '<option value="">All Qualities</option><option value="unique">Unique</option><option value="set">Set</option>' +
        '<option value="runeword">Runeword</option><option value="rare">Rare</option><option value="crafted">Crafted</option>' +
        '<option value="magic">Magic</option><option value="normal">Normal Base</option><option value="superior">Superior Base</option>' +
      '</select>' +
      '<label class="small muted"><input type="checkbox" id="sf-eth" onchange="applyStashFilter()"> Ethereal</label>' +
      '<label class="small muted"><input type="checkbox" id="sf-sock" onchange="applyStashFilter()"> Socketed</label>' +
      '<label class="small muted"><input type="checkbox" id="sf-hide" onchange="applyStashFilter()"> Hide checked</label>' +
      '<span class="small muted" id="sf-count" style="margin-left:auto"></span>' +
    '</div>' +
    '<div id="stash-grids-container">' + sharedGridPanels + personalGridPanels + '</div>' +
    '<div id="stash-table-container" style="display:none">' + renderItemTable(allStash, true, 'stash-tbl') + '</div>' +
  '</div></section>';
}

window.setStashTab = function(key) {
  activeStashTab = String(key);
  document.querySelectorAll('#stash-subtabs .subtab, #stash-char-subtabs .subtab').forEach(b => {
    b.classList.toggle('active', b.dataset.stab === activeStashTab);
  });
  document.querySelectorAll('.stash-grid-wrap').forEach(w => {
    w.style.display = matchesStashTab(w.dataset.gridTab || '', activeStashTab) ? '' : 'none';
  });
  applyStashFilter();
};

window.setVerdictFilter = function(v) {
  activeVerdict = v;
  document.querySelectorAll('#stash-vtabs .subtab').forEach(b => b.classList.toggle('active', b.dataset.vfilter === v));
  applyStashFilter();
};

window.setStashMode = function(m) {
  stashMode = m;
  document.getElementById('mode-grid').classList.toggle('active', m === 'grid');
  document.getElementById('mode-table').classList.toggle('active', m === 'table');
  document.getElementById('stash-grids-container').style.display = m === 'grid' ? '' : 'none';
  document.getElementById('stash-table-container').style.display = m === 'table' ? '' : 'none';
  applyStashFilter();
};

document.addEventListener('click', ev => {
  const sm = ev.target.closest('[data-smode]');
  if (sm) { setStashMode(sm.dataset.smode); return; }
  const st = ev.target.closest('#stash-subtabs [data-stab], #stash-char-subtabs [data-stab]');
  if (st) setStashTab(st.dataset.stab);
});

window.applyStashFilter = function() {
  const q = (document.getElementById('sf-q')?.value || '').trim().toLowerCase();
  const qual = document.getElementById('sf-qual')?.value || '';
  const ethOnly = document.getElementById('sf-eth')?.checked;
  const sockOnly = document.getElementById('sf-sock')?.checked;
  const hideDone = document.getElementById('sf-hide')?.checked;
  const hasFilter = Boolean(q || qual || ethOnly || sockOnly || activeVerdict);
  let shown = 0, totalScope = 0, doneScope = 0;
  const vCounts = { '': 0, MOVE: 0, SELL: 0, CRAFT: 0, KEEP: 0 };

  document.querySelectorAll('#stash-grids-container .d2-tile').forEach(el => {
    const gridKey = el.closest('.stash-grid-wrap')?.dataset.gridTab || '';
    const inTab = matchesStashTab(gridKey, activeStashTab);
    if (inTab) {
      vCounts['']++;
      const v = el.dataset.verdict || '';
      if (v && vCounts[v] !== undefined) vCounts[v]++;
    }
    const okQ = !q || (el.dataset.search || '').includes(q);
    const okQual = !qual || el.dataset.q === qual;
    const okVerd = !activeVerdict || el.dataset.verdict === activeVerdict;
    const okEth = !ethOnly || el.dataset.eth === '1';
    const okSock = !sockOnly || Number(el.dataset.sock) > 0;
    const isDone = el.classList.contains('done');
    const okDone = !hideDone || !isDone;
    const baseMatch = okQ && okQual && okVerd && okEth && okSock;
    const match = baseMatch && okDone;
    el.style.display = okDone ? '' : 'none';
    el.classList.toggle('dim', hasFilter && !match);
    el.classList.toggle('hit', hasFilter && match);
    if (inTab && baseMatch) {
      totalScope++;
      if (isDone) doneScope++;
    }
    if (inTab && match) shown++;
  });

  document.querySelectorAll('#stash-vtabs [data-vcount]').forEach(sp => {
    const k = sp.dataset.vcount || '';
    sp.textContent = '(' + (vCounts[k] || 0) + ')';
  });

  document.querySelectorAll('#stash-tbl tbody tr').forEach(tr => {
    const okTab = matchesStashTab(tr.dataset.stab || '', activeStashTab);
    const okQ = !q || (tr.dataset.search || '').includes(q);
    const okQual = !qual || tr.dataset.q === qual;
    const okVerd = !activeVerdict || tr.dataset.verdict === activeVerdict;
    const okEth = !ethOnly || tr.dataset.eth === '1';
    const okSock = !sockOnly || Number(tr.dataset.sock) > 0;
    const okDone = !hideDone || !tr.classList.contains('done');
    tr.style.display = (okTab && okQ && okQual && okVerd && okEth && okSock && okDone) ? '' : 'none';
  });

  const cEl = document.getElementById('sf-count');
  if (cEl) cEl.textContent = shown + ' matching';
  const pTxt = document.getElementById('sf-prog-txt');
  const pFill = document.getElementById('sf-prog-fill');
  if (pTxt) pTxt.textContent = doneScope + ' / ' + totalScope + ' checked';
  if (pFill) pFill.style.width = (totalScope ? Math.round((doneScope / totalScope) * 100) : 0) + '%';
};

// ---------- Stash Organization & Enforcement Panel ----------
let activeOrgTab = 0;
function renderStashOrgPanel() {
  const org = stashOrg;
  if (!org) return '';
  const scoreColor = org.scorePct >= 90 ? 'var(--good)' : org.scorePct >= 65 ? 'var(--gold)' : 'var(--warn)';
  const tabCards = org.tabs.map(t => {
    const curCol = t.overBudgetNow ? 'var(--bad)' : 'var(--gold)';
    const projCol = t.overBudgetProjected ? 'var(--warn)' : 'var(--good)';
    return '<div class="card" style="margin-bottom:0">' +
      '<h3 style="margin-bottom:6px">Tab ' + t.tab + ' · ' + esc(t.title) + ' <span class="muted small">Target ≤' + t.maxFillPct + '%</span></h3>' +
      '<div class="small muted" style="margin-bottom:10px">' + esc(t.role) + '</div>' +
      '<div class="small" style="display:flex;justify-content:space-between;margin-bottom:4px">' +
        '<span>Now: <b style="color:' + curCol + '">' + t.currentCells + '%</b> (' + t.currentItems + ' items)</span>' +
        '<span>After sort: <b style="color:' + projCol + '">' + t.projectedCells + '%</b> (' + t.projectedItems + ' items)</span>' +
      '</div>' +
      '<div class="prog-bar" style="width:100%;height:7px"><div class="prog-fill" style="width:' + Math.min(100, t.currentCells) + '%;background:' + curCol + '"></div></div>' +
    '</div>';
  }).join('');

  const lockerPills = Object.entries(org.classLockers || {}).map(([cls, ch]) =>
    '<span class="pill"><b>' + esc(cls) + '</b> → ' + esc(ch) + ' Personal</span>'
  ).join('');

  const mkRow = (a, prefix) => {
    const uid = UID_BY_ITEM_ID.get(a.id);
    const linkedItem = uid ? ITEM_BY_UID.get(uid) : null;
    const akey = linkedItem ? itemKey(linkedItem) : ('org:' + prefix + ':' + a.id + ':' + a.fromLocation);
    const done = checkedSet.has(akey);
    const badgeCls = a.action === 'VENDOR' ? 'pri-P0' : a.action === 'MOVE_CHAR' ? 'pri-P1' : 'pri-P2';
    const badgeLbl = a.action === 'VENDOR' ? 'VENDOR' : a.action === 'MOVE_CHAR' ? 'MULE' : 'SORT';
    return '<tr class="org-row' + (done ? ' done' : '') + '" data-chk-key="' + esc(akey) + '" data-org-tab="' + (a.fromTab ?? 0) + '" data-org-act="' + esc(a.action) + '">' +
      '<td><input type="checkbox"' + (done ? ' checked' : '') + ' onchange="toggleCheck(\\'' + esc(akey) + '\\')"></td>' +
      '<td><span class="pri ' + badgeCls + '">' + badgeLbl + '</span></td>' +
      '<td><span class="q-' + esc(a.quality) + '"' + (uid ? ' data-tip-uid="' + uid + '" style="cursor:pointer"' : '') + '>' + esc(a.itemName) + '</span> <span class="muted small">(' + a.cells + 'c)</span></td>' +
      '<td><span class="loc-chip">' + esc(a.fromLocation) + '</span></td>' +
      '<td><span class="arr">→</span> <b>' + esc(a.toLocation) + '</b></td>' +
      '<td class="small muted">' + esc(a.reason) + '</td></tr>';
  };

  const actionRows = org.actions.map(a => mkRow(a, 'sh')).join('');
  const persRows = (org.personalSuggestions || []).map(a => mkRow(a, 'ps')).join('');

  return '<section class="panel" id="panel-stash-org">' +
    '<div class="kpi-row">' +
      '<div class="kpi"><div class="lbl">Org Score</div><div class="val" style="color:' + scoreColor + '">' + org.scorePct + '%</div></div>' +
      '<div class="kpi"><div class="lbl">In Home Tab</div><div class="val">' + org.inPlaceCount + ' / ' + org.totalSharedItems + '</div></div>' +
      '<div class="kpi"><div class="lbl">Moves / Vendors</div><div class="val">' + org.misplacedCount + ' <span class="small muted">(' + org.vendorCount + ' vendor)</span></div></div>' +
      '<div class="kpi"><div class="lbl">Craft Jewels (T5)</div><div class="val">' + org.craftJewelCount + ' <span class="small muted">/ ' + org.maxCraftJewels + ' cap</span></div></div>' +
    '</div>' +
    '<div class="card"><h3>5-Tab Shared Stash Blueprint <span class="muted small">Run <code>d2r-mcp stash-audit</code> anytime to enforce</span></h3>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px">' + tabCards + '</div>' +
      (lockerPills ? '<div class="pills" style="margin-top:12px"><span class="small muted" style="align-self:center;margin-right:4px">Class Lockers:</span>' + lockerPills + '</div>' : '') +
      (org.duplicateBases && org.duplicateBases.length ? '<div class="small" style="margin-top:8px;color:var(--warn)"><b>Duplicate Bases:</b> ' + esc(org.duplicateBases.join(' · ')) + '</div>' : '') +
    '</div>' +
    '<div class="card"><h3>Enforcement Checklist (' + org.actions.length + ' actions) <div class="prog-wrap"><span class="small muted" id="org-prog-txt"></span><div class="prog-bar"><div class="prog-fill" id="org-prog-fill"></div></div></div></h3>' +
      '<div class="stash-toolbar">' +
        '<div class="subtabs" id="org-tab-btns">' +
          [0,1,2,3,4,5].map(t => '<button class="subtab' + (t === 0 ? ' active' : '') + '" data-otab="' + t + '" onclick="setOrgTab(' + t + ')">' + (t === 0 ? 'All Tabs' : 'From T' + t) + '</button>').join('') +
        '</div>' +
        '<label class="small muted" style="margin-left:auto"><input type="checkbox" id="org-hide" onchange="applyOrgFilter()"> Hide done</label>' +
      '</div>' +
      (org.actions.length
        ? '<table id="org-tbl"><thead><tr><th></th><th>Type</th><th>Item</th><th>Current</th><th>Move To</th><th>Rule</th></tr></thead><tbody>' + actionRows + '</tbody></table>'
        : '<div class="small" style="color:var(--good);padding:8px 0">100% organized — every shared stash item is in its home tab!</div>') +
    '</div>' +
    (persRows
      ? '<div class="card"><h3>Optional Personal Stash Consolidation (' + org.personalSuggestions.length + ') <span class="muted small">Unrolled runeword bases sitting on individual characters</span></h3>' +
        '<table><thead><tr><th></th><th>Type</th><th>Item</th><th>Current</th><th>Move To</th><th>Rule</th></tr></thead><tbody>' + persRows + '</tbody></table></div>'
      : '') +
  '</section>';
}

window.setOrgTab = function(t) {
  activeOrgTab = t;
  document.querySelectorAll('#org-tab-btns .subtab').forEach(b => b.classList.toggle('active', Number(b.dataset.otab) === t));
  applyOrgFilter();
};

window.applyOrgFilter = function() {
  const hideDone = document.getElementById('org-hide')?.checked;
  let total = 0, done = 0;
  document.querySelectorAll('#org-tbl tbody tr.org-row').forEach(tr => {
    const okTab = activeOrgTab === 0 || Number(tr.dataset.orgTab) === activeOrgTab;
    const isDone = tr.classList.contains('done');
    if (okTab) { total++; if (isDone) done++; }
    tr.style.display = (okTab && (!hideDone || !isDone)) ? '' : 'none';
  });
  const pTxt = document.getElementById('org-prog-txt');
  const pFill = document.getElementById('org-prog-fill');
  if (pTxt) pTxt.textContent = done + ' / ' + total + ' enforced';
  if (pFill) pFill.style.width = (total ? Math.round((done / total) * 100) : 100) + '%';
};

// ---------- Tab 6 Visual 33-Rune Ladder + Gem Matrix ----------
function renderTab6Panel() {
  const t6 = account.sharedStash?.tab6 || [];
  const runeMap = new Map();
  for (const e of t6) if (e.category === 'rune') runeMap.set(e.name.replace(/ Rune$/,''), e.quantity);

  const ladder = ALL_RUNES.map((rn, idx) => {
    const num = idx + 1;
    const qty = runeMap.get(rn) || 0;
    const cubeReq = num <= 20 ? 3 : 2;
    const canCube = qty >= cubeReq && num < 33;
    return '<div class="rune-tile ' + (qty > 0 ? 'owned' : 'empty') + '">' +
      '<span class="rune-num">#' + num + '</span>' +
      '<span class="rune-name">' + rn + '</span>' +
      (qty > 0 ? '<span class="rune-qty">×' + qty + '</span>' : '') +
      (canCube ? '<span class="rune-cube">Cube → ' + ALL_RUNES[idx + 1] + '</span>' : '') +
    '</div>';
  }).join('');

  const gemTypes = ['Topaz','Ruby','Sapphire','Emerald','Diamond','Amethyst','Skull'];
  const gemTiers = ['Chipped','Flawed','Normal','Flawless','Perfect'];
  const gemCounts = new Map();
  for (const e of t6) {
    if (e.category !== 'gem') continue;
    const m = /^(Chipped|Flawed|Flawless|Perfect)\\s+(.+)$/i.exec(e.name);
    const tier = m ? m[1] : 'Normal';
    const type = m ? m[2] : e.name;
    gemCounts.set(type.toLowerCase() + ':' + tier.toLowerCase(), e.quantity);
  }
  const gemRows = gemTypes.map(gt => {
    const cols = gemTiers.map(ti => {
      const n = gemCounts.get(gt.toLowerCase() + ':' + ti.toLowerCase()) || 0;
      return '<td class="' + (n ? 'gem-n' : 'gem-z') + '">' + (n || '·') + '</td>';
    }).join('');
    return '<tr><td>' + gt + '</td>' + cols + '</tr>';
  }).join('');

  const specials = t6.filter(e => e.category !== 'rune' && e.category !== 'gem');
  const specHtml = specials.map(s => '<span class="pill"><b>' + esc(s.name) + '</b> ×' + s.quantity + '</span>').join('');

  const craftRows = (crafting?.recipes || []).map(r => {
    const cubeExtra = r.withFlawlessCube > r.readyNow ? ' <span class="muted small">(+' + (r.withFlawlessCube - r.readyNow) + ' w/ Flawless cube)</span>' : '';
    const col = r.readyNow >= 5 ? 'var(--good)' : r.readyNow > 0 ? 'var(--gold)' : 'var(--muted)';
    return '<tr><td><b>' + esc(r.name) + '</b><div class="small muted">' + esc(r.formula) + '</div></td>' +
      '<td style="color:' + col + ';font-weight:700;white-space:nowrap">' + r.readyNow + cubeExtra + '</td>' +
      '<td class="small muted">' + esc(r.bottleneck) + '</td>' +
      '<td class="small muted">' + esc(r.breakdown) + '</td></tr>';
  }).join('');

  const hrLadder = (crafting?.runeLadder || []).filter(e => e.owned > 0 || e.reachableByCubing > 0).map(e => {
    const cubeOnly = e.owned === 0 && e.reachableByCubing > 0;
    return '<div class="rune-tile ' + (e.owned > 0 ? 'owned' : 'empty') + '" style="' + (cubeOnly ? 'border-color:var(--good);opacity:.9' : '') + '">' +
      '<span class="rune-num">#' + e.runeNumber + '</span>' +
      '<span class="rune-name">' + esc(e.rune) + '</span>' +
      '<span class="rune-qty" style="color:' + (e.owned > 0 ? 'var(--gold)' : 'var(--good)') + '">' + (e.owned > 0 ? '×' + e.owned : 'Cube ×' + e.reachableByCubing) + '</span>' +
      (e.owned > 0 && e.reachableByCubing > e.owned ? '<span class="rune-cube">Up to ×' + e.reachableByCubing + '</span>' : '') +
    '</div>';
  }).join('');

  const craftCard = crafting
    ? '<div class="card"><h3>Batch Crafting Bench <span class="muted small">Junk Jewels in Shared Stash: ' + crafting.junkJewels + ' · Baal/TZ GC Rerolls (non-Amethyst/Ruby PGems): ' + crafting.gcRerollsNow + ' (' + crafting.nonCraftPGems + ' PGems)</span></h3>' +
      '<table><thead><tr><th>Recipe</th><th>Ready Now</th><th>Bottleneck</th><th>Stock</th></tr></thead><tbody>' + craftRows + '</tbody></table></div>' +
      '<div class="card"><h3>High-Rune Cube-Up Ladder (Pul #21 → Zod #33) <span class="muted small">Highest reachable if cubing everything up: <b style="color:var(--good)">' + esc(crafting.highestReachableRune) + '</b> (SSF rule: never blindly cube Ist/Mal/Um unless crafting a target runeword!)</span></h3>' +
      (hrLadder ? '<div class="rune-ladder">' + hrLadder + '</div>' : '<div class="muted small">No Pul+ runes in Tab 6 yet.</div>') +
      '</div>'
    : '';

  return '<section class="panel" id="panel-tab6">' +
    '<div class="card"><h3>33-Rune Ladder (El #1 → Zod #33)</h3><div class="rune-ladder">' + ladder + '</div></div>' +
    craftCard +
    '<div class="card"><h3>Gem Matrix</h3><table class="gem-matrix"><thead><tr><th>Gem</th><th>Chipped</th><th>Flawed</th><th>Regular</th><th>Flawless</th><th>Perfect</th></tr></thead><tbody>' + gemRows + '</tbody></table></div>' +
    (specHtml ? '<div class="card"><h3>Keys, Essences, Worldstone Shards &amp; Consumables</h3><div class="pills">' + specHtml + '</div></div>' : '') +
  '</section>';
}

// ---------- Runewords Panel (with Diablo II Hover Tooltips!) ----------
function renderRunewordsPanel() {
  const mkBasePill = b => {
    const tipUid = b.id && UID_BY_ITEM_ID.get(b.id);
    return '<span class="pill"' + (tipUid ? ' data-tip-uid="' + tipUid + '" style="cursor:pointer"' : '') + '>' +
      (b.ethereal ? '<span style="color:var(--eth)">Eth </span>' : '') +
      (b.openSockets ? b.openSockets + 'os ' : '') + esc(b.baseName) +
      ' <span class="muted">@ ' + esc(b.location) + '</span></span>';
  };
  const mkTable = (title, list) => '<div class="card"><h3>' + title + ' (' + list.length + ') <span class="muted small">Hover any runeword or owned base for full D2 stats</span></h3>' +
    '<table><thead><tr><th>Runeword</th><th>Runes</th><th>Req</th><th>Types</th><th>Owned Bases &amp; Cube Notes</th></tr></thead><tbody>' +
    (list.slice(0, 60).map(rw => {
      const rwUid = registerRw(rw);
      const parts = [];
      if (rw.missingRune) parts.push('<span class="tag" style="color:var(--warn)">Need ' + esc(rw.missingRune) + '</span>');
      if (rw.cubeNotes && rw.cubeNotes.length) parts.push('<span class="tag" style="color:var(--good)">' + esc(rw.cubeNotes.join('; ')) + '</span>');
      if (rw.matchingBases.length) {
        parts.push(rw.matchingBases.slice(0, 3).map(mkBasePill).join(' '));
      } else if (rw.larzukBases.length) {
        parts.push('<span class="muted small">Larzuk: </span>' + rw.larzukBases.slice(0, 2).map(mkBasePill).join(' '));
      }
      const searchBlob = esc((rw.name + ' ' + rw.runes.join(' ') + ' ' + rw.itemTypes.join(' ') + ' ' + (rw.mods || []).join(' ')).toLowerCase());
      return '<tr class="rw-hover" data-rw-uid="' + rwUid + '" data-rw-search="' + searchBlob + '">' +
        '<td><span class="q-runeword">' + esc(rw.name) + '</span></td>' +
        '<td><code>' + esc(rw.runes.join(' + ')) + '</code></td>' +
        '<td class="small muted">' + (rw.reqLevel ? 'L' + rw.reqLevel : '—') + '</td>' +
        '<td class="small muted">' + esc(rw.itemTypes.join(', ')) + '</td>' +
        '<td>' + parts.join(' ') + '</td></tr>';
    }).join('') || '<tr><td colspan="5" class="muted">None</td></tr>') + '</tbody></table></div>';

  return '<section class="panel" id="panel-runewords">' +
    '<div class="card"><div class="stash-toolbar" style="margin-bottom:0">' +
      '<input type="search" id="rw-q" placeholder="Filter runewords by name, rune, base type, or stat (e.g. teleport, aura, fcr, hustle)..." oninput="filterRunewords()" style="flex:1;min-width:260px">' +
    '</div></div>' +
    mkTable('Ready to Craft Right Now (Runes + Exact Base)', runewords.readyNow) +
    mkTable('Have All Runes (Need Base)', runewords.needBase) +
    mkTable('One Rune Away', runewords.oneRuneAway) +
  '</section>';
}

window.filterRunewords = function() {
  const q = (document.getElementById('rw-q')?.value || '').trim().toLowerCase();
  document.querySelectorAll('#panel-runewords tbody tr[data-rw-search]').forEach(tr => {
    tr.style.display = (!q || tr.dataset.rwSearch.includes(q)) ? '' : 'none';
  });
};

// ---------- Build & Leveling Guides Panel ----------
let activeGuideId = (advice.guides && advice.guides[0]) ? advice.guides[0].id : '';
function renderGuidesPanel() {
  const guides = advice.guides || [];
  if (!guides.length) return '';
  const btns = guides.map(g =>
    '<button class="subtab' + (g.id === activeGuideId ? ' active' : '') + '" data-gid="' + esc(g.id) + '" onclick="setGuideTab(\\'' + esc(g.id) + '\\')">' + esc(g.title) + '</button>'
  ).join('');
  const bodies = guides.map(g =>
    '<div class="guide-body" data-gbody="' + esc(g.id) + '" style="' + (g.id === activeGuideId ? '' : 'display:none') + '">' +
      '<div class="card briefing"><h3>' + esc(g.title) + (g.character ? ' <button class="subtab" data-open-tab="char-' + esc(g.character) + '">Inspect ' + esc(g.character) + ' →</button>' : '') + '</h3>' +
        (g.subtitle ? '<div class="guide-note" style="margin-bottom:0">' + fmtRich(g.subtitle) + '</div>' : '') +
      '</div>' +
      '<div class="guide-grid">' +
        g.sections.map(sec => {
          const hasTable = sec.table && sec.table.rows && sec.table.rows.length > 0;
          const tblHtml = hasTable
            ? '<div class="guide-tbl-wrap"><table class="guide-tbl"><thead><tr>' +
                sec.table.headers.map(h => '<th>' + esc(h) + '</th>').join('') +
              '</tr></thead><tbody>' +
                sec.table.rows.map(r => '<tr>' + r.map((cell, ci) => '<td>' + fmtRich(cell, ci === 1) + '</td>').join('') + '</tr>').join('') +
              '</tbody></table></div>'
            : '';
          const bulHtml = sec.bullets && sec.bullets.length
            ? '<ul class="guide-list"' + (hasTable ? ' style="margin-top:12px"' : '') + '>' +
                sec.bullets.map(b => '<li>' + fmtRich(b, true) + '</li>').join('') +
              '</ul>'
            : '';
          return '<div class="card guide-card' + (hasTable ? ' wide' : '') + '"><h3>' + esc(sec.heading) + '</h3>' +
            (sec.note ? '<p class="guide-note">' + fmtRich(sec.note) + '</p>' : '') +
            tblHtml + bulHtml + '</div>';
        }).join('') +
      '</div>' +
    '</div>'
  ).join('');
  return '<section class="panel" id="panel-guides"><div class="card"><div class="subtabs" id="guide-subtabs">' + btns + '</div></div>' + bodies + '</section>';
}
window.setGuideTab = function(id) {
  activeGuideId = id;
  document.querySelectorAll('#guide-subtabs .subtab').forEach(b => b.classList.toggle('active', b.dataset.gid === id));
  document.querySelectorAll('.guide-body').forEach(b => { b.style.display = b.dataset.gbody === id ? '' : 'none'; });
};

// ---------- Overview Panel (Narrative + Next Steps + Roster) ----------
let activeStepPri = '';
function renderOverviewPanel() {
  const sharedCount = (account.sharedStash?.tabs || []).reduce((n, t) => n + t.items.length, 0);
  const sharedCleanup = (advice.cleanup || []).filter(c => c.tab !== undefined);
  const sellCount = sharedCleanup.filter(c => c.verdict === 'SELL').length;
  const moveCount = sharedCleanup.filter(c => c.verdict === 'MOVE').length;

  const briefingHtml = (advice.executiveSummary && advice.executiveSummary.length)
    ? '<div class="card briefing"><h3>Account Briefing' + (advice.generatedNote ? ' <span class="muted small">' + esc(advice.generatedNote) + '</span>' : '') + '</h3>' +
      '<ul>' + advice.executiveSummary.map(b => '<li>' + fmtRich(b, true) + '</li>').join('') + '</ul></div>'
    : '';

  const steps = advice.nextSteps || [];
  const stepRows = steps.map((st, idx) => {
    const skey = 'step:' + (st.id || idx);
    const done = checkedSet.has(skey);
    return '<div class="step-row' + (done ? ' done' : '') + '" data-chk-key="' + esc(skey) + '" data-pri="' + esc(st.priority) + '">' +
      '<input type="checkbox"' + (done ? ' checked' : '') + ' onchange="toggleCheck(\\'' + esc(skey) + '\\')" style="margin-top:4px">' +
      '<span class="pri pri-' + esc(st.priority) + '">' + esc(st.priority) + '</span>' +
      '<div style="flex:1"><div class="step-title">' + fmtRich(st.title) +
        (st.character ? ' <button class="subtab" style="padding:1px 7px;font-size:11px;margin-left:6px" data-open-tab="char-' + esc(st.character) + '">' + esc(st.character) + '</button>' : '') +
        (st.location ? ' <span class="muted small" style="margin-left:4px">' + fmtRich(st.location) + '</span>' : '') +
      '</div><div class="step-detail">' + fmtRich(st.detail) + '</div></div></div>';
  }).join('');

  const stepsHtml = steps.length ? '<div class="card"><h3>Next Steps &amp; Farm Queue <div class="prog-wrap"><span class="small muted" id="st-prog-txt"></span><div class="prog-bar"><div class="prog-fill" id="st-prog-fill"></div></div></div></h3>' +
    '<div class="stash-toolbar">' +
      '<div class="subtabs" id="step-ptabs">' +
        ['','P0','P1','P2','FARM'].map(p => '<button class="subtab' + (p === '' ? ' active' : '') + '" data-pfilter="' + p + '" onclick="setStepPri(\\'' + p + '\\')">' + (p || 'All') + '</button>').join('') +
      '</div>' +
      '<label class="small muted" style="margin-left:auto"><input type="checkbox" id="st-hide" onchange="applyStepsFilter()"> Hide completed</label>' +
    '</div>' +
    '<div id="steps-list">' + stepRows + '</div></div>' : '';

  const diffHtml = diff ? '<div class="card"><h3>Latest Session Diff <span class="muted small">' + esc(diff.previousTimestamp.slice(0,16)) + ' → ' + esc(diff.currentTimestamp.slice(0,16)) + '</span></h3>' +
    '<div class="pills">' +
      '<span class="pill"><b>Gold:</b> ' + (diff.sharedGoldDelta >= 0 ? '+' : '') + fmtGold(diff.sharedGoldDelta) + '</span>' +
      '<span class="pill ok"><b>New Drops:</b> +' + diff.itemsAdded.length + '</span>' +
      '<span class="pill"><b>Moved:</b> ' + diff.itemsMoved.length + '</span>' +
      '<span class="pill warn"><b>Removed:</b> -' + diff.itemsRemoved.length + '</span>' +
      (diff.newCharacters && diff.newCharacters.length ? '<span class="pill ok"><b>New Alts:</b> ' + esc(diff.newCharacters.join(', ')) + '</span>' : '') +
    '</div>' +
    (diff.characterChanges && diff.characterChanges.length ? '<div class="small" style="margin-bottom:6px"><b>Progress:</b> ' +
      diff.characterChanges.map(cc => esc(cc.name) + (cc.levelDelta ? ' L' + cc.oldLevel + '→L' + cc.newLevel : '') + (cc.newlyCompletedQuests.length ? ' (+' + esc(cc.newlyCompletedQuests.join(', ')) + ')' : '')).join(' · ') + '</div>' : '') +
    (diff.itemsAdded.length ? '<div class="small"><b>Added:</b> ' + diff.itemsAdded.slice(0,15).map(i =>
      '<span class="q-' + esc(i.quality) + '">' + esc(i.name) + '</span>' + (i.ethereal ? ' <span style="color:var(--eth)">[ETH]</span>' : '') +
      ' <span class="muted">(' + esc(i.location) + (i.mods && i.mods.length ? ' — ' + esc(i.mods.slice(0, 2).join(', ')) : '') + ')</span>'
    ).join(' · ') + '</div>' : '') +
  '</div>' : '';

  const cards = account.characters.map(ch => {
    const h = ch.resists.hell;
    const anya = ch.quests.filter(q => q.anyaScroll).length;
    const larz = ch.quests.filter(q => q.larzukAvailable).map(q => q.difficulty).join(', ');
    const cAdv = advice.characterAdvice?.[ch.name];
    const swBadge = ch.swapSummary && ch.swapSummary.likelyOnMfSwap
      ? '<span class="pill warn" title="Swap: ' + esc(ch.swapSummary.items.join(' + ')) + ' (' + ch.swapSummary.fcr + '% FCR, Hell Res ' + ch.swapSummary.hellResists.fire + '/' + ch.swapSummary.hellResists.cold + '/' + ch.swapSummary.hellResists.lightning + '/' + ch.swapSummary.hellResists.poison + ')">On MF Swap</span>'
      : '';
    return '<div class="char-card" data-open-tab="char-' + esc(ch.name) + '">' +
      '<div class="char-card-top"><span class="char-name">' + esc(ch.name) + '</span><span class="char-cls">L' + ch.level + ' ' + esc(ch.className) + '</span></div>' +
      '<div class="pills">' +
        '<span class="pill">MF <b>' + ch.totalStats.magicFind + '%</b></span>' +
        '<span class="pill">FCR <b>' + ch.totalStats.fcr + '%</b></span>' +
        '<span class="pill">FHR <b>' + ch.totalStats.fhr + '%</b></span>' +
        '<span class="pill">IAS <b>' + ch.totalStats.ias + '%</b></span>' +
        swBadge +
      '</div>' +
      '<div class="small">Hell Res: ' +
        '<b style="color:' + resColor(h.fire, h.caps.fire) + '">' + h.fire + '</b> / ' +
        '<b style="color:' + resColor(h.cold, h.caps.cold) + '">' + h.cold + '</b> / ' +
        '<b style="color:' + resColor(h.lightning, h.caps.lightning) + '">' + h.lightning + '</b> / ' +
        '<b style="color:' + resColor(h.poison, h.caps.poison) + '">' + h.poison + '</b>' +
        ' · Anya ' + anya + '/3' + (larz ? ' · <span style="color:var(--gold)">Larzuk: ' + esc(larz) + '</span>' : '') +
      '</div>' +
      (cAdv ? '<div class="small muted" style="margin-top:6px">' + esc(cAdv.headline) + '</div>' : '') +
    '</div>';
  }).join('');

  return '<section class="panel active" id="panel-overview">' +
    '<div class="kpi-row">' +
      '<div class="kpi"><div class="lbl">Characters</div><div class="val">' + account.characters.length + '</div></div>' +
      '<div class="kpi"><div class="lbl">Shared Stash</div><div class="val">' + sharedCount + ' <span class="small muted">(' + moveCount + 'M · ' + sellCount + 'S)</span></div></div>' +
      '<div class="kpi"><div class="lbl">Shared Gold</div><div class="val">' + fmtGold(account.sharedStash?.gold || 0) + '</div></div>' +
      '<div class="kpi"><div class="lbl">Ready Runewords</div><div class="val">' + runewords.readyNow.length + '</div></div>' +
    '</div>' +
    briefingHtml +
    stepsHtml +
    diffHtml +
    '<div class="roster-grid">' + cards + '</div>' +
  '</section>';
}

window.setStepPri = function(p) {
  activeStepPri = p;
  document.querySelectorAll('#step-ptabs .subtab').forEach(b => b.classList.toggle('active', b.dataset.pfilter === p));
  applyStepsFilter();
};

window.applyStepsFilter = function() {
  const hideDone = document.getElementById('st-hide')?.checked;
  let total = 0, done = 0;
  document.querySelectorAll('#steps-list .step-row').forEach(row => {
    const okPri = !activeStepPri || row.dataset.pri === activeStepPri;
    const isDone = row.classList.contains('done');
    if (okPri) { total++; if (isDone) done++; }
    row.style.display = (okPri && (!hideDone || !isDone)) ? '' : 'none';
  });
  const pTxt = document.getElementById('st-prog-txt');
  const pFill = document.getElementById('st-prog-fill');
  if (pTxt) pTxt.textContent = done + ' / ' + total + ' done';
  if (pFill) pFill.style.width = (total ? Math.round((done / total) * 100) : 0) + '%';
};

// ---------- Mount Entire Dashboard ----------
if (advice.title) {
  document.title = advice.title;
  document.querySelector('.brand h1').textContent = advice.title;
}
const sharedTotal = (account.sharedStash?.tabs || []).reduce((n, t) => n + t.items.length, 0);
const personalTotal = (account.characters || []).reduce((n, c) => n + (c.personalStash?.length || 0), 0);
document.getElementById('hdr-sub').textContent =
  (advice.subtitle ? advice.subtitle + ' · ' : '') +
  'Synced ' + account.generatedAt.replace('T',' ').slice(0,16) + ' UTC · ' +
  account.characters.length + ' chars · ' + sharedTotal + ' shared + ' + personalTotal + ' personal stash · ' + fmtGold(account.sharedStash?.gold || 0) + ' gold';

const navItems = [
  ['overview', 'Overview & Plan', (advice.nextSteps || []).length],
  ...account.characters.map(c => ['char-' + c.name, c.name, 'L' + c.level]),
  ['stash', 'Stash & Cleanup', sharedTotal + personalTotal],
  ['stash-org', 'Stash Org', stashOrg ? stashOrg.scorePct + '%' : '—'],
  ['tab6', 'Tab 6 Runes & Gems', (account.sharedStash?.tab6 || []).length],
  ['runewords', 'Runewords', runewords.readyNow.length],
  ...((advice.guides && advice.guides.length) ? [['guides', 'Build Guides', advice.guides.length]] : []),
];

document.getElementById('main-nav').innerHTML = navItems.map(([id, label, badge], i) =>
  '<button class="tab-btn' + (i === 0 ? ' active' : '') + '" data-tab="' + esc(id) + '" data-open-tab="' + esc(id) + '">' +
  esc(label) + ' <span class="badge">' + esc(badge) + '</span></button>'
).join('');

// Render character + stash panels FIRST so UID_BY_ITEM_ID is populated before Runewords & Stash Org bind tooltips!
const charPanelsHtml = account.characters.map(renderCharacterPanel).join('');
const stashPanelHtml = renderStashPanel();
const stashOrgPanelHtml = renderStashOrgPanel();
const tab6PanelHtml = renderTab6Panel();
const rwPanelHtml = renderRunewordsPanel();
const guidesPanelHtml = renderGuidesPanel();

document.getElementById('main-panels').innerHTML =
  renderOverviewPanel() +
  charPanelsHtml +
  stashPanelHtml +
  stashOrgPanelHtml +
  tab6PanelHtml +
  rwPanelHtml +
  guidesPanelHtml;

window.openTab = function(id) {
  document.querySelectorAll('.panel').forEach(p => p.classList.toggle('active', p.id === 'panel-' + id));
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === id));
};

document.addEventListener('click', ev => {
  const ot = ev.target.closest('[data-open-tab]');
  if (ot) openTab(ot.dataset.openTab);
  const jt = ev.target.closest('[data-jump-uid]');
  if (jt) jumpToItem(jt.dataset.jumpUid);
});

// ---------- Global Spotlight Search (/ or Cmd+K) ----------
const gInput = document.getElementById('gsearch');
const gRes = document.getElementById('gresults');

const searchIndex = [];
for (const [uid, it] of ITEM_BY_UID.entries()) {
  searchIndex.push({
    uid,
    it,
    key: itemKey(it),
    hay: (it.name + ' ' + it.baseName + ' ' + it.owner + ' ' + (it.mods || []).join(' ') + ' ' + (it.socketedItems || []).join(' ')).toLowerCase(),
  });
}

window.jumpToItem = function(uid) {
  const it = ITEM_BY_UID.get(uid);
  if (!it) return;
  gRes.classList.remove('open');
  if (it.container === 'shared_stash') {
    openTab('stash');
    setStashMode('grid');
    setStashTab(it.tab || 1);
  } else {
    openTab('char-' + it.owner);
  }
  const el = document.querySelector('[data-tip-uid="' + uid + '"]');
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.remove('pulse');
    void el.offsetWidth;
    el.classList.add('pulse');
  }
};

gInput.addEventListener('input', () => {
  const q = gInput.value.trim().toLowerCase();
  if (!q) { gRes.classList.remove('open'); return; }
  const seen = new Set();
  const hits = [];
  for (const row of searchIndex) {
    if (seen.has(row.key)) continue;
    if (row.hay.includes(q)) {
      seen.add(row.key);
      hits.push(row);
      if (hits.length >= 25) break;
    }
  }
  gRes.innerHTML = hits.length
    ? hits.map(h =>
        '<div class="gres-item" data-tip-uid="' + h.uid + '" data-jump-uid="' + h.uid + '">' +
          '<span><span class="q-' + esc(h.it.quality) + '">' + esc(h.it.name) + '</span>' +
          (h.it.totalSockets ? ' <span class="tag sock">' + h.it.filledSockets + '/' + h.it.totalSockets + 'os</span>' : '') +
          (h.it.ethereal ? ' <span class="tag eth">ETH</span>' : '') + '</span>' +
          '<span class="muted small">' + esc(itemLoc(h.it)) + '</span></div>'
      ).join('')
    : '<div class="gres-item muted">No matching items across account</div>';
  gRes.classList.add('open');
});

document.addEventListener('keydown', ev => {
  if ((ev.key === '/' || ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === 'k')) && document.activeElement !== gInput) {
    ev.preventDefault();
    gInput.focus();
    gInput.select();
  } else if (ev.key === 'Escape') {
    gRes.classList.remove('open');
    gInput.blur();
  }
});
document.addEventListener('click', ev => {
  if (!ev.target.closest('.gsearch-wrap')) gRes.classList.remove('open');
});
applyStashFilter();
applyStepsFilter();
applyOrgFilter();
</script>
</body>
</html>`;
}

export function writeDashboardHtml(
  outPath: string,
  account: AccountSnapshot,
  runewords: RunewordReport,
  diff?: SnapshotDiff,
  userAdvice?: DashboardAdvice,
): string {
  const html = generateDashboardHtml(account, runewords, diff, userAdvice);
  writeFileSync(outPath, html, 'utf8');
  return outPath;
}
