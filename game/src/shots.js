// The screenshot scenes behind ?shot=start|fight|ko. Each one plays the real rules
// forward from a fresh world, steered by a small autopilot, so the frame is what a
// short game really looks like and the same seed always gives the same frame.

import { FIELD, STEP } from './config.js';
import { EVENT_HIT, EVENT_KO } from './world.js';
import { SCREEN_FIGHT, SCREEN_MATCH_END, SCREEN_ROUND_END, SCREEN_TITLE } from './render.js';

/**
 * A simple fighting autopilot: walk toward the opponent, attack when in reach,
 * sometimes block, sometimes jump in. `aggression` 0..1 tunes how often it attacks.
 */
function autopilot(state, index, random, aggression) {
  const me = state.fighters[index];
  const other = state.fighters[1 - index];
  if (me.state === 'ko' || me.state === 'down' || me.state === 'hit') {
    return { move: 0, jumpHeld: false, blockHeld: false, jumpPressed: false, jabPressed: false, heavyPressed: false, sweepPressed: false, specialPressed: false, dashPressed: false, dashDirection: 0 };
  }
  const dist = Math.abs((other.x + other.width / 2) - (me.x + me.width / 2));
  const toward = (other.x + other.width / 2) > (me.x + me.width / 2) ? 1 : -1;
  const pad = { move: 0, jumpHeld: false, blockHeld: false, jumpPressed: false, jabPressed: false, heavyPressed: false, sweepPressed: false, specialPressed: false, dashPressed: false, dashDirection: 0 };
  const roll = random();
  // The opponent just started an attack and we are close: block sometimes.
  if (other.state === 'attack' && dist < 200 && roll < 0.3) {
    pad.blockHeld = true;
    return pad;
  }
  if (dist > 130) {
    pad.move = toward;
    if (roll < 0.06) pad.dashPressed = true;
    if (roll < 0.03) pad.jumpPressed = true;
    return pad;
  }
  // In range: attack, weighted by aggression; use the special when the meter is full.
  if (me.meter >= 100 && roll < 0.5) {
    pad.specialPressed = true;
    return pad;
  }
  if (roll < aggression) {
    const pick = random();
    if (pick < 0.5) pad.jabPressed = true;
    else if (pick < 0.8) pad.heavyPressed = true;
    else pad.sweepPressed = true;
  } else if (roll < aggression + 0.12) {
    pad.move = -toward;
  }
  return pad;
}

function blankPad() {
  return { move: 0, jumpHeld: false, blockHeld: false, jumpPressed: false, jabPressed: false, heavyPressed: false, sweepPressed: false, specialPressed: false, dashPressed: false, dashDirection: 0 };
}

/**
 * Set `world` to the named scene (start, fight or ko; any other name is start)
 * and return the screen to draw over it.
 */
export function stageShot(name, world, random) {
  world.reset();
  if (name !== 'fight' && name !== 'ko') {
    // Title scene: both fighters posed on the stage, embers drifting.
    for (let i = 0; i < 90; i += 1) world.step(STEP, [blankPad(), blankPad()]);
    return { screen: SCREEN_TITLE };
  }
  if (name === 'fight') {
    // Mid-fight: trade blows until both fighters are hurt. Break on the step a hit
    // lands once the conditions hold, so a fresh hit spark is still on screen.
    let hits = 0;
    let steps = 0;
    const maxSteps = 60 * 14;
    while (steps < maxSteps) {
      const p1 = autopilot(world.state, 0, random, 0.55);
      const p2 = autopilot(world.state, 1, random, 0.5);
      const events = world.step(STEP, [p1, p2]);
      if (events & EVENT_HIT) {
        hits += 1;
        const a = world.state.fighters[0];
        const b = world.state.fighters[1];
        if (hits >= 4 && a.health < 92 && b.health < 92) break;
      }
      steps += 1;
      if (world.state.phase !== 'fight') break;
    }
    return { screen: world.state.phase === 'fight' ? SCREEN_FIGHT : SCREEN_ROUND_END };
  }
  // ko scene: Pyra presses the attack while Volt mostly holds ground; the round
  // ends with a KO, the loser down and the winner posing.
  let steps = 0;
  const maxSteps = 60 * 45;
  while (steps < maxSteps) {
    const p1 = autopilot(world.state, 0, random, 0.85);
    const p2 = autopilot(world.state, 1, random, 0.25);
    const events = world.step(STEP, [p1, p2]);
    if (events & EVENT_KO) break;
    if (world.state.phase !== 'fight') break;
    steps += 1;
  }
  // Let the KO banner settle for a moment.
  for (let i = 0; i < 30; i += 1) world.step(STEP, [blankPad(), blankPad()]);
  return { screen: world.state.phase === 'fight' ? SCREEN_FIGHT : SCREEN_ROUND_END };
}

export { SCREEN_MATCH_END };
