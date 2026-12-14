// Emberfall Tactics — input, turn flow, sidebar UI, and animation.
// The board is one canvas; everything readable (turn order, unit card,
// forecast, log) is DOM beside it so it stays crisp at any size.

import { COLS, OBJECTIVE, ROWS, TILE } from "./config.js";
import { activeUnit, log, newGame, terrainAt, unitAt } from "./state.js";
import {
  advanceTurn, checkEnd, cinderburst, forecast, mend, pathTo,
  reachableTiles, strike, targetsFrom,
} from "./rules.js";
import { heroThreatTiles, planEnemyTurn } from "./ai.js";
import { drawBoard } from "./render.js";

const canvas = document.getElementById("board");
const ctx = canvas.getContext("2d");
const el = (id) => document.getElementById(id);

let state = newGame();
let ui = freshUi();
let animating = null; // {unit, path, step, t, then}
let enemyTimer = 0;
let audioCtx = null;

function freshUi() {
  return {
    phase: "title", cursor: { x: 1, y: 3 }, targets: [], healing: false,
    mode: "attack", showThreat: false, threatTiles: null, origin: null,
  };
}

function beep(freq, dur = 0.09, type = "triangle", gain = 0.05) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
    osc.type = type; osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    osc.connect(g).connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + dur);
  } catch { /* sound is decoration; never break the game for it */ }
}

function syncPhase() {
  state.phase = ui.phase;
  state.cursor = ui.cursor;
}

// ---------- turn flow ----------

function startBattle() {
  el("banner").classList.remove("show");
  const first = state.units.find((u) => u.id === state.queue[0]);
  beginTurn(first);
}

function beginTurn(unit) {
  if (!unit || checkEnd(state)) return showEnd();
  ui.cursor = { x: unit.x, y: unit.y };
  ui.origin = { x: unit.x, y: unit.y };
  if (unit.side === "hero") {
    state.reachable = reachableTiles(state, unit);
    ui.phase = "move";
    beep(660, 0.07);
  } else {
    ui.phase = "enemy";
    enemyTimer = performance.now() + 650;
  }
  syncPhase();
  refresh();
}

function finishTurn() {
  if (checkEnd(state)) return showEnd();
  const next = advanceTurn(state);
  if (!next) return showEnd();
  beginTurn(next);
}

function animatePath(unit, path, then) {
  if (path.length <= 1) { then(); return; }
  animating = { unit, path, step: 1, t: 0, then };
}

function moveUnit(unit, tile, reachable, then) {
  const path = pathTo(reachable, tile.x, tile.y);
  unit.movedTiles = Math.max(0, path.length - 1);
  unit.x = tile.x; unit.y = tile.y;
  animatePath(unit, path, then);
}

function openActionMenu(unit) {
  ui.phase = "action";
  syncPhase();
  refresh();
}

function chooseTargets(unit, mode) {
  ui.mode = mode;
  if (mode === "ability" && unit.cls === "cleric") {
    ui.healing = true;
    ui.targets = state.units.filter((u) =>
      u.alive && u.side === "hero" && u.hp < u.maxHp &&
      Math.abs(u.x - unit.x) + Math.abs(u.y - unit.y) <= 2);
  } else if (mode === "ability" && unit.cls === "mage") {
    ui.healing = false;
    ui.targets = targetsFrom(state, unit);
    ui.phase = "ability-target";
    syncPhase(); refresh();
    return;
  } else {
    ui.healing = false;
    ui.targets = targetsFrom(state, unit);
  }
  ui.phase = "target";
  if (ui.targets.length) ui.cursor = { x: ui.targets[0].x, y: ui.targets[0].y };
  syncPhase();
  refresh();
}

function resolveHeroAction(target) {
  const unit = activeUnit(state);
  if (ui.healing) {
    mend(state, unit, target);
    unit.cooldown = unit.ability.cooldown;
    beep(880, 0.14, "sine", 0.06);
  } else if (ui.mode === "ability" && unit.cls === "mage") {
    cinderburst(state, unit, target.x, target.y);
    unit.cooldown = unit.ability.cooldown;
    beep(140, 0.25, "sawtooth", 0.07);
  } else {
    const result = strike(state, unit, target, ui.mode);
    if (ui.mode === "ability") unit.cooldown = unit.ability.cooldown;
    beep(result === "miss" ? 220 : 440, 0.1, "square", 0.04);
  }
  ui.targets = [];
  refresh();
  setTimeout(finishTurn, 620);
  ui.phase = "resolving";
  syncPhase();
}

