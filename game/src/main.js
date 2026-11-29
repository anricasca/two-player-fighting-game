// Ember Clash — boot and the one loop: input is read every frame, the world advances
// in fixed 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between five screens: title, fight, paused,
// round end and match end.
//
// ?seed=N fixes the random pattern. ?shot=start|fight|ko (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.

import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_BLOCK, EVENT_HIT, EVENT_KO, EVENT_MATCH_END, EVENT_ROUND_END, EVENT_ROUND_START, EVENT_SPECIAL } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_FIGHT, SCREEN_MATCH_END, SCREEN_PAUSED, SCREEN_ROUND_END, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function runShot(name) {
  const scene = stageShot(name, world, createRandom(seed + 7));
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startMatch() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_FIGHT;
    audio.unlock();
    audio.roundStart();
    announce('Round 1. Pyra versus Volt. Fight!');
  }

  function handleEvents(events) {
    if (events & EVENT_HIT) audio.hit(!!(events & EVENT_KO) || world.state.shake > 0);
    if (events & EVENT_BLOCK) audio.block();
    if (events & EVENT_SPECIAL) audio.special();
    if (events & EVENT_KO) {
      audio.ko();
      announce('K.O.!');
    }
    if (events & EVENT_ROUND_END) {
      screen = SCREEN_ROUND_END;
      const w = world.state.winner;
      if (w >= 0) announce(`${world.state.fighters[w].tune.name} takes round ${world.state.round}.`);
      else announce(`Round ${world.state.round} is a draw.`);
    }
    if (events & EVENT_MATCH_END) {
      screen = SCREEN_MATCH_END;
      const w = world.state.matchWinner;
      if (w >= 0) announce(`${world.state.fighters[w].tune.name} wins the match!`);
    }
    if (events & EVENT_ROUND_START) {
      screen = SCREEN_FIGHT;
      audio.roundStart();
      announce(`Round ${world.state.round}. Fight!`);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_MATCH_END)) {
      audio.click();
      startMatch();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_FIGHT) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_FIGHT;
      announce('Fight!');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // Attract mode: the fighters idle on the stage behind the title panel.
      world.step(STEP, [
        { move: 0, jumpHeld: false, blockHeld: false, jumpPressed: false, jabPressed: false, heavyPressed: false, sweepPressed: false, specialPressed: false, dashPressed: false, dashDirection: 0 },
        { move: 0, jumpHeld: false, blockHeld: false, jumpPressed: false, jabPressed: false, heavyPressed: false, sweepPressed: false, specialPressed: false, dashPressed: false, dashDirection: 0 },
      ]);
      return;
    }
    if (screen === SCREEN_ROUND_END || screen === SCREEN_MATCH_END) {
      const events = world.step(STEP, [
        { move: 0, jumpHeld: false, blockHeld: false, jumpPressed: false, jabPressed: false, heavyPressed: false, sweepPressed: false, specialPressed: false, dashPressed: false, dashDirection: 0 },
        { move: 0, jumpHeld: false, blockHeld: false, jumpPressed: false, jabPressed: false, sweepPressed: false, specialPressed: false, dashPressed: false, dashDirection: 0 },
      ]);
      handleEvents(events);
      return;
    }
    const pads = input.readPads();
    const events = world.step(STEP, pads);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_FIGHT || screen === SCREEN_ROUND_END || screen === SCREEN_MATCH_END) {
      while (accumulator >= STEP && screen !== SCREEN_PAUSED) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen);
  }

  // Leaving the tab pauses a running game rather than letting the timer run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_FIGHT) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Clash. Two players, one keyboard. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
