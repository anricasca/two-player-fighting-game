// Ember Clash — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 618 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Seconds in a round; first fighter to 2 round wins takes the match. */
export const ROUND_TIME = 60;
export const ROUNDS_TO_WIN = 2;

export const FIGHTER = {
  width: 64,
  height: 148,
  walkSpeed: 300,
  jumpSpeed: 780,
  gravity: 2100,
  dashSpeed: 780,
  dashTime: 0.16,
  maxHealth: 100,
  maxMeter: 100,
  hitstunLight: 0.22,
  hitstunHeavy: 0.42,
  blockstun: 0.16,
  knockdownTime: 0.9,
};

// Per-fighter tuning: Pyra is slow, long-reaching and hard-hitting; Volt is fast,
// short-reaching and quick to recover, with a dash-strike special.
export const FIGHTERS = {
  pyra: {
    name: 'Pyra',
    title: 'Ember Knight',
    walkSpeed: 250,
    jumpSpeed: 740,
    jab:   { startup: 0.10, active: 0.07, recovery: 0.16, reach: 78,  damage: 5,  knock: 120, hitstop: 0.05 },
    heavy: { startup: 0.23, active: 0.08, recovery: 0.33, reach: 122, damage: 12, knock: 320, hitstop: 0.10 },
    sweep: { startup: 0.20, active: 0.08, recovery: 0.36, reach: 104, damage: 8,  knock: 260, hitstop: 0.08, knockdown: true },
    air:   { startup: 0.08, active: 0.10, recovery: 0.16, reach: 72,  damage: 6,  knock: 160, hitstop: 0.05 },
    special: { kind: 'fireball', startup: 0.30, recovery: 0.40, damage: 14, cost: 100 },
  },
  volt: {
    name: 'Volt',
    title: 'Storm Rogue',
    walkSpeed: 350,
    jumpSpeed: 820,
    jab:   { startup: 0.07, active: 0.06, recovery: 0.11, reach: 62,  damage: 4,  knock: 100, hitstop: 0.04 },
    heavy: { startup: 0.17, active: 0.07, recovery: 0.24, reach: 92,  damage: 10, knock: 280, hitstop: 0.09 },
    sweep: { startup: 0.15, active: 0.07, recovery: 0.28, reach: 88,  damage: 7,  knock: 240, hitstop: 0.07, knockdown: true },
    air:   { startup: 0.06, active: 0.09, recovery: 0.12, reach: 60,  damage: 5,  knock: 140, hitstop: 0.04 },
    special: { kind: 'dashstrike', startup: 0.16, recovery: 0.30, damage: 14, cost: 100 },
  },
};

export const PROJECTILE = {
  width: 34,
  height: 26,
  speed: 460,
  damage: 14,
  life: 2.2,
};

export const METER = {
  onHitDealt: 9,
  onHitTaken: 6,
  onBlocked: 3,
};

export const PALETTE = {
  backdrop: '#0d0a14',
  skyTop: '#2b1a3e',
  skyMid: '#57241f',
  skyLow: '#8a3b1e',
  sun: '#ffb347',
  island: '#3a2f4a',
  islandTop: '#54456b',
  platform: '#241d2b',
  platformTop: '#3d3348',
  lava: '#ff6a00',
  lavaGlow: '#ff9a3c',
  ember: '#ffb347',
  pyra: '#e5382a',
  pyraDark: '#8f1d12',
  pyraTrim: '#ffb347',
  pyraSkin: '#f2c9a0',
  volt: '#19c2b8',
  voltDark: '#0b5e6b',
  voltTrim: '#b78cff',
  voltSkin: '#e8d5c0',
  panel: '#171222',
  panelEdge: '#4a3560',
  text: '#f5efe4',
  muted: '#b8a8c8',
  gold: '#f2c94c',
  health: '#7ee787',
  healthLow: '#ff5a4e',
  meter: '#ffb347',
  ko: '#ff3b30',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