function runEnemyTurn() {
  const foe = activeUnit(state);
  if (!foe || foe.side !== "foe") return;
  const plan = planEnemyTurn(state, foe);
  moveUnit(foe, plan.destination, plan.reachable, () => {
    const target = plan.target && plan.target.alive
      ? targetsFrom(state, foe).find((t) => t.id === plan.target.id)
      : targetsFrom(state, foe)[0];
    if (target) {
      strike(state, foe, target, plan.mode);
      if (plan.mode === "ability") foe.cooldown = foe.ability.cooldown;
      beep(300, 0.1, "square", 0.035);
      refresh();
      setTimeout(finishTurn, 680);
    } else {
      log(state, `${foe.name} advances and waits.`);
      refresh();
      setTimeout(finishTurn, 380);
    }
  });
  refresh();
}

function showEnd() {
  ui.phase = "over";
  syncPhase();
  const won = state.winner === "hero";
  el("bannerTitle").textContent = won ? "VICTORY!" : "DEFEAT";
  el("bannerText").textContent =
    `${state.reason} Rounds fought: ${state.round}. Damage dealt ${state.stats.dealt}, ` +
    `taken ${state.stats.taken}, foes felled ${state.stats.kos}, healing done ${state.stats.heals}.`;
  el("bannerButton").textContent = "Play again (R)";
  el("banner").classList.add("show");
  beep(won ? 784 : 196, 0.35, "triangle", 0.07);
  refresh();
}

function restart() {
  state = newGame((Math.random() * 1e9) >>> 0);
  ui = freshUi();
  animating = null;
  el("banner").classList.remove("show");
  startBattle();
}

// ---------- sidebar ----------

function refresh() {
  el("objective").textContent = "Objective: " + OBJECTIVE;
  el("roundTitle").textContent = `Turn order — round ${state.round} of 18`;
  const order = el("turnOrder");
  order.innerHTML = "";
  state.queue.forEach((id, i) => {
    const u = state.units.find((x) => x.id === id);
    const chip = document.createElement("span");
    chip.className = "chip " + u.side + (i === state.turnIndex ? " now" : i < state.turnIndex ? " done" : "") + (u.alive ? "" : " dead");
    chip.textContent = `${u.name} · ${u.alive ? u.hp : "KO"}`;
    chip.title = `${u.label}, speed ${u.spd}`;
    order.appendChild(chip);
  });
  const active = activeUnit(state);
  const inspected = unitAt(state, ui.cursor.x, ui.cursor.y) || active;
  const prompt = el("prompt");
  if (ui.phase === "title") prompt.textContent = "Press Begin, or hit Enter.";
  else if (ui.phase === "move" && active) prompt.textContent = `${active.name}'s turn — click a blue tile to move (or stay and act).`;
  else if (ui.phase === "action" && active) prompt.textContent = `${active.name} — choose an action.`;
  else if (ui.phase === "target") prompt.textContent = ui.healing ? "Choose an ally to mend." : "Choose a target — forecast below.";
  else if (ui.phase === "ability-target") prompt.textContent = "Choose a tile to detonate (blast hits it and neighbours).";
  else if (ui.phase === "enemy" && active) prompt.textContent = `${active.name} (enemy) is acting…`;
  else if (ui.phase === "over") prompt.textContent = state.winner === "hero" ? "The keep is yours." : "The company has fallen.";
  else prompt.textContent = "…";

  const actions = el("actions");
  actions.innerHTML = "";
  const addButton = (label, fn, enabled = true, ghost = false) => {
    const b = document.createElement("button");
    b.textContent = label; b.disabled = !enabled;
    if (ghost) b.className = "ghost";
    b.onclick = fn;
    actions.appendChild(b);
    return b;
  };
  if (ui.phase === "move" && active) {
    addButton("Stay & act", () => openActionMenu(active));
    addButton("Wait", () => { log(state, `${active.name} waits.`); finishTurn(); }, true, true);
  } else if (ui.phase === "action" && active) {
    const foes = targetsFrom(state, active);
    addButton(`⚔ Attack${foes.length ? "" : " (none in range)"}`, () => chooseTargets(active, "attack"), foes.length > 0);
    const cd = active.cooldown;
    addButton(`✦ ${active.ability.name}${cd ? ` (${cd})` : ""}`, () => chooseTargets(active, "ability"), cd === 0);
    addButton("Wait", () => { log(state, `${active.name} waits.`); finishTurn(); }, true, true);
    addButton("↩ Undo move", undoMove, true, true);
  } else if (ui.phase === "target" || ui.phase === "ability-target") {
    addButton("↩ Back", () => openActionMenu(active), true, true);
  }
  addButton(ui.showThreat ? "Hide threat (T)" : "Enemy threat (T)", toggleThreat, true, true);
  addButton("Restart (R)", restart, true, true);

  if (inspected) {
    const terr = terrainAt(inspected.x, inspected.y);
    el("unitCard").innerHTML =
      `<span class="name" style="color:${inspected.side === "hero" ? "#9ec5ff" : "#ffb59e"}">${inspected.name}</span> ` +
      `— ${inspected.label} (${inspected.side === "hero" ? "hero" : "enemy"})` +
      `<div class="stats"><span>HP <b>${inspected.hp}/${inspected.maxHp}</b></span>` +
      `<span>ATK ${inspected.atk}${inspected.withered ? " (−3 withered)" : ""}</span>` +
      `<span>DEF ${inspected.def}</span><span>SPD ${inspected.spd}</span>` +
      `<span>MOV ${inspected.mov}</span><span>RANGE ${inspected.range[0]}–${inspected.range[1]}</span></div>` +
      `<div class="ability">✦ ${inspected.ability.name}: ${inspected.ability.desc}` +
      `${inspected.cooldown ? ` (ready in ${inspected.cooldown})` : ""}</div>`;
    el("terrainLine").textContent =
      `Standing on ${terr.name}: +${terr.def} defence, +${terr.avoid}% avoidance` +
      `${terr.heal ? `, heals ${terr.heal}/round` : ""}${terr.rangeBonus ? ", +1 range for bow/magic" : ""}.`;
  }
  updateForecast();
  el("log").innerHTML = state.log.slice(0, 9)
    .map((entry) => `<div class="${entry.kind}">[R${entry.round}] ${entry.text}</div>`).join("");
}

