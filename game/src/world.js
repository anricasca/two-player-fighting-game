// Ember Clash rules and state, with no drawing and no browser in it: two fighters,
// physics, hitboxes and hurtboxes, attacks, block, meter, projectiles, rounds,
// the timer and the KO. step() advances one fixed step and returns what happened
// as bit flags, so the caller can react without the world knowing about screens
// or sound. Nothing here allocates after createWorld returns.

import { FIELD, FIGHTER, FIGHTERS, METER, PROJECTILE, ROUNDS_TO_WIN, ROUND_TIME, STEP } from './config.js';

export const EVENT_HIT = 1;
export const EVENT_BLOCK = 2;
export const EVENT_KO = 4;
export const EVENT_ROUND_END = 8;
export const EVENT_MATCH_END = 16;
export const EVENT_SPECIAL = 32;
export const EVENT_JUMP = 64;
export const EVENT_DASH = 128;
export const EVENT_ROUND_START = 256;

export const STATE_IDLE = 'idle';
export const STATE_WALK = 'walk';
export const STATE_JUMP = 'jump';
export const STATE_ATTACK = 'attack';
export const STATE_BLOCK = 'block';
export const STATE_HIT = 'hit';
export const STATE_DOWN = 'down';
export const STATE_KO = 'ko';
export const STATE_WIN = 'win';

const ARENA_LEFT = 70;
const ARENA_RIGHT = FIELD.width - 70;
const SPARK_POOL = 48;
const FLOATER_POOL = 12;

function makeFighter(kind, index) {
  const tune = FIGHTERS[kind];
  return {
    kind,
    index,
    tune,
    x: 0, y: FIELD.groundY - FIGHTER.height, vx: 0, vy: 0,
    width: FIGHTER.width, height: FIGHTER.height,
    facing: index === 0 ? 1 : -1,
    health: FIGHTER.maxHealth,
    meter: 0,
    roundsWon: 0,
    state: STATE_IDLE,
    stateTime: 0,
    attack: null,
    attackHasHit: false,
    attackName: '',
    onGround: true,
    dashTime: 0,
    dashDirection: 0,
    invulnerable: 0,
    walkPhase: 0,
    hurtFlash: 0,
  };
}

function makeSpark() {
  return { active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 4, color: '#ffd34d', kind: 0 };
}

function makeFloater() {
  return { active: false, x: 0, y: 0, text: '', life: 0, maxLife: 1, color: '#ffffff', size: 22 };
}

