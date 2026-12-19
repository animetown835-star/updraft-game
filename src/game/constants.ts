export const SHAFT_WIDTH = 390;
export const WALL_THICKNESS = 140; // visual wall slab extending outside shaft
export const PIXELS_PER_METER = 26;

export const PLAYER_W = 24;
export const PLAYER_H = 38;

// Vertical physics tuned so rhythmic wall-jumps always gain net height (+48px across full shaft)
export const GRAVITY = 1480;
export const FALL_GRAVITY_MULT = 1.18;
export const MAX_FALL_SPEED = 780;

export const RUN_SPEED = 248; // comfortable auto-run pace across ledges
export const AIR_ACCEL = 1150;
export const AIR_MAX_SPEED = 430;
export const AIR_DRAG = 1.4;

export const JUMP_VY = -685;
export const WALL_JUMP_VX = 420;
export const WALL_JUMP_VY = -700;
export const SPRING_VY = -1050;
export const SIDE_SPRING_VX = 510;
export const SIDE_SPRING_VY = -880;
export const ORB_AIR_BOOST_VY = -335;

export const WALL_SLIDE_MAX_SPEED = 145;
export const WALL_SLIDE_TIRED_SPEED = 315;
export const WALL_FRICTION_DAMP = 14;

export const COYOTE_TIME = 0.12;
export const WALL_COYOTE_TIME = 0.15;
export const JUMP_BUFFER_TIME = 0.15;
export const WALL_LOCK_TIME = 0.13;

export const CRUMBLE_DURATION = 0.44;

// Stamina economy
export const MAX_STAMINA = 100;
export const STAMINA_SLIDE_DRAIN = 10.5;
export const STAMINA_WALL_JUMP_COST = 4.5;
export const STAMINA_JUMP_COST = 2.5;
export const STAMINA_GROUND_REFILL = 36;
export const STAMINA_ORB_RESTORE = 28;
export const STAMINA_SUPER_ORB_RESTORE = 48;
export const STAMINA_LOW_THRESHOLD = 22;

export const COMBO_WINDOW = 3.2; // seconds between orbs to sustain multiplier

// Rising magma parameters
export const LAVA_START_Y = 230;
export const LAVA_BASE_SPEED = 44; // px/s at start
export const LAVA_MAX_SPEED = 188; // px/s deep into stratosphere
export const LAVA_RUBBERBAND_DIST = 460; // if player gets further ahead, magma gently surges

export const MAX_PARTICLES = 240;
export const MAX_FLOATING_TEXTS = 24;

export const STORAGE_KEY_SCORES = 'updraft_parkour_scores_v1';
export const STORAGE_KEY_MUTE = 'updraft_parkour_mute_v1';

// Palette: sun-drenched dusk architectural brutalism (warm concrete, ivory runner, amber orbs, crimson scarf, molten surge)
export const PALETTE = {
  concreteTop: '#d7cfc2',
  concreteBody: '#5b5e66',
  concreteDark: '#363940',
  concreteDeep: '#22252b',
  concreteSeam: 'rgba(18, 20, 26, 0.36)',
  concreteHighlight: 'rgba(255, 244, 224, 0.16)',

  crumbleTop: '#d99a6c',
  crumbleBody: '#8a523c',
  crumbleCrack: '#2f1a14',
  crumbleGlow: '#ffb454',

  springBase: '#27303f',
  springAccent: '#38d39f',
  springCoil: '#d8f3e8',
  springGlow: 'rgba(56, 211, 159, 0.38)',

  orbCore: '#fff6d6',
  orbMain: '#ffad33',
  orbOuter: 'rgba(255, 166, 38, 0.28)',
  superOrbMain: '#5ef2c5',
  superOrbOuter: 'rgba(94, 242, 197, 0.32)',

  playerJacket: '#f4efe6',
  playerPants: '#232833',
  playerScarf: '#f2543d',
  playerScarfTired: '#9e6c64',
  playerShoe: '#ffad33',

  lavaCrest: '#fff3a8',
  lavaMid: '#ff6f20',
  lavaDeep: '#b82518',
  lavaGlow: 'rgba(255, 92, 24, 0.32)',

  hudText: '#f7f1e6',
  hudMuted: 'rgba(247, 241, 230, 0.68)',
  hudAccent: '#ffb340',
  hudDanger: '#ff6242',
} as const;

export function getZoneName(altitudeMeters: number): string {
  if (altitudeMeters < 80) return 'Lower Tenements';
  if (altitudeMeters < 180) return 'Mid-Rise Shafts';
  if (altitudeMeters < 320) return 'Skybridge Zone';
  if (altitudeMeters < 500) return 'Cloudline Towers';
  return 'Stratosphere Spires';
}