function updateForecast() {
  const box = el("forecast");
  const active = activeUnit(state);
  if ((ui.phase === "target" || ui.phase === "ability-target") && active) {
    const target = unitAt(state, ui.cursor.x, ui.cursor.y);
    if (target && ui.targets.includes(target)) {
      if (ui.healing) {
        box.innerHTML = `<span class="big">Mend ${target.name}</span> — restore ` +
          `${Math.min(12, target.maxHp - target.hp)} HP (${target.hp} → ${Math.min(target.maxHp, target.hp + 12)}). Click to confirm.`;
        return;
      }
      if (ui.mode === "ability" && active.cls === "mage") {
        const caught = state.units.filter((u) => u.alive && u !== active &&
          Math.abs(u.x - target.x) + Math.abs(u.y - target.y) <= 1);
        box.innerHTML = `<span class="big">Cinderburst</span> — 6 fire damage to ` +
          `${caught.map((u) => u.name).join(", ") || "nobody"} (allies included!). Click to detonate.`;
        return;
      }
      const f = forecast(state, active, target, ui.mode);
      box.innerHTML =
        `<span class="big">${active.name} → ${target.name}: ${f.damage} damage</span> · ${f.hit}% hit · ${f.crit}% crit` +
        (f.kills ? ` · <span class="kill">LETHAL</span>` : ` · foe left at ${target.hp - f.damage} HP`) +
        `<br>${target.name} stands on ${f.terrain}.` +
        (f.counter
          ? ` <span class="counter">Counterattack: ${f.counter.damage} damage at ${f.counter.hit}%.</span>`
          : " No counterattack possible.") +
        `<br>Click to confirm, Esc to go back.`;
      return;
    }
    box.textContent = "Hover a highlighted target to preview the blow.";
    return;
  }
  const hovered = unitAt(state, ui.cursor.x, ui.cursor.y);
  if (hovered && active && hovered.side !== active.side && active.side === "hero") {
    const f = forecast(state, active, hovered);
    box.innerHTML = `If ${active.name} could strike ${hovered.name} now: <b>${f.damage} damage</b>, ${f.hit}% hit` +
      (f.counter ? `, counter ${f.counter.damage} at ${f.counter.hit}%.` : ", no counter.");
    return;
  }
  box.textContent = "Hover a foe while targeting to preview damage, hit chance, and the counterattack.";
}

function undoMove() {
  const active = activeUnit(state);
  if (!active || !ui.origin) return;
  active.x = ui.origin.x; active.y = ui.origin.y;
  active.px = active.x; active.py = active.y;
  active.movedTiles = 0;
  state.reachable = reachableTiles(state, active);
  ui.phase = "move";
  ui.cursor = { ...ui.origin };
  syncPhase();
  refresh();
}