export function createWorld(random) {
  const fighters = [makeFighter('pyra', 0), makeFighter('volt', 1)];
  const projectiles = [];
  for (let i = 0; i < 4; i += 1) {
    projectiles.push({ active: false, x: 0, y: 0, vx: 0, owner: 0, life: 0 });
  }
  const sparks = [];
  for (let i = 0; i < SPARK_POOL; i += 1) sparks.push(makeSpark());
  const floaters = [];
  for (let i = 0; i < FLOATER_POOL; i += 1) floaters.push(makeFloater());

  const state = {
    fighters,
    projectiles,
    sparks,
    floaters,
    round: 1,
    timer: ROUND_TIME,
    phase: 'fight', // fight | roundEnd | matchEnd
    phaseTime: 0,
    winner: -1,
    matchWinner: -1,
    hitstop: 0,
    shake: 0,
    slowmo: 0,
    time: 0,
    koBanner: false,
  };

  function resetRound() {
    const left = fighters[0];
    const right = fighters[1];
    left.x = 380; right.x = FIELD.width - 380 - FIGHTER.width;
    for (const f of fighters) {
      f.y = FIELD.groundY - FIGHTER.height;
      f.vx = 0; f.vy = 0;
      f.health = FIGHTER.maxHealth;
      f.meter = 0;
      f.state = STATE_IDLE;
      f.stateTime = 0;
      f.attack = null;
      f.attackHasHit = false;
      f.onGround = true;
      f.dashTime = 0;
      f.invulnerable = 0;
      f.hurtFlash = 0;
    }
    fighters[0].facing = 1;
    fighters[1].facing = -1;
    for (const p of projectiles) p.active = false;
    for (const s of sparks) s.active = false;
    for (const fl of floaters) fl.active = false;
    state.timer = ROUND_TIME;
    state.phase = 'fight';
    state.phaseTime = 0;
    state.winner = -1;
    state.hitstop = 0;
    state.shake = 0;
    state.slowmo = 0;
    state.koBanner = false;
  }

  function reset() {
    fighters[0].roundsWon = 0;
    fighters[1].roundsWon = 0;
    state.round = 1;
    state.matchWinner = -1;
    resetRound();
    state.time = 0;
  }

  function freeSpark() {
    for (let i = 0; i < sparks.length; i += 1) if (!sparks[i].active) return sparks[i];
    return sparks[0];
  }

  function spawnSparks(x, y, count, color, speed) {
    for (let i = 0; i < count; i += 1) {
      const s = freeSpark();
      s.active = true;
      s.x = x; s.y = y;
      const angle = random() * Math.PI * 2;
      const v = speed * (0.4 + random() * 0.8);
      s.vx = Math.cos(angle) * v;
      s.vy = Math.sin(angle) * v - 60;
      s.maxLife = 0.25 + random() * 0.3;
      s.life = s.maxLife;
      s.size = 3 + random() * 5;
      s.color = color;
      s.kind = 0;
    }
  }

  function freeFloater() {
    for (let i = 0; i < floaters.length; i += 1) if (!floaters[i].active) return floaters[i];
    return floaters[0];
  }

  function spawnFloater(x, y, text, color, size) {
    const fl = freeFloater();
    fl.active = true;
    fl.x = x; fl.y = y;
    fl.text = text;
    fl.maxLife = 0.8;
    fl.life = fl.maxLife;
    fl.color = color;
    fl.size = size || 22;
  }

  function freeProjectile() {
    for (let i = 0; i < projectiles.length; i += 1) if (!projectiles[i].active) return projectiles[i];
    return null;
  }

  function hurtbox(f) {
    return { x: f.x, y: f.y, width: f.width, height: f.height };
  }

  function attackBox(f) {
    if (!f.attack) return null;
    const t = f.tune[f.attackName] || f.tune.air;
    const reach = t.reach;
    const x = f.facing > 0 ? f.x + f.width - 6 : f.x + 6 - reach;
    const y = f.attackName === 'sweep' ? FIELD.groundY - 46 : f.y + 52;
    const height = f.attackName === 'sweep' ? 46 : 44;
    return { x, y, width: reach, height };
  }

  function overlaps(a, b) {
    return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
  }

  function startAttack(f, name) {
    const tune = name === 'air' ? f.tune.air : f.tune[name];
    f.attack = { name, startup: tune.startup, active: tune.active, recovery: tune.recovery, elapsed: 0, phase: 'startup' };
    f.attackName = name;
    f.attackHasHit = false;
    f.state = STATE_ATTACK;
    f.stateTime = 0;
  }

  function startSpecial(f) {
    const spec = f.tune.special;
    if (f.meter < spec.cost) return false;
    f.meter -= spec.cost;
    if (spec.kind === 'fireball') {
      const p = freeProjectile();
      if (p) {
        p.active = true;
        p.x = f.facing > 0 ? f.x + f.width : f.x - PROJECTILE.width;
        p.y = f.y + 58;
        p.vx = f.facing * PROJECTILE.speed;
        p.owner = f.index;
        p.life = PROJECTILE.life;
      }
    } else {
      // Volt's dash-strike: a fast forward lunge with an active hitbox.
      f.dashTime = 0.28;
      f.dashDirection = f.facing;
      f.vx = f.facing * 900;
    }
    f.attack = { name: 'special', startup: spec.startup, active: spec.kind === 'dashstrike' ? 0.28 : 0.05, recovery: spec.recovery, elapsed: 0, phase: 'startup' };
    f.attackName = 'special';
    f.attackHasHit = false;
    f.state = STATE_ATTACK;
    f.stateTime = 0;
    return true;
  }

  function applyHit(attacker, defender, damage, knock, hitstop, knockdown, heavy) {
    const blocked = defender.state === STATE_BLOCK && defender.onGround;
    if (blocked) {
      defender.meter = Math.min(FIGHTER.maxMeter, defender.meter + METER.onBlocked);
      defender.state = STATE_BLOCK;
      defender.stateTime = METER.onBlocked > 0 ? 0 : defender.stateTime;
      defender.stateTime = 0;
      defender.health = Math.max(1, defender.health - 1); // chip damage, never KOs
      spawnSparks(defender.x + defender.width / 2 - defender.facing * 20, defender.y + 80, 6, '#9fd8ff', 200);
      spawnFloater(defender.x + defender.width / 2, defender.y - 6, 'BLOCK', '#9fd8ff', 18);
      state.hitstop = Math.max(state.hitstop, 0.05);
      return EVENT_BLOCK;
    }
    defender.health = Math.max(0, defender.health - damage);
    defender.meter = Math.min(FIGHTER.maxMeter, defender.meter + METER.onHitTaken);
    attacker.meter = Math.min(FIGHTER.maxMeter, attacker.meter + METER.onHitDealt);
    defender.hurtFlash = 0.18;
    defender.vx = attacker.facing * knock;
    state.hitstop = Math.max(state.hitstop, hitstop);
    if (heavy) state.shake = Math.max(state.shake, 0.25);
    spawnSparks(defender.x + defender.width / 2, defender.y + 80, heavy ? 14 : 8, heavy ? '#ff6a00' : '#ffd34d', heavy ? 380 : 280);
    spawnFloater(defender.x + defender.width / 2, defender.y - 6, String(damage), heavy ? '#ffb347' : '#ffffff', heavy ? 26 : 20);
    if (defender.health <= 0) {
      defender.state = STATE_KO;
      defender.stateTime = 0;
      return EVENT_HIT | EVENT_KO;
    }
    if (knockdown) {
      defender.state = STATE_DOWN;
      defender.stateTime = 0;
    } else {
      defender.state = STATE_HIT;
      defender.stateTime = 0;
    }
    return EVENT_HIT;
  }

  function tryAttackHit(f, other) {
    if (!f.attack || f.attack.phase !== 'active' || f.attackHasHit) return 0;
    const box = attackBox(f);
    if (!box) return 0;
    if (!overlaps(box, hurtbox(other))) return 0;
    if (other.invulnerable > 0 || other.state === STATE_KO || other.state === STATE_DOWN) return 0;
    f.attackHasHit = true;
    const tune = f.attackName === 'special'
      ? { damage: f.tune.special.damage, knock: 300, hitstop: 0.09, knockdown: false }
      : (f.attackName === 'air' ? f.tune.air : f.tune[f.attackName]);
    const heavy = f.attackName === 'heavy' || f.attackName === 'special';
    return applyHit(f, other, tune.damage, tune.knock, tune.hitstop, !!tune.knockdown, heavy);
  }

  function stepFighter(f, other, pad, dt) {
    const tune = f.tune;
    if (f.hurtFlash > 0) f.hurtFlash = Math.max(0, f.hurtFlash - dt);
    if (f.invulnerable > 0) f.invulnerable = Math.max(0, f.invulnerable - dt);

    // Face the opponent when free to act.
    if (f.state !== STATE_ATTACK && f.state !== STATE_HIT && f.state !== STATE_DOWN && f.state !== STATE_KO) {
      f.facing = other.x + other.width / 2 >= f.x + f.width / 2 ? 1 : -1;
    }

    let events = 0;

    if (f.state === STATE_KO || f.state === STATE_WIN) {
      f.stateTime += dt;
      f.vx = 0;
      return events;
    }

    if (f.state === STATE_DOWN) {
      f.stateTime += dt;
      if (f.stateTime >= FIGHTER.knockdownTime) {
        f.state = STATE_IDLE;
        f.stateTime = 0;
        f.invulnerable = 0.5;
      }
      f.vx = 0;
      return events;
    }

    if (f.state === STATE_HIT) {
      f.stateTime += dt;
      const stun = f.attackName === 'heavy' ? FIGHTER.hitstunHeavy : FIGHTER.hitstunLight;
      f.x += f.vx * dt;
      f.vx *= 0.82;
      if (f.stateTime >= stun) {
        f.state = STATE_IDLE;
        f.stateTime = 0;
        f.vx = 0;
      }
      return events;
    }

    if (f.state === STATE_BLOCK) {
      f.stateTime += dt;
      f.vx = 0;
      if (!pad.blockHeld || !f.onGround) {
        f.state = STATE_IDLE;
        f.stateTime = 0;
      }
      return events;
    }

    if (f.state === STATE_ATTACK) {
      const a = f.attack;
      a.elapsed += dt;
      const total = a.startup + a.active + a.recovery;
      if (a.elapsed >= a.startup && a.phase === 'startup') a.phase = 'active';
      else if (a.elapsed >= a.startup + a.active && a.phase === 'active') a.phase = 'recovery';
      if (a.name === 'special' && f.tune.special.kind === 'dashstrike' && a.phase === 'active') {
        f.x += f.vx * dt;
      }
      if (a.elapsed >= total) {
        f.attack = null;
        f.attackName = '';
        f.state = STATE_IDLE;
        f.stateTime = 0;
        f.vx = 0;
      }
      return events;
    }

    // Free to act: idle / walk / jump.
    if (!f.onGround) {
      f.state = STATE_JUMP;
      if (pad.jabPressed) startAttack(f, 'air');
      f.x += pad.move * tune.walkSpeed * 0.55 * dt;
    } else {
      if (pad.blockHeld) {
        f.state = STATE_BLOCK;
        f.stateTime = 0;
        f.vx = 0;
        return events;
      }
      if (pad.jumpPressed) {
        f.vy = -tune.jumpSpeed;
        f.onGround = false;
        f.state = STATE_JUMP;
        f.stateTime = 0;
        return EVENT_JUMP;
      }
      if (pad.specialPressed) {
        if (startSpecial(f)) return EVENT_SPECIAL;
      }
      if (pad.jabPressed) { startAttack(f, 'jab'); return events; }
      if (pad.heavyPressed) { startAttack(f, 'heavy'); return events; }
      if (pad.sweepPressed) { startAttack(f, 'sweep'); return events; }
      if (pad.dashPressed || (pad.dashDirection !== 0)) {
        const dir = pad.dashDirection !== 0 ? pad.dashDirection : (pad.move !== 0 ? pad.move : f.facing);
        f.dashTime = FIGHTER.dashTime;
        f.dashDirection = dir;
        f.vx = dir * FIGHTER.dashSpeed;
        return EVENT_DASH;
      }
      if (pad.move !== 0) {
        f.state = STATE_WALK;
        f.walkPhase += dt * 11;
        f.x += pad.move * tune.walkSpeed * dt;
      } else {
        f.state = STATE_IDLE;
      }
    }

    if (f.dashTime > 0) {
      f.dashTime = Math.max(0, f.dashTime - dt);
      f.x += f.vx * dt;
      if (f.dashTime === 0) f.vx = 0;
    }
    return events;
  }

  function applyPhysics(f, dt) {
    if (!f.onGround) {
      f.vy += FIGHTER.gravity * dt;
      f.y += f.vy * dt;
      if (f.y >= FIELD.groundY - FIGHTER.height) {
        f.y = FIELD.groundY - FIGHTER.height;
        f.vy = 0;
        f.onGround = true;
        if (f.state === STATE_JUMP) { f.state = STATE_IDLE; f.stateTime = 0; }
      }
    }
    f.x = Math.min(ARENA_RIGHT - f.width, Math.max(ARENA_LEFT, f.x));
    // Fighters cannot pass through each other.
    const other = f === fighters[0] ? fighters[1] : fighters[0];
    if (overlaps(hurtbox(f), hurtbox(other)) && f.onGround && other.onGround) {
      const mid = (f.x + f.width / 2 + other.x + other.width / 2) / 2;
      if (f.x < other.x) {
        f.x = Math.min(f.x, mid - f.width / 2 - 1);
        other.x = Math.max(other.x, mid + f.width / 2 + 1 - other.width);
      }
    }
  }

  function stepProjectiles(dt) {
    let events = 0;
    for (const p of projectiles) {
      if (!p.active) continue;
      p.x += p.vx * dt;
      p.life -= dt;
      if (p.life <= 0 || p.x < ARENA_LEFT - 60 || p.x > ARENA_RIGHT + 60) {
        p.active = false;
        continue;
      }
      const target = fighters[1 - p.owner];
      const box = { x: p.x, y: p.y, width: PROJECTILE.width, height: PROJECTILE.height };
      if (target.state !== STATE_KO && target.state !== STATE_DOWN && overlaps(box, hurtbox(target))) {
        p.active = false;
        spawnSparks(p.x + PROJECTILE.width / 2, p.y + PROJECTILE.height / 2, 12, '#ff6a00', 320);
        events |= applyHit(fighters[p.owner], target, PROJECTILE.damage, 260, 0.09, false, true);
      }
    }
    return events;
  }

  function stepFx(dt) {
    for (const s of sparks) {
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) { s.active = false; continue; }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 500 * dt;
    }
    for (const fl of floaters) {
      if (!fl.active) continue;
      fl.life -= dt;
      if (fl.life <= 0) fl.active = false;
      else fl.y -= 42 * dt;
    }
  }

  function endRound(winnerIndex, byTimeout) {
    state.phase = 'roundEnd';
    state.phaseTime = 0;
    state.winner = winnerIndex;
    state.koBanner = !byTimeout;
    state.slowmo = byTimeout ? 0 : 0.7;
    if (winnerIndex >= 0) {
      fighters[winnerIndex].roundsWon += 1;
      fighters[winnerIndex].state = STATE_WIN;
      fighters[winnerIndex].stateTime = 0;
      fighters[winnerIndex].attack = null;
    }
    for (const p of projectiles) p.active = false;
    if (fighters[winnerIndex >= 0 ? winnerIndex : 0].roundsWon >= ROUNDS_TO_WIN) {
      state.matchWinner = winnerIndex;
    }
    return EVENT_ROUND_END;
  }

  /**
   * One fixed step. `pads` is [pad1, pad2] from input.readPads().
   * Returns event bit flags for the caller (sound, announcements).
   */
  function step(dt, pads) {
    let events = 0;
    state.time += dt;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
    if (state.slowmo > 0) state.slowmo = Math.max(0, state.slowmo - dt);

    if (state.phase === 'roundEnd') {
      state.phaseTime += dt;
      stepFx(dt);
      if (state.phaseTime >= 2.2) {
        if (state.matchWinner >= 0) {
          state.phase = 'matchEnd';
          state.phaseTime = 0;
          events |= EVENT_MATCH_END;
        } else {
          state.round += 1;
          resetRound();
          events |= EVENT_ROUND_START;
        }
      }
      return events;
    }
    if (state.phase === 'matchEnd') {
      state.phaseTime += dt;
      stepFx(dt);
      return events;
    }

    // Hitstop freezes the fighters (but not the timer's display or fx).
    if (state.hitstop > 0) {
      state.hitstop = Math.max(0, state.hitstop - dt);
      stepFx(dt);
      return events;
    }

    const dtSim = state.slowmo > 0 ? dt * 0.35 : dt;
    state.timer = Math.max(0, state.timer - dtSim);

    events |= stepFighter(fighters[0], fighters[1], pads[0], dtSim);
    events |= stepFighter(fighters[1], fighters[0], pads[1], dtSim);
    events |= tryAttackHit(fighters[0], fighters[1]);
    events |= tryAttackHit(fighters[1], fighters[0]);
    events |= stepProjectiles(dtSim);
    applyPhysics(fighters[0], dtSim);
    applyPhysics(fighters[1], dtSim);
    stepFx(dtSim);

    if (fighters[0].health <= 0 && fighters[1].health <= 0) {
      events |= endRound(-1, false);
    } else if (fighters[0].health <= 0) {
      events |= endRound(1, false);
    } else if (fighters[1].health <= 0) {
      events |= endRound(0, false);
    } else if (state.timer <= 0) {
      const w = fighters[0].health === fighters[1].health
        ? -1
        : (fighters[0].health > fighters[1].health ? 0 : 1);
      if (w === -1) {
        // A drawn round replays: restore health, keep the round number.
        fighters[0].health = FIGHTER.maxHealth;
        fighters[1].health = FIGHTER.maxHealth;
        state.timer = ROUND_TIME;
      } else {
        events |= endRound(w, true);
      }
    }
    return events;
  }

  reset();
  return { state, reset, resetRound, step };
}
