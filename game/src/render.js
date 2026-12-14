// Canvas rendering: terrain tiles with texture, class silhouettes,
// move/attack overlays that tint rather than hide the board, HP bars,
// floating combat text, and particles.

import { COLS, MAP, ROWS, TILE } from "./config.js";
import { activeUnit, terrainAt } from "./state.js";

const HERO = { body: "#2e6fd8", trim: "#bcd7ff", dark: "#1c4c96" };
const FOE = { body: "#c23b2e", trim: "#ffc4b8", dark: "#7e2018" };

function tileTexture(ctx, x, y, terr) {
  const px = x * TILE, py = y * TILE;
  ctx.fillStyle = (x + y) % 2 ? terr.color : terr.dark;
  ctx.fillRect(px, py, TILE, TILE);
  const code = MAP[y][x];
  ctx.save();
  ctx.translate(px, py);
  if (code === "F") {
    for (const [tx, ty, s] of [[18, 44, 1], [38, 30, 1.25], [54, 48, 0.9]]) {
      ctx.fillStyle = "#5a4030";
      ctx.fillRect(tx - 2, ty + 8 * s, 4, 8);
      ctx.fillStyle = "#24491f";
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(tx, ty - 16 * s + i * 9 * s);
        ctx.lineTo(tx - 11 * s + i * 2, ty + 6 * s + i * 4);
        ctx.lineTo(tx + 11 * s - i * 2, ty + 6 * s + i * 4);
        ctx.closePath(); ctx.fill();
      }
    }
  } else if (code === "H") {
    ctx.fillStyle = "#7d6f52";
    ctx.beginPath();
    ctx.moveTo(8, 58); ctx.lineTo(30, 18); ctx.lineTo(44, 38); ctx.lineTo(54, 24); ctx.lineTo(66, 58);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#e8e2d2";
    ctx.beginPath();
    ctx.moveTo(30, 18); ctx.lineTo(37, 30); ctx.lineTo(29, 33); ctx.lineTo(24, 28);
    ctx.closePath(); ctx.fill();
  } else if (code === "~") {
    ctx.strokeStyle = "rgba(220,240,255,0.55)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      const wy = 18 + i * 18 + ((x * 7 + y * 3) % 5);
      ctx.moveTo(8, wy);
      ctx.quadraticCurveTo(24, wy - 6, 38, wy);
      ctx.quadraticCurveTo(52, wy + 6, 64, wy);
      ctx.stroke();
    }
  } else if (code === "B") {
    ctx.fillStyle = "#8a653f";
    for (let i = 0; i < 5; i++) ctx.fillRect(2, 6 + i * 13, TILE - 4, 9);
    ctx.fillStyle = "#6e4f30";
    ctx.fillRect(4, 0, 6, TILE); ctx.fillRect(TILE - 10, 0, 6, TILE);
  } else if (code === "C") {
    ctx.fillStyle = "#6f675a";
    ctx.fillRect(10, 34, 52, 30);
    ctx.fillRect(14, 16, 14, 24); ctx.fillRect(44, 16, 14, 24);
    ctx.fillStyle = "#575046";
    for (const bx of [14, 44]) for (let i = 0; i < 3; i++) ctx.fillRect(bx + i * 5, 10, 4, 8);
    ctx.fillStyle = "#ff9a3c";
    ctx.beginPath(); ctx.arc(36, 50, 5, 0, 7); ctx.fill();
    ctx.fillStyle = "#ffd166";
    ctx.beginPath(); ctx.arc(36, 50, 2.5, 0, 7); ctx.fill();
  } else if (code === "R") {
    ctx.fillStyle = "#76765f";
    ctx.fillRect(12, 40, 16, 18); ctx.fillRect(38, 30, 12, 28); ctx.fillRect(52, 48, 12, 10);
    ctx.fillStyle = "#8f8f74";
    ctx.fillRect(12, 40, 16, 4); ctx.fillRect(38, 30, 12, 4);
  } else {
    ctx.fillStyle = "rgba(255,255,255,0.10)";
    const gx = 10 + ((x * 13 + y * 7) % 44), gy = 12 + ((x * 5 + y * 17) % 44);
    ctx.fillRect(gx, gy, 3, 7); ctx.fillRect(gx + 6, gy + 3, 3, 6); ctx.fillRect(gx - 6, gy + 4, 3, 5);
  }
  ctx.restore();
  ctx.strokeStyle = "rgba(20,30,16,0.35)";
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

