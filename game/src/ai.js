// Enemy decision-making. Each foe scores every tile it can reach by the
// best strike available from there, preferring kills, wounded heroes,
// healers, and cover — then walks the chosen path tile by tile.

import { dist, forecast, reachableTiles, targetsFrom } from "./rules.js";
import { living, terrainAt } from "./state.js";

function tileScore(state, foe, tile) {
  const terr = terrainAt(tile.x, tile.y);
  let score = terr.def * 2 + terr.avoid * 0.08;
  if (terr.heal) score += 3;
  const heroes = living(state, "hero");
  const nearest = Math.min(...heroes.map((h) => Math.abs(h.x - tile.x) + Math.abs(h.y - tile.y)));
  score -= nearest * 1.6; // close the distance when nothing is in range
  // Archers and mages are worth hunting; the bridge is worth holding.
  let best = null;
  for (const target of targetsFrom(state, foe, tile.x, tile.y)) {
    const f = forecast(state, { ...foe, x: tile.x, y: tile.y }, target);
    let value = f.damage * (f.hit / 100) * 3;
    if (f.kills) value += 40;
    if (target.cls === "cleric") value += 8;
    if (target.cls === "mage" || target.cls === "archer") value += 5;
    value += (1 - target.hp / target.maxHp) * 10; // finish the wounded
    if (f.counter) value -= f.counter.damage * (f.counter.hit / 100) * 1.4;
    if (foe.hp <= 8 && f.counter && f.counter.damage >= foe.hp) value -= 25;
    if (!best || value > best.value) best = { target, value };
  }
  if (best) score += best.value;
  // Vess guards the keep instead of chasing across the river.
  if (foe.cls === "warlord" && tile.x < 7) score -= 18;
  return { score, target: best ? best.target : null };
}

export function planEnemyTurn(state, foe) {
  const reachable = reachableTiles(state, foe);
  let choice = null;
  for (const tile of reachable.values()) {
    const { score, target } = tileScore(state, foe, tile);
    if (!choice || score > choice.score) choice = { tile, score, target };
  }
  // Use the ability when it clearly pays: hexers wither, brutes crush
  // a target they can finish, skirmishers flank.
  let mode = "attack";
  if (choice.target && foe.cooldown === 0) {
    if (foe.cls === "hexer") mode = "ability";
    if (foe.cls === "brute") {
      const plain = forecast(state, foe, choice.target);
      const crush = forecast(state, foe, choice.target, "ability");
      if (crush.kills && !plain.kills) mode = "ability";
    }
    if (foe.cls === "skirmisher") mode = "ability";
  }
  return { destination: choice.tile, reachable, target: choice.target, mode };
}

export function heroThreatTiles(state) {
  // Tiles any hero could strike next turn — shown with the T key so the
  // player can plan around enemy range the same way.
  const threatened = new Set();
  for (const foe of living(state, "foe")) {
    for (const tile of reachableTiles(state, foe).values()) {
      for (let dx = -3; dx <= 3; dx++) {
        for (let dy = -3; dy <= 3; dy++) {
          const d = Math.abs(dx) + Math.abs(dy);
          if (d >= foe.range[0] && d <= foe.range[1]) threatened.add((tile.x + dx) + "," + (tile.y + dy));
        }
      }
    }
  }
  return threatened;
}

export { dist };
