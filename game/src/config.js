// Emberfall Tactics — static data: terrain, unit classes, and the one map.
// Everything balance-related lives here so rules.js stays pure logic.

export const COLS = 11;
export const ROWS = 8;
export const TILE = 72;

export const TERRAIN = {
  ".": { name: "Meadow", cost: 1, def: 0, avoid: 0, color: "#7fae56", dark: "#719c4c" },
  F: { name: "Pinewood", cost: 2, def: 1, avoid: 20, color: "#3e6b3a", dark: "#355e32" },
  H: { name: "High rock", cost: 2, def: 1, avoid: 10, color: "#9a8a68", dark: "#8a7a5a", rangeBonus: 1 },
  "~": { name: "River", cost: 99, def: 0, avoid: 0, color: "#3f7fae", dark: "#37739e", blocked: true },
  B: { name: "Old bridge", cost: 1, def: 0, avoid: 0, color: "#a07a4e", dark: "#8f6c44" },
  C: { name: "Ember keep", cost: 1, def: 2, avoid: 15, color: "#8d8578", dark: "#7c7568", heal: 4 },
  R: { name: "Ruins", cost: 1, def: 1, avoid: 15, color: "#8f9078", dark: "#7e7f68" },
};

// One hand-built map: a river split by a bridge, woods on both banks,
// high rocks for archers, and the keep the enemy holds in the east.
export const MAP = [
  "..FF..~..HH",
  ".F....~.F..",
  "...RR.BB.C.",
  ".H....~..F.",
  "....FF~.R..",
  "..F...~...C",
  ".RR...~.FF.",
  "....H.~....",
];

export const CLASSES = {
  knight: { label: "Knight", glyph: "K", hp: 34, atk: 11, def: 5, spd: 5, mov: 4, range: [1, 1],
    ability: { name: "Shield Bash", desc: "Strike for 70% damage and stun: the foe skips its next turn.", cooldown: 3 } },
  lancer: { label: "Lancer", glyph: "L", hp: 27, atk: 12, def: 3, spd: 8, mov: 6, range: [1, 1],
    ability: { name: "Ember Charge", desc: "+5 damage if you moved 3+ tiles this turn.", cooldown: 2 } },
  archer: { label: "Archer", glyph: "A", hp: 22, atk: 10, def: 2, spd: 7, mov: 5, range: [2, 3],
    ability: { name: "Piercing Shot", desc: "Ignore terrain defence and avoidance.", cooldown: 3 } },
  mage: { label: "Pyromancer", glyph: "M", hp: 20, atk: 13, def: 1, spd: 6, mov: 4, range: [1, 2],
    ability: { name: "Cinderburst", desc: "Blast a tile: every unit beside it takes 6 fire damage.", cooldown: 3 } },
  cleric: { label: "Cleric", glyph: "C", hp: 24, atk: 8, def: 2, spd: 6, mov: 5, range: [1, 2],
    ability: { name: "Mend", desc: "Heal an ally in range 2 for 12 HP instead of attacking.", cooldown: 2 } },
  brute: { label: "Brute", glyph: "B", hp: 32, atk: 10, def: 4, spd: 4, mov: 4, range: [1, 1],
    ability: { name: "Crushing Blow", desc: "+4 damage, -20 hit.", cooldown: 3 } },
  skirmisher: { label: "Skirmisher", glyph: "S", hp: 21, atk: 9, def: 2, spd: 9, mov: 6, range: [1, 1],
    ability: { name: "Flank", desc: "+4 damage when an ally stands beside the target.", cooldown: 2 } },
  hexer: { label: "Hexer", glyph: "X", hp: 19, atk: 10, def: 1, spd: 6, mov: 4, range: [1, 2],
    ability: { name: "Wither", desc: "Damage and -3 attack for 2 rounds.", cooldown: 3 } },
  warlord: { label: "Warlord Vess", glyph: "V", hp: 38, atk: 12, def: 5, spd: 6, mov: 5, range: [1, 1],
    ability: { name: "Dread Aura", desc: "Adjacent heroes deal -2 damage.", cooldown: 0 } },
};

// name, class, side, x, y
export const ROSTER = [
  ["Bram", "knight", "hero", 1, 3],
  ["Sella", "lancer", "hero", 1, 5],
  ["Wren", "archer", "hero", 0, 2],
  ["Odile", "mage", "hero", 0, 4],
  ["Piotr", "cleric", "hero", 0, 6],
  ["Ghor", "brute", "foe", 8, 3],
  ["Nix", "skirmisher", "foe", 7, 1],
  ["Yara", "skirmisher", "foe", 7, 6],
  ["Morvain", "hexer", "foe", 9, 4],
  ["Vess", "warlord", "foe", 10, 2],
  ["Tulk", "brute", "foe", 9, 6],
];

export const OBJECTIVE = "Cross the river, defeat Warlord Vess, and rout the Ember Keep garrison before round 18 ends.";
export const ROUND_LIMIT = 18;
