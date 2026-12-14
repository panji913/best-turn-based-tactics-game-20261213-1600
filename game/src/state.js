// Game state creation and the initiative queue.
// Units act one at a time in speed order; heroes and foes interleave,
// so the turn-order ribbon is a real planning tool, not decoration.

import { CLASSES, MAP, ROSTER, TERRAIN } from "./config.js";

let nextId = 1;

export function makeUnit([name, cls, side, x, y]) {
  const base = CLASSES[cls];
  return {
    id: nextId++, name, cls, side, x, y,
    hp: base.hp, maxHp: base.hp,
    atk: base.atk, def: base.def, spd: base.spd, mov: base.mov,
    range: [...base.range], ability: base.ability, label: base.label, glyph: base.glyph,
    cooldown: 0, stunned: false, withered: 0, movedTiles: 0, alive: true,
    px: x, py: y, flash: 0, shake: 0,
  };
}

export function terrainAt(x, y) {
  return TERRAIN[MAP[y][x]];
}

export function newGame(seed = 20261214) {
  nextId = 1;
  const units = ROSTER.map(makeUnit);
  const state = {
    units, round: 1, queue: [], turnIndex: 0,
    phase: "title", // title | move | action | target | ability-target | enemy | over
    cursor: { x: 1, y: 3 }, hover: null,
    reachable: new Map(), pathPreview: [],
    log: [], floaters: [], particles: [],
    rngState: seed >>> 0, winner: null, reason: "",
    stats: { dealt: 0, taken: 0, kos: 0, heals: 0 },
    message: "",
  };
  buildQueue(state);
  log(state, "The garrison holds the Ember Keep. Cross the bridge, use the pines, break Vess.");
  return state;
}

// Deterministic PRNG so a battle can be replayed from its seed.
export function rand(state) {
  state.rngState = (state.rngState * 1664525 + 1013904223) >>> 0;
  return state.rngState / 4294967296;
}

export function buildQueue(state) {
  state.queue = state.units
    .filter((u) => u.alive)
    .sort((a, b) => b.spd - a.spd || a.id - b.id)
    .map((u) => u.id);
  state.turnIndex = 0;
}

export function activeUnit(state) {
  const id = state.queue[state.turnIndex];
  return state.units.find((u) => u.id === id && u.alive) || null;
}

export function unitAt(state, x, y) {
  return state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

export function living(state, side) {
  return state.units.filter((u) => u.alive && u.side === side);
}

export function log(state, text, kind = "") {
  state.log.unshift({ text, kind, round: state.round });
  if (state.log.length > 40) state.log.pop();
}

export function addFloater(state, x, y, text, color) {
  state.floaters.push({ x, y, text, color, t: 0 });
}

export function burst(state, x, y, color, n = 14) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    state.particles.push({
      x, y, vx: Math.cos(a) * (0.6 + (i % 5) * 0.22), vy: Math.sin(a) * 0.6 - 0.7,
      t: 0, color, size: 2 + (i % 3),
    });
  }
}