function drawUnitShape(ctx, unit, cx, cy, palette) {
  ctx.fillStyle = palette.body;
  ctx.strokeStyle = palette.dark;
  ctx.lineWidth = 2;
  const s = TILE / 72;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  // Shadow.
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.beginPath(); ctx.ellipse(0, 22, 17, 6, 0, 0, 7); ctx.fill();
  ctx.fillStyle = palette.body;
  const cls = unit.cls;
  if (cls === "knight" || cls === "brute" || cls === "warlord") {
    // Broad shield-body with a crest.
    ctx.beginPath();
    ctx.moveTo(-15, -8); ctx.lineTo(15, -8); ctx.lineTo(13, 14); ctx.lineTo(0, 24); ctx.lineTo(-13, 14);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = palette.trim;
    ctx.fillRect(-2, -24, 4, 14);
    ctx.beginPath(); ctx.arc(0, -14, 8, 0, 7); ctx.fillStyle = "#f2c99a"; ctx.fill(); ctx.stroke();
    if (cls === "warlord") {
      ctx.fillStyle = "#ffd166";
      ctx.beginPath();
      ctx.moveTo(-9, -20); ctx.lineTo(-9, -29); ctx.lineTo(-3, -23); ctx.lineTo(0, -30);
      ctx.lineTo(3, -23); ctx.lineTo(9, -29); ctx.lineTo(9, -20); ctx.closePath(); ctx.fill();
    }
  } else if (cls === "archer" || cls === "skirmisher") {
    ctx.beginPath();
    ctx.moveTo(0, -22); ctx.lineTo(13, 20); ctx.lineTo(-13, 20); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -16, 7, 0, 7); ctx.fillStyle = "#f2c99a"; ctx.fill(); ctx.stroke();
    ctx.strokeStyle = palette.trim; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(14, 0, 15, -1.2, 1.2); ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(19, -14); ctx.lineTo(19, 14); ctx.stroke();
  } else if (cls === "mage" || cls === "hexer" || cls === "cleric") {
    ctx.beginPath();
    ctx.moveTo(-6, -18); ctx.lineTo(6, -18); ctx.lineTo(15, 22); ctx.lineTo(-15, 22);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -15, 7, 0, 7); ctx.fillStyle = "#f2c99a"; ctx.fill(); ctx.stroke();
    ctx.fillStyle = palette.trim;
    ctx.beginPath();
    ctx.moveTo(-11, -19); ctx.lineTo(11, -19); ctx.lineTo(0, -34); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = "#6e4f30"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(15, 20); ctx.lineTo(19, -18); ctx.stroke();
    ctx.fillStyle = cls === "cleric" ? "#8be08b" : "#ff9a3c";
    ctx.beginPath(); ctx.arc(19, -21, 5, 0, 7); ctx.fill();
  } else { // lancer
    ctx.beginPath();
    ctx.moveTo(-11, -6); ctx.lineTo(11, -6); ctx.lineTo(14, 22); ctx.lineTo(-14, 22);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -14, 7.5, 0, 7); ctx.fillStyle = "#f2c99a"; ctx.fill(); ctx.stroke();
    ctx.strokeStyle = palette.trim; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-16, 22); ctx.lineTo(20, -26); ctx.stroke();
    ctx.fillStyle = palette.trim;
    ctx.beginPath(); ctx.moveTo(20, -26); ctx.lineTo(13, -24); ctx.lineTo(19, -17); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

