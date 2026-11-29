// Two-player keyboard input on one keyboard, plus pointer for the menus.
// Held keys give movement and block; attack keys are one-shot presses, queued as
// flags and taken once by the loop, so a press between two frames is never lost
// and never counted twice. Double-tapping a direction dashes that way.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);

// P1 — Pyra: A/D move, W jump, S block, F jab, G heavy, V sweep, H special, Q dash.
const P1 = {
  left: new Set(['KeyA']),
  right: new Set(['KeyD']),
  jump: new Set(['KeyW']),
  block: new Set(['KeyS']),
  jab: new Set(['KeyF']),
  heavy: new Set(['KeyG']),
  sweep: new Set(['KeyV']),
  special: new Set(['KeyH']),
  dash: new Set(['KeyQ']),
};
// P2 — Volt: arrows move/jump/block, K jab, L heavy, Comma sweep, Semicolon special, Period dash.
const P2 = {
  left: new Set(['ArrowLeft']),
  right: new Set(['ArrowRight']),
  jump: new Set(['ArrowUp']),
  block: new Set(['ArrowDown']),
  jab: new Set(['KeyK']),
  heavy: new Set(['KeyL']),
  sweep: new Set(['Comma']),
  special: new Set(['Semicolon']),
  dash: new Set(['Period']),
};

const TAP_WINDOW = 0.28;

function makePad() {
  return {
    left: false, right: false, jump: false, block: false,
    jab: false, heavy: false, sweep: false, special: false, dash: false,
    // One-shot presses, consumed by readPads().
    jabPressed: false, heavyPressed: false, sweepPressed: false,
    specialPressed: false, jumpPressed: false, dashPressed: false,
    dashDirection: 0,
    lastTap: { left: -99, right: -99 },
  };
}

function bindPad(pad, keys, code, down, now) {
  if (keys.left.has(code)) { pad.left = down; if (down) tap(pad, -1, now); }
  else if (keys.right.has(code)) { pad.right = down; if (down) tap(pad, 1, now); }
  else if (keys.jump.has(code)) { pad.jump = down; if (down) pad.jumpPressed = true; }
  else if (keys.block.has(code)) { pad.block = down; }
  else if (keys.jab.has(code)) { if (down) pad.jabPressed = true; }
  else if (keys.heavy.has(code)) { if (down) pad.heavyPressed = true; }
  else if (keys.sweep.has(code)) { if (down) pad.sweepPressed = true; }
  else if (keys.special.has(code)) { if (down) pad.specialPressed = true; }
  else if (keys.dash.has(code)) { if (down) pad.dashPressed = true; }
  else return false;
  return true;
}

function tap(pad, direction, now) {
  const key = direction < 0 ? 'left' : 'right';
  if (now - pad.lastTap[key] < TAP_WINDOW) {
    pad.dashPressed = true;
    pad.dashDirection = direction;
    pad.lastTap[key] = -99;
  } else {
    pad.lastTap[key] = now;
  }
}

export function createInput(target) {
  const pad1 = makePad();
  const pad2 = makePad();
  let actions = 0;

  function now() { return performance.now() / 1000; }

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const t = now();
    if (bindPad(pad1, P1, event.code, true, t) || bindPad(pad2, P2, event.code, true, t)) {
      event.preventDefault();
      return;
    }
    if (CONFIRM.has(event.code)) actions |= ACTION_CONFIRM;
    else if (PAUSE.has(event.code)) actions |= ACTION_PAUSE;
    else if (MUTE.has(event.code)) actions |= ACTION_MUTE;
    else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    bindPad(pad1, P1, event.code, false, now());
    bindPad(pad2, P2, event.code, false, now());
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    for (const pad of [pad1, pad2]) {
      pad.left = pad.right = pad.jump = pad.block = false;
    }
  });
  target.addEventListener('pointerdown', () => {
    actions |= ACTION_CONFIRM;
  });

  return {
    /** The pads for this frame; one-shot presses are cleared as they are read. */
    readPads() {
      const out = [snapshot(pad1), snapshot(pad2)];
      for (const pad of [pad1, pad2]) {
        pad.jabPressed = pad.heavyPressed = pad.sweepPressed = false;
        pad.specialPressed = pad.jumpPressed = pad.dashPressed = false;
        pad.dashDirection = 0;
      }
      return out;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}

function snapshot(pad) {
  return {
    move: (pad.right ? 1 : 0) - (pad.left ? 1 : 0),
    jumpHeld: pad.jump,
    blockHeld: pad.block,
    jumpPressed: pad.jumpPressed,
    jabPressed: pad.jabPressed,
    heavyPressed: pad.heavyPressed,
    sweepPressed: pad.sweepPressed,
    specialPressed: pad.specialPressed,
    dashPressed: pad.dashPressed,
    dashDirection: pad.dashDirection,
  };
}
