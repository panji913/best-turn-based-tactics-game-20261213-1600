// Movement, combat forecast, and resolution.
// The forecast the player sees is computed by the same function that
// resolves the blow, so the preview never lies about damage or odds.

import { COLS, ROWS, ROUND_LIMIT } from "./config.js";
import { activeUnit, addFloater, buildQueue, burst, living, log, rand, terrainAt, unitAt } from "./state.js";

export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
const key = (x, y) => x + "," + y;

// Dijkstra over terrain costs. Foes block passage; allies can be passed
// through but not stopped on. Returns Map key -> {x,y,cost,from}.
export function reachableTiles(state, unit) {
  const seen = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, from: null }]]);
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const terr = terrainAt(x, y);
      if (terr.blocked) continue;
      const occupant = unitAt(state, x, y);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + terr.cost;
      if (cost > unit.mov) continue;
      const old = seen.get(key(x, y));
      if (!old || cost < old.cost) {
        seen.set(key(x, y), { x, y, cost, from: key(cur.x, cur.y) });
        frontier.push({ x, y, cost });
      }
    }
  }
  for (const [k, tile] of seen) {
    const occupant = unitAt(state, tile.x, tile.y);
    if (occupant && occupant !== unit) seen.delete(k);
  }
  return seen;
}

export function pathTo(reachable, x, y) {
  const path = [];
  let node = reachable.get(key(x, y));
  while (node) {
    path.unshift({ x: node.x, y: node.y });
    node = node.from ? reachable.get(node.from) : null;
  }
  return path;
}

export function effectiveRange(state, unit) {
  const bonus = terrainAt(unit.x, unit.y).rangeBonus && unit.range[1] > 1 ? 1 : 0;
  return [unit.range[0], unit.range[1] + bonus];
}

export function targetsFrom(state, unit, x = unit.x, y = unit.y, side = null) {
  const [lo, hi] = effectiveRange(state, { ...unit, x, y });
  const want = side || (unit.side === "hero" ? "foe" : "hero");
  return state.units.filter((u) => {
    if (!u.alive || u.side !== want) return false;
    const d = Math.abs(u.x - x) + Math.abs(u.y - y);
    return d >= lo && d <= hi;
  });
}

function auraPenalty(state, attacker) {
  const vess = state.units.find((u) => u.alive && u.cls === "warlord");
  if (!vess || attacker.side !== "hero") return 0;
  return dist(attacker, vess) <= 1 ? 2 : 0;
}

function flankBonus(state, attacker, defender) {
  if (attacker.cls !== "skirmisher") return 0;
  const allyBeside = state.units.some((u) =>
    u.alive && u !== attacker && u.side === attacker.side && dist(u, defender) === 1);
  return allyBeside ? 4 : 0;
}

// mode: "attack" | "ability" — ability meaning depends on the class.
export function forecast(state, attacker, defender, mode = "attack") {
  const terr = terrainAt(defender.x, defender.y);
  const piercing = mode === "ability" && attacker.cls === "archer";
  let atk = attacker.atk - (attacker.withered > 0 ? 3 : 0) - auraPenalty(state, attacker);
  let hit = 92 - (piercing ? 0 : terr.avoid) - Math.max(0, defender.spd - attacker.spd) * 3;
  if (mode === "ability") {
    if (attacker.cls === "knight") atk = Math.round(atk * 0.7);
    if (attacker.cls === "lancer" && attacker.movedTiles >= 3) atk += 5;
    if (attacker.cls === "brute") { atk += 4; hit -= 20; }
    if (attacker.cls === "skirmisher") atk += flankBonus(state, attacker, defender);
  }
  const damage = Math.max(1, atk - defender.def - (piercing ? 0 : terr.def));
  hit = Math.max(35, Math.min(100, hit));
  const crit = 5 + Math.max(0, attacker.spd - defender.spd) * 2;
  // Counterattack forecast, only if the defender survives and can reach back.
  let counter = null;
  const [lo, hi] = effectiveRange(state, defender);
  const d = dist(attacker, defender);
  if (damage < defender.hp && d >= lo && d <= hi && defender.cls !== "cleric") {
    const cTerr = terrainAt(attacker.x, attacker.y);
    counter = {
      damage: Math.max(1, defender.atk - attacker.def - cTerr.def),
      hit: Math.max(35, Math.min(100, 88 - cTerr.avoid)),
    };
  }
  return { damage, hit, crit, counter, kills: damage >= defender.hp, terrain: terr.name };
}

function applyDamage(state, source, target, amount, label) {
  target.hp -= amount;
  target.flash = 1; target.shake = 1;
  addFloater(state, target.x, target.y, `-${amount}`, "#ffd166");
  burst(state, target.x, target.y, target.side === "hero" ? "#ff8a7a" : "#ffe08a", 12);
  if (source && source.side === "hero") state.stats.dealt += amount;
  if (target.side === "hero") state.stats.taken += amount;
  if (target.hp <= 0) {
    target.hp = 0; target.alive = false;
    addFloater(state, target.x, target.y, "KO!", "#ffffff");
    burst(state, target.x, target.y, "#ffffff", 22);
    log(state, `${target.name} falls${label ? " to " + label : ""}.`, target.side === "hero" ? "bad" : "good");
    if (source && source.side === "hero") state.stats.kos++;
  }
}