export function drawBoard(ctx, state, ui) {
  ctx.clearRect(0, 0, COLS * TILE, ROWS * TILE);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) tileTexture(ctx, x, y, terrainAt(x, y));
  }
  // Enemy threat overlay (T key).
  if (ui.showThreat && ui.threatTiles) {
    ctx.fillStyle = "rgba(194,59,46,0.20)";
    for (const k of ui.threatTiles) {
      const [x, y] = k.split(",").map(Number);
      if (x >= 0 && y >= 0 && x < COLS && y < ROWS) ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
    }
  }
  // Reachable movement tiles.
  if (ui.phase === "move") {
    for (const tile of state.reachable.values()) {
      ctx.fillStyle = "rgba(90,170,255,0.34)";
      ctx.fillRect(tile.x * TILE + 2, tile.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = "rgba(190,225,255,0.8)";
      ctx.strokeRect(tile.x * TILE + 2.5, tile.y * TILE + 2.5, TILE - 5, TILE - 5);
    }
    if (state.pathPreview.length > 1) {
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 4; ctx.lineJoin = "round";
      ctx.beginPath();
      state.pathPreview.forEach((p, i) => {
        const cx = p.x * TILE + TILE / 2, cy = p.y * TILE + TILE / 2;
        if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
      });
      ctx.stroke();
    }
  }
  // Targetable units get a red (or green, for Mend) ring + range tint.
  if (ui.phase === "target" || ui.phase === "ability-target") {
    for (const t of ui.targets) {
      ctx.fillStyle = ui.healing ? "rgba(110,220,120,0.30)" : "rgba(255,70,50,0.30)";
      ctx.fillRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = ui.healing ? "#8be08b" : "#ff5252"; ctx.lineWidth = 3;
      ctx.strokeRect(t.x * TILE + 3, t.y * TILE + 3, TILE - 6, TILE - 6);
    }
  }
  const active = activeUnit(state);
  // Units, sorted so lower rows overlap naturally.
  const units = [...state.units].filter((u) => u.alive).sort((a, b) => a.py - b.py);
  for (const unit of units) {
    const shakeX = unit.shake > 0 ? Math.sin(unit.shake * 40) * 3 * unit.shake : 0;
    const cx = unit.px * TILE + TILE / 2 + shakeX;
    const cy = unit.py * TILE + TILE / 2;
    if (active && unit.id === active.id && state.phase !== "over") {
      const pulse = 3 + Math.sin(performance.now() / 220) * 2;
      ctx.strokeStyle = unit.side === "hero" ? "#ffe082" : "#ff8a65";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 22, 24 + pulse, 9 + pulse / 2, 0, 0, 7);
      ctx.stroke();
    }
    drawUnitShape(ctx, unit, cx, cy, unit.side === "hero" ? HERO : FOE);
    if (unit.flash > 0) {
      ctx.fillStyle = `rgba(255,255,255,${unit.flash * 0.65})`;
      ctx.beginPath(); ctx.arc(cx, cy, 24, 0, 7); ctx.fill();
    }
    // Name + HP bar.
    ctx.font = "bold 11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    const label = unit.name;
    const w = ctx.measureText(label).width + 8;
    ctx.fillRect(cx - w / 2, cy - 46, w, 14);
    ctx.fillStyle = "#fff";
    ctx.fillText(label, cx, cy - 35);
    const hpW = 44, ratio = unit.hp / unit.maxHp;
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillRect(cx - hpW / 2 - 1, cy + 27, hpW + 2, 7);
    ctx.fillStyle = ratio > 0.5 ? "#69d66f" : ratio > 0.25 ? "#ffd166" : "#ff5252";
    ctx.fillRect(cx - hpW / 2, cy + 28, hpW * ratio, 5);
    ctx.font = "bold 10px system-ui, sans-serif";
    ctx.fillStyle = "#fff";
    ctx.fillText(`${unit.hp}/${unit.maxHp}`, cx, cy + 44);
    if (unit.stunned) {
      ctx.font = "14px system-ui";
      ctx.fillText("✦ stunned", cx, cy - 52);
    }
  }
  // Cursor.
  const cur = ui.cursor;
  ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 3;
  ctx.strokeRect(cur.x * TILE + 1.5, cur.y * TILE + 1.5, TILE - 3, TILE - 3);
  ctx.strokeStyle = "rgba(0,0,0,0.5)"; ctx.lineWidth = 1;
  ctx.strokeRect(cur.x * TILE + 4.5, cur.y * TILE + 4.5, TILE - 9, TILE - 9);
  // Particles and floaters.
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.t);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x * TILE + TILE / 2, p.y * TILE + TILE / 2, p.size, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.font = "bold 17px system-ui, sans-serif";
  ctx.textAlign = "center";
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.max(0, 1 - f.t * 0.8);
    const fx = f.x * TILE + TILE / 2, fy = f.y * TILE + 8 - f.t * 34;
    ctx.lineWidth = 4; ctx.strokeStyle = "rgba(0,0,0,0.7)";
    ctx.strokeText(f.text, fx, fy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, fx, fy);
  }
  ctx.globalAlpha = 1;
}