function toggleThreat() {
  ui.showThreat = !ui.showThreat;
  ui.threatTiles = ui.showThreat ? heroThreatTiles(state) : null;
  refresh();
}

// ---------- input ----------

function tileFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((event.clientX - rect.left) / TILE);
  const y = Math.floor((event.clientY - rect.top) / TILE);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

function confirmTile(tile) {
  const active = activeUnit(state);
  if (!active || animating) return;
  if (ui.phase === "move") {
    const dest = state.reachable.get(tile.x + "," + tile.y);
    if (dest) {
      beep(520, 0.06);
      moveUnit(active, dest, state.reachable, () => openActionMenu(active));
      ui.phase = "resolving"; syncPhase(); refresh();
    }
  } else if (ui.phase === "target" || ui.phase === "ability-target") {
    const target = unitAt(state, tile.x, tile.y);
    if (target && ui.targets.includes(target)) resolveHeroAction(target);
  }
}

canvas.addEventListener("mousemove", (event) => {
  const tile = tileFromEvent(event);
  if (!tile) return;
  if (tile.x !== ui.cursor.x || tile.y !== ui.cursor.y) {
    ui.cursor = tile;
    if (ui.phase === "move") {
      state.pathPreview = state.reachable.has(tile.x + "," + tile.y)
        ? pathTo(state.reachable, tile.x, tile.y) : [];
    }
    refresh();
  }
});
canvas.addEventListener("click", (event) => {
  const tile = tileFromEvent(event);
  if (tile) { ui.cursor = tile; confirmTile(tile); }
});

window.addEventListener("keydown", (event) => {
  const k = event.key.toLowerCase();
  if (ui.phase === "title" && (k === "enter" || k === " ")) { startBattle(); return; }
  if (k === "r") { restart(); return; }
  if (k === "t") { toggleThreat(); return; }
  const dirs = { arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
    arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1] };
  if (dirs[k]) {
    event.preventDefault();
    ui.cursor.x = Math.max(0, Math.min(COLS - 1, ui.cursor.x + dirs[k][0]));
    ui.cursor.y = Math.max(0, Math.min(ROWS - 1, ui.cursor.y + dirs[k][1]));
    if (ui.phase === "move") {
      state.pathPreview = state.reachable.has(ui.cursor.x + "," + ui.cursor.y)
        ? pathTo(state.reachable, ui.cursor.x, ui.cursor.y) : [];
    }
    refresh();
  } else if (k === "enter") {
    confirmTile(ui.cursor);
  } else if (k === "escape") {
    const active = activeUnit(state);
    if (ui.phase === "target" || ui.phase === "ability-target") openActionMenu(active);
    else if (ui.phase === "action") undoMove();
  } else if (k === "1" && ui.phase === "action") {
    const active = activeUnit(state);
    if (targetsFrom(state, active).length) chooseTargets(active, "attack");
  } else if (k === "2" && ui.phase === "action") {
    const active = activeUnit(state);
    if (active.cooldown === 0) chooseTargets(active, "ability");
  } else if (k === " " && (ui.phase === "move" || ui.phase === "action")) {
    event.preventDefault();
    const active = activeUnit(state);
    log(state, `${active.name} waits.`);
    finishTurn();
  }
});

el("bannerButton").onclick = () => {
  if (ui.phase === "over") restart();
  else startBattle();
};

// ---------- staged scenes for screenshots (also a demo mode) ----------
// #shot=move | forecast | midbattle | victory renders a real mid-game
// position through the same code paths a player reaches.