// Resolve one strike. Returns a short narration for the log.
export function strike(state, attacker, defender, mode = "attack") {
  const f = forecast(state, attacker, defender, mode);
  const roll = rand(state) * 100;
  if (roll > f.hit) {
    addFloater(state, defender.x, defender.y, "MISS", "#cfd8dc");
    log(state, `${attacker.name} misses ${defender.name} — ${f.terrain} cover (${f.hit}% to hit).`);
    return "miss";
  }
  const crit = rand(state) * 100 < f.crit;
  const dmg = crit ? Math.round(f.damage * 1.5) : f.damage;
  if (crit) addFloater(state, defender.x, defender.y, "CRIT!", "#ff5252");
  log(state, `${attacker.name} hits ${defender.name} for ${dmg}${crit ? " (critical)" : ""}.`,
    attacker.side === "hero" ? "good" : "bad");
  applyDamage(state, attacker, defender, dmg, attacker.name);
  if (mode === "ability" && defender.alive) {
    if (attacker.cls === "knight") {
      defender.stunned = true;
      addFloater(state, defender.x, defender.y, "STUNNED", "#b39ddb");
      log(state, `${defender.name} is stunned and will skip a turn.`, "good");
    }
    if (attacker.cls === "hexer") {
      defender.withered = 2;
      addFloater(state, defender.x, defender.y, "WITHERED", "#ce93d8");
    }
  }
  // Counterattack.
  if (defender.alive && f.counter && mode !== "ability") {
    if (rand(state) * 100 <= f.counter.hit) {
      log(state, `${defender.name} counterattacks ${attacker.name} for ${f.counter.damage}.`);
      applyDamage(state, defender, attacker, f.counter.damage, defender.name);
    } else {
      addFloater(state, attacker.x, attacker.y, "MISS", "#cfd8dc");
      log(state, `${defender.name}'s counterattack misses.`);
    }
  }
  return crit ? "crit" : "hit";
}

export function cinderburst(state, mage, tx, ty) {
  burst(state, tx, ty, "#ff7043", 30);
  addFloater(state, tx, ty, "CINDERBURST", "#ffab91");
  log(state, `${mage.name} detonates a cinderburst at (${tx + 1},${ty + 1}).`, mage.side === "hero" ? "good" : "bad");
  for (const u of state.units) {
    if (!u.alive || u === mage) continue;
    if (Math.abs(u.x - tx) + Math.abs(u.y - ty) <= 1) applyDamage(state, mage, u, 6, "the blast");
  }
}

export function mend(state, cleric, ally) {
  const amount = Math.min(12, ally.maxHp - ally.hp);
  ally.hp += amount;
  addFloater(state, ally.x, ally.y, `+${amount}`, "#8be08b");
  burst(state, ally.x, ally.y, "#8be08b", 12);
  log(state, `${cleric.name} mends ${ally.name} for ${amount} HP.`, "good");
  if (cleric.side === "hero") state.stats.heals += amount;
}

export function checkEnd(state) {
  if (!living(state, "foe").length) {
    state.winner = "hero";
    state.reason = "The garrison is routed and the Ember Keep is yours.";
  } else if (!living(state, "hero").length) {
    state.winner = "foe";
    state.reason = "Your company has fallen before the keep.";
  } else if (state.round > ROUND_LIMIT) {
    state.winner = "foe";
    state.reason = `Round ${ROUND_LIMIT} ended with Vess still holding the keep.`;
  }
  if (state.winner) state.phase = "over";
  return Boolean(state.winner);
}

// Advance to the next living unit, handling round rollover, terrain
// healing, cooldowns, wither and stun. Returns the unit to act, or
// null when the battle ended. Stunned units are skipped inside here.
export function advanceTurn(state) {
  for (let guard = 0; guard < 64; guard++) {
    if (checkEnd(state)) return null;
    state.turnIndex++;
    if (state.turnIndex >= state.queue.length) {
      state.round++;
      if (checkEnd(state)) return null;
      buildQueue(state);
      log(state, `— Round ${state.round} —`);
    }
    const unit = activeUnit(state);
    if (!unit) continue;
    unit.movedTiles = 0;
    if (unit.cooldown > 0) unit.cooldown--;
    if (unit.withered > 0) unit.withered--;
    const terr = terrainAt(unit.x, unit.y);
    if (terr.heal && unit.hp < unit.maxHp) {
      const healed = Math.min(terr.heal, unit.maxHp - unit.hp);
      unit.hp += healed;
      addFloater(state, unit.x, unit.y, `+${healed} keep`, "#8be08b");
    }
    if (unit.stunned) {
      unit.stunned = false;
      addFloater(state, unit.x, unit.y, "STUNNED — skips", "#b39ddb");
      log(state, `${unit.name} is stunned and loses the turn.`);
      continue;
    }
    return unit;
  }
  return null;
}
