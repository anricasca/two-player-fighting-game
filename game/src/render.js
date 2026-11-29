// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin filled
// with the backdrop colour. The sky and stage are drawn in screen space, never
// inside a camera transform, so no shot ever has a black backdrop.

import { FIELD, FONT, PALETTE } from './config.js';
import { STATE_ATTACK, STATE_BLOCK, STATE_DOWN, STATE_HIT, STATE_JUMP, STATE_KO, STATE_WALK, STATE_WIN } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_FIGHT = 'fight';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_ROUND_END = 'roundEnd';
export const SCREEN_MATCH_END = 'matchEnd';

const EMBER_COUNT = 36;

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const embers = [];
  for (let i = 0; i < EMBER_COUNT; i += 1) {
    embers.push({ x: (i * 137.5) % FIELD.width, y: 120 + ((i * 211) % 480), r: 1.5 + (i % 4), speed: 12 + (i % 5) * 7, drift: (i % 7) - 3 });
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `bold ${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function drawSky(time) {
    const sky = context.createLinearGradient(0, 0, 0, FIELD.groundY);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(0.55, PALETTE.skyMid);
    sky.addColorStop(1, PALETTE.skyLow);
    context.fillStyle = sky;
    context.fillRect(0, 0, FIELD.width, FIELD.groundY + 2);

    // Low ember sun.
    context.fillStyle = PALETTE.sun;
    context.beginPath();
    context.arc(640, 470, 64, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 0.25;
    context.beginPath();
    context.arc(640, 470, 96, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;

    // Distant floating islands, slow parallax drift.
    for (let i = 0; i < 5; i += 1) {
      const ix = ((i * 311 + time * (4 + i * 2)) % 1500) - 110;
      const iy = 150 + i * 62;
      const iw = 150 - i * 14;
      context.fillStyle = PALETTE.island;
      context.beginPath();
      context.moveTo(ix, iy);
      context.lineTo(ix + iw, iy);
      context.lineTo(ix + iw - 34, iy + 34);
      context.lineTo(ix + 34, iy + 34);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.islandTop;
      context.fillRect(ix, iy - 8, iw, 10);
    }

    // Drifting embers.
    for (const e of embers) {
      const y = FIELD.groundY - ((e.y + time * e.speed) % (FIELD.groundY - 80));
      const x = (e.x + Math.sin(time * 0.7 + e.y) * 14 + e.drift * time) % FIELD.width;
      context.globalAlpha = 0.35 + 0.3 * Math.sin(time * 2 + e.x);
      context.fillStyle = PALETTE.ember;
      context.beginPath();
      context.arc(x < 0 ? x + FIELD.width : x, y, e.r, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawStage() {
    // Stone platform with glowing lava cracks.
    context.fillStyle = PALETTE.platform;
    context.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    context.fillStyle = PALETTE.platformTop;
    context.fillRect(0, FIELD.groundY, FIELD.width, 10);
    context.strokeStyle = PALETTE.lava;
    context.lineWidth = 3;
    context.globalAlpha = 0.85;
    const cracks = [[180, 640, 260, 690], [520, 636, 600, 700], [880, 642, 960, 694], [1120, 638, 1180, 688]];
    for (const [x1, y1, x2, y2] of cracks) {
      context.beginPath();
      context.moveTo(x1, y1);
      context.lineTo((x1 + x2) / 2, y1 + 14);
      context.lineTo(x2, y2);
      context.stroke();
    }
    context.globalAlpha = 1;
    context.fillStyle = PALETTE.lavaGlow;
    for (const [x1, y1] of [[180, 640], [520, 636], [880, 642], [1120, 638]]) {
      context.beginPath();
      context.arc(x1, y1, 4, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawFighter(f, time) {
    const tune = f.tune;
    const isPyra = f.kind === 'pyra';
    const main = isPyra ? PALETTE.pyra : PALETTE.volt;
    const dark = isPyra ? PALETTE.pyraDark : PALETTE.voltDark;
    const trim = isPyra ? PALETTE.pyraTrim : PALETTE.voltTrim;
    const skin = isPyra ? PALETTE.pyraSkin : PALETTE.voltSkin;
    const dir = f.facing;
    const cx = f.x + f.width / 2;
    const ground = FIELD.groundY;
    const h = f.height;

    context.save();
    if (f.state === STATE_KO || f.state === STATE_DOWN) {
      // Lying flat on the platform.
      context.translate(cx, ground);
      context.rotate(dir * 0.06);
      context.translate(-cx, -ground);
      context.globalAlpha = f.state === STATE_KO ? 0.9 : 1;
    }
    if (f.hurtFlash > 0 && Math.floor(f.hurtFlash * 20) % 2 === 0) {
      context.globalAlpha = 0.55;
    }

    const bob = f.state === STATE_WALK ? Math.sin(f.walkPhase) * 3 : Math.sin(time * 2 + f.index * 2) * 2;
    const top = f.y + bob * 0.2;
    const bodyTop = top + 34;
    const bodyH = h - 34 - 8;
    const hipY = top + 34 + bodyH * 0.55;

    // Shadow.
    context.fillStyle = 'rgba(0,0,0,0.35)';
    context.beginPath();
    context.ellipse(cx, ground + 6, 46, 8, 0, 0, Math.PI * 2);
    context.fill();

    if (f.state === STATE_KO || f.state === STATE_DOWN) {
      // Fallen body: horizontal bar with head at the facing side.
      const ly = ground - 18;
      context.fillStyle = dark;
      context.fillRect(f.x - 10, ly, f.width + 34, 26);
      context.fillStyle = main;
      context.fillRect(f.x - 10, ly, f.width + 34, 12);
      context.fillStyle = skin;
      context.beginPath();
      context.arc(f.x + (dir > 0 ? f.width + 26 : -8), ly + 10, 13, 0, Math.PI * 2);
      context.fill();
      if (isPyra) {
        context.strokeStyle = trim;
        context.lineWidth = 4;
        context.beginPath();
        context.moveTo(f.x + 6, ly + 4);
        context.lineTo(f.x + f.width + 20, ly + 4);
        context.stroke();
      }
      context.restore();
      return;
    }

    // Legs.
    const legSwing = f.state === STATE_WALK ? Math.sin(f.walkPhase) * 12 : 0;
    context.fillStyle = dark;
    const legW = isPyra ? 16 : 11;
    context.fillRect(cx - 16 + legSwing * 0.4, hipY, legW, ground - hipY - 2);
    context.fillRect(cx + 4 - legSwing * 0.4, hipY, legW, ground - hipY - 2);
    // Boots.
    context.fillStyle = trim;
    context.fillRect(cx - 18 + legSwing * 0.4, ground - 8, legW + 6, 6);
    context.fillRect(cx + 2 - legSwing * 0.4, ground - 8, legW + 6, 6);

    // Torso: broad for Pyra, slim for Volt.
    const torsoW = isPyra ? 58 : 42;
    context.fillStyle = main;
    context.beginPath();
    context.moveTo(cx - torsoW / 2, bodyTop + 8);
    context.lineTo(cx + torsoW / 2, bodyTop + 8);
    context.lineTo(cx + torsoW / 2 - 4, hipY + 6);
    context.lineTo(cx - torsoW / 2 + 4, hipY + 6);
    context.closePath();
    context.fill();
    // Chest trim / belt.
    context.fillStyle = trim;
    context.fillRect(cx - torsoW / 2 + 4, hipY - 2, torsoW - 8, 6);
    if (isPyra) {
      // Shoulder plates.
      context.fillStyle = dark;
      context.beginPath();
      context.arc(cx - torsoW / 2, bodyTop + 12, 13, 0, Math.PI * 2);
      context.arc(cx + torsoW / 2, bodyTop + 12, 13, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = trim;
      context.beginPath();
      context.arc(cx - torsoW / 2, bodyTop + 12, 5, 0, Math.PI * 2);
      context.arc(cx + torsoW / 2, bodyTop + 12, 5, 0, Math.PI * 2);
      context.fill();
    }

    // Head.
    const headY = top + 18;
    context.fillStyle = skin;
    context.beginPath();
    context.arc(cx, headY, 15, 0, Math.PI * 2);
    context.fill();
    if (isPyra) {
      // Horned helm.
      context.fillStyle = dark;
      context.beginPath();
      context.arc(cx, headY - 3, 15, Math.PI, 0);
      context.fill();
      context.strokeStyle = trim;
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(cx - 14, headY - 8);
      context.lineTo(cx - 24, headY - 22);
      context.moveTo(cx + 14, headY - 8);
      context.lineTo(cx + 24, headY - 22);
      context.stroke();
      // Glowing eyes.
      context.fillStyle = PALETTE.lavaGlow;
      context.fillRect(cx + (dir > 0 ? 2 : -10), headY - 2, 8, 3);
    } else {
      // Hood and mask.
      context.fillStyle = dark;
      context.beginPath();
      context.arc(cx, headY - 4, 16, Math.PI * 0.95, Math.PI * 2.05);
      context.fill();
      context.fillStyle = PALETTE.voltTrim;
      context.fillRect(cx - 16, headY - 8, 32, 4);
      context.fillStyle = '#e8f6ff';
      context.fillRect(cx + (dir > 0 ? 1 : -9), headY - 1, 8, 3);
      // Twin daggers on the back.
      context.strokeStyle = '#cfd6e4';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(cx - dir * 12, bodyTop + 10);
      context.lineTo(cx - dir * 26, bodyTop - 12);
      context.moveTo(cx - dir * 4, bodyTop + 14);
      context.lineTo(cx - dir * 20, bodyTop - 6);
      context.stroke();
    }

    // Arms and weapon, posed by state.
    const armY = bodyTop + 18;
    const reach = f.state === STATE_ATTACK && f.attack ? attackReach(f) : 0;
    const armLen = 26 + reach;
    const armAngle = f.state === STATE_ATTACK
      ? (f.attackName === 'heavy' ? -0.9 : f.attackName === 'sweep' ? 0.5 : -0.15)
      : (f.state === STATE_BLOCK ? -0.4 : 0.35);
    const ax = cx + dir * Math.cos(armAngle) * armLen * 0.9;
    const ay = armY + Math.sin(armAngle) * armLen * 0.9;
    context.strokeStyle = skin;
    context.lineWidth = isPyra ? 9 : 7;
    context.beginPath();
    context.moveTo(cx + dir * 8, armY);
    context.lineTo(ax, ay);
    context.stroke();

    if (f.state === STATE_BLOCK) {
      // Guard shimmer: a translucent shield arc in front.
      context.strokeStyle = 'rgba(159,216,255,0.85)';
      context.lineWidth = 4;
      context.beginPath();
      context.arc(cx + dir * 34, armY + 8, 30, -1.1, 1.1);
      context.stroke();
      context.fillStyle = 'rgba(159,216,255,0.18)';
      context.beginPath();
      context.arc(cx + dir * 34, armY + 8, 30, -1.1, 1.1);
      context.closePath();
      context.fill();
    }

    // Weapon in the front hand.
    if (isPyra) {
      // Heavy sword, held along the arm.
      const wx = ax + dir * 10;
      const wy = ay - 26;
      context.strokeStyle = '#dfe6f2';
      context.lineWidth = 7;
      context.beginPath();
      context.moveTo(ax, ay);
      context.lineTo(wx + dir * 14, wy - 8);
      context.stroke();
      context.strokeStyle = trim;
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(ax - dir * 4, ay + 4);
      context.lineTo(ax + dir * 10, ay - 6);
      context.stroke();
      if (f.state === STATE_ATTACK && f.attack && f.attack.phase === 'active') {
        context.strokeStyle = 'rgba(255,150,60,0.8)';
        context.lineWidth = 10;
        context.beginPath();
        context.moveTo(ax, ay);
        context.lineTo(wx + dir * 30, wy - 14);
        context.stroke();
      }
    } else {
      // Twin daggers.
      context.strokeStyle = '#dfe6f2';
      context.lineWidth = 4;
      context.beginPath();
      context.moveTo(ax, ay);
      context.lineTo(ax + dir * 22, ay - 8);
      context.moveTo(cx - dir * 6, armY + 12);
      context.lineTo(cx - dir * 6 + dir * 18, armY + 4);
      context.stroke();
      if (f.state === STATE_ATTACK && f.attack && f.attack.phase === 'active') {
        context.strokeStyle = 'rgba(183,140,255,0.85)';
        context.lineWidth = 6;
        context.beginPath();
        context.moveTo(ax, ay);
        context.lineTo(ax + dir * 34, ay - 12);
        context.stroke();
      }
    }

    // Win pose: weapon raised.
    if (f.state === STATE_WIN) {
      context.fillStyle = trim;
      text('!', cx + dir * 30, top - 14, 30, trim, 'center');
    }
    context.restore();
  }

  function attackReach(f) {
    if (!f.attack) return 0;
    const tune = f.attackName === 'special' ? null : (f.attackName === 'air' ? f.tune.air : f.tune[f.attackName]);
    const phase = f.attack.phase;
    if (phase === 'startup') return -8;
    if (phase === 'active') return tune ? tune.reach * 0.45 : 40;
    return 6;
  }

  function drawProjectiles(state) {
    for (const p of state.projectiles) {
      if (!p.active) continue;
      const cx = p.x + 17;
      const cy = p.y + 13;
      context.fillStyle = 'rgba(255,106,0,0.35)';
      context.beginPath();
      context.arc(cx, cy, 24, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.lava;
      context.beginPath();
      context.arc(cx, cy, 13, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#ffd34d';
      context.beginPath();
      context.arc(cx, cy, 7, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawFx(state) {
    for (const s of state.sparks) {
      if (!s.active) continue;
      context.globalAlpha = Math.max(0, s.life / s.maxLife);
      context.fillStyle = s.color;
      context.beginPath();
      context.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
    for (const fl of state.floaters) {
      if (!fl.active) continue;
      context.globalAlpha = Math.max(0, fl.life / fl.maxLife);
      text(fl.text, fl.x, fl.y, fl.size, fl.color, 'center');
    }
    context.globalAlpha = 1;
  }

  function drawBar(x, y, w, h, frac, color, bg, flip) {
    context.fillStyle = bg;
    context.fillRect(x, y, w, h);
    const fw = Math.max(0, Math.min(1, frac)) * w;
    context.fillStyle = color;
    if (flip) context.fillRect(x + w - fw, y, fw, h);
    else context.fillRect(x, y, fw, h);
    context.strokeStyle = 'rgba(0,0,0,0.55)';
    context.lineWidth = 2;
    context.strokeRect(x, y, w, h);
  }

  function drawPips(cx, count, color) {
    for (let i = 0; i < 2; i += 1) {
      context.fillStyle = i < count ? color : 'rgba(255,255,255,0.18)';
      context.beginPath();
      context.arc(cx + (i - 0.5) * 26, 78, 9, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = 'rgba(0,0,0,0.5)';
      context.lineWidth = 2;
      context.stroke();
    }
  }

  function drawHud(state) {
    const p1 = state.fighters[0];
    const p2 = state.fighters[1];
    const barW = 470;
    const barH = 26;
    const y = 22;

    // Names sit below the bars so they never collide with the meter labels.
    text(p1.tune.name.toUpperCase(), 40, y + 88, 26, PALETTE.text, 'left');
    text(p2.tune.name.toUpperCase(), FIELD.width - 40, y + 88, 26, PALETTE.text, 'right');
    text(p1.tune.title, 40, y + 112, 15, PALETTE.muted, 'left');
    text(p2.tune.title, FIELD.width - 40, y + 112, 15, PALETTE.muted, 'right');

    // Health bars drain toward the centre.
    drawBar(40, y, barW, barH, p1.health / 100, p1.health <= 25 ? PALETTE.healthLow : PALETTE.health, 'rgba(0,0,0,0.55)', true);
    drawBar(FIELD.width - 40 - barW, y, barW, barH, p2.health / 100, p2.health <= 25 ? PALETTE.healthLow : PALETTE.health, 'rgba(0,0,0,0.55)', false);

    // Meter bars under the health bars.
    drawBar(40, y + 32, barW, 9, p1.meter / 100, p1.meter >= 100 ? PALETTE.gold : PALETTE.meter, 'rgba(0,0,0,0.5)', false);
    drawBar(FIELD.width - 40 - barW, y + 32, barW, 9, p2.meter / 100, p2.meter >= 100 ? PALETTE.gold : PALETTE.meter, 'rgba(0,0,0,0.5)', false);
    text('METER', 40, y + 58, 13, PALETTE.muted, 'left');
    text('METER', FIELD.width - 40, y + 58, 13, PALETTE.muted, 'right');

    // Round pips.
    drawPips(560, p1.roundsWon, PALETTE.gold);
    drawPips(720, p2.roundsWon, PALETTE.gold);

    // Centre timer.
    const seconds = Math.max(0, Math.ceil(state.timer));
    context.fillStyle = 'rgba(0,0,0,0.5)';
    roundRect(600, 12, 80, 62, 8);
    context.fill();
    text(String(seconds), 640, 62, 40, seconds <= 10 ? PALETTE.ko : PALETTE.text, 'center');
    text(`ROUND ${state.round}`, 640, 92, 15, PALETTE.muted, 'center');
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const lineH = 30;
    const height = 150 + lines.length * lineH + 74;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(10,6,16,0.82)';
    roundRect(x, y, width, height, 14);
    context.fill();
    context.strokeStyle = accent || PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(x, y, width, height, 14);
    context.stroke();
    text(title, FIELD.width / 2, y + 66, 46, accent || PALETTE.text, 'center');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 118 + i * lineH, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 30, 22, PALETTE.gold, 'center');
  }

  function drawBanner(big, small, color) {
    context.fillStyle = 'rgba(10,6,16,0.55)';
    context.fillRect(0, 250, FIELD.width, 150);
    text(big, FIELD.width / 2, 340, 84, color || PALETTE.text, 'center');
    if (small) text(small, FIELD.width / 2, 386, 26, PALETTE.muted, 'center');
  }

  /** Paint one frame: the stage, fighters, fx, then the HUD or a panel for the screen. */
  function draw(state, screen, extra) {
    const time = state.time;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const shake = state.shake > 0 ? (Math.random() - 0.5) * state.shake * 22 : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shake * view.scale, view.y);
    drawSky(time);
    drawStage();
    drawProjectiles(state);
    for (const f of state.fighters) drawFighter(f, time);
    drawFx(state);

    if (screen === SCREEN_TITLE) {
      drawPanel('EMBER CLASH', [
        'Pyra the Ember Knight  vs  Volt the Storm Rogue',
        'Best of 3 rounds — first to 2 round wins takes the match.',
        'P1 — A/D move · W jump · S block · F jab · G heavy · V sweep · H fireball',
        'P2 — ←/→ move · ↑ jump · ↓ block · K jab · L heavy · , sweep · ; lightning',
        'Q / . dash · P pause · M mute · Click or Space to start',
      ], 'Press Space or click to start', PALETTE.lavaGlow);
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The embers wait for you.'], 'Press P to resume');
    } else if (screen === SCREEN_ROUND_END) {
      const winner = state.winner >= 0 ? state.fighters[state.winner] : null;
      if (state.koBanner && winner) {
        drawBanner('K.O.!', `${winner.tune.name} takes Round ${state.round}`, PALETTE.ko);
      } else if (winner) {
        drawBanner('TIME!', `${winner.tune.name} takes Round ${state.round} on health`, PALETTE.gold);
      } else {
        drawBanner('DRAW', `Round ${state.round} is replayed`, PALETTE.text);
      }
    } else if (screen === SCREEN_MATCH_END) {
      const winner = state.matchWinner >= 0 ? state.fighters[state.matchWinner] : null;
      drawPanel(
        winner ? `${winner.tune.name.toUpperCase()} WINS!` : 'DRAW',
        winner
          ? [`${winner.tune.name} takes the match ${winner.roundsWon}–${state.fighters[1 - state.matchWinner].roundsWon}.`, 'The forge remembers this fight.']
          : ['Neither fighter yields.'],
        'Press Space or click to fight again',
        winner ? PALETTE.gold : PALETTE.text,
      );
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