function stageScene(name) {
  const byName = (n) => state.units.find((u) => u.name === n);
  const place = (n, x, y, hp) => {
    const u = byName(n); u.x = x; u.y = y; u.px = x; u.py = y;
    if (hp) u.hp = hp;
    return u;
  };
  el("banner").classList.remove("show");
  if (name === "move") {
    place("Sella", 4, 4); place("Bram", 4, 2); place("Wren", 3, 1);
    place("Odile", 3, 5); place("Piotr", 2, 6);
    state.round = 3;
    state.queue = state.units.filter((u) => u.alive)
      .sort((a, b) => b.spd - a.spd || a.id - b.id).map((u) => u.id);
    state.turnIndex = state.queue.indexOf(byName("Sella").id);
    beginTurn(byName("Sella"));
    ui.cursor = { x: 6, y: 3 };
    state.pathPreview = pathTo(state.reachable, 6, 3);
    log(state, "Sella eyes the bridge — Nix waits in the pines beyond.");
    refresh();
  } else if (name === "forecast") {
    place("Wren", 5, 1); place("Bram", 6, 2, 22); place("Sella", 7, 4, 17);
    place("Odile", 4, 5); place("Piotr", 4, 3);
    place("Nix", 8, 1, 13); place("Ghor", 8, 3, 26);
    state.round = 5;
    state.queue = state.units.filter((u) => u.alive)
      .sort((a, b) => b.spd - a.spd || a.id - b.id).map((u) => u.id);
    state.turnIndex = state.queue.indexOf(byName("Wren").id);
    const wren = byName("Wren");
    ui.origin = { x: wren.x, y: wren.y };
    chooseTargets(wren, "attack");
    ui.cursor = { x: 8, y: 1 };
    log(state, "Wren draws on Nix in the pinewood — cover will tell.");
    refresh();
  } else if (name === "midbattle") {
    place("Bram", 7, 3, 19); place("Sella", 7, 5, 14); place("Wren", 5, 1, 20);
    place("Odile", 7, 4, 11); place("Piotr", 5, 3, 21);
    place("Ghor", 8, 3, 15); place("Nix", 7, 1, 8); place("Morvain", 9, 4, 19);
    place("Yara", 8, 6, 21); place("Tulk", 9, 6, 30);
    byName("Vess").hp = 31;
    state.round = 8;
    state.stats = { dealt: 96, taken: 54, kos: 0, heals: 12 };
    state.queue = state.units.filter((u) => u.alive)
      .sort((a, b) => b.spd - a.spd || a.id - b.id).map((u) => u.id);
    state.turnIndex = state.queue.indexOf(byName("Odile").id);
    const odile = byName("Odile");
    ui.origin = { x: odile.x, y: odile.y };
    chooseTargets(odile, "ability");
    ui.cursor = { x: 8, y: 3 };
    log(state, "Odile's cinderburst could catch Ghor and Bram both…");
    log(state, "Bram hits Ghor for 7.", "good");
    log(state, "Morvain withers Sella — attack down.", "bad");
    refresh();
  } else if (name === "victory") {
    for (const u of state.units) if (u.side === "foe") { u.alive = false; u.hp = 0; }
    place("Bram", 9, 2, 16); place("Sella", 8, 3, 12); place("Wren", 7, 1, 20);
    place("Odile", 7, 4, 9); place("Piotr", 7, 3, 18);
    state.round = 11;
    state.stats = { dealt: 214, taken: 88, kos: 6, heals: 24 };
    checkEnd(state);
    showEnd();
  }
}

// ---------- main loop ----------

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (animating) {
    const { unit, path } = animating;
    animating.t += dt * 5.2;
    const from = path[animating.step - 1], to = path[animating.step];
    const t = Math.min(1, animating.t);
    unit.px = from.x + (to.x - from.x) * t;
    unit.py = from.y + (to.y - from.y) * t;
    if (t >= 1) {
      animating.step++; animating.t = 0;
      if (animating.step >= path.length) {
        unit.px = unit.x; unit.py = unit.y;
        const then = animating.then;
        animating = null;
        then();
      }
    }
  }
  if (ui.phase === "enemy" && !animating && now >= enemyTimer) {
    ui.phase = "resolving"; syncPhase();
    runEnemyTurn();
  }
  for (const u of state.units) {
    u.flash = Math.max(0, u.flash - dt * 2.4);
    u.shake = Math.max(0, u.shake - dt * 2.2);
  }
  state.floaters = state.floaters.filter((f) => (f.t += dt) < 1.25);
  state.particles = state.particles.filter((p) => {
    p.t += dt * 1.6; p.x += p.vx * dt * 2.2; p.y += p.vy * dt * 2.2; p.vy += dt * 1.8;
    return p.t < 1;
  });
  drawBoard(ctx, state, ui);
  requestAnimationFrame(frame);
}

// ---------- boot ----------

el("objective").textContent = "Objective: " + OBJECTIVE;
el("bannerText").textContent =
  "Five heroes, one river, and Warlord Vess holding the Ember Keep. Units act in speed order — " +
  "plan around the ribbon, use pinewood cover and high rock, preview every blow, and rout the " +
  "garrison before round 18 ends.";
const shot = new URLSearchParams(location.hash.slice(1)).get("shot");
if (shot) {
  stageScene(shot);
} else {
  el("banner").classList.add("show");
  ui.phase = "title";
  syncPhase();
  refresh();
}
requestAnimationFrame(frame);
