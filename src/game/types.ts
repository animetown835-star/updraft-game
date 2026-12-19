export type GamePhase = 'TITLE' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type PlatformKind = 'solid' | 'crumble';

export interface Platform {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: PlatformKind;
  /** 0 = intact, >0 = shaking countdown remaining in seconds, broken = removed */
  crumbleTimer: number;
  crumbling: boolean;
  broken: boolean;
  shakePhase: number;
  hasSpring: boolean;
  springX: number; // offset from platform.x
  springCompress: number; // 0..1 visual compression animation
  /** Decorative rooftop detail seed */
  seed: number;
  /** Visual drop-shadow/bevel style */
  ledgeSide: 'left' | 'right' | 'center';
}

export interface WallSegment {
  id: number;
  side: 'left' | 'right';
  yTop: number;
  yBottom: number;
  hasSpringPad: boolean;
  springY: number;
  springCompress: number;
  /** Grip material accent */
  style: 'concrete' | 'panel' | 'brick';
  seed: number;
}

export interface StaminaOrb {
  id: number;
  x: number;
  y: number;
  radius: number;
  collected: boolean;
  phase: number;
  /** Optional bonus high-value orb */
  superOrb: boolean;
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
  rot: number;
  vrot: number;
  shape: 'circle' | 'rect' | 'spark' | 'ring';
}

export interface FloatingText {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface ScarfNode {
  x: number;
  y: number;
}

export interface Player {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  onWall: -1 | 0 | 1; // -1 left wall, 1 right wall
  lastWall: -1 | 0 | 1;
  coyoteTimer: number;
  wallCoyoteTimer: number;
  jumpBufferTimer: number;
  wallLockTimer: number;
  stamina: number; // 0..100
  squashX: number;
  squashY: number;
  flipAngle: number;
  flipVel: number;
  runCycle: number;
  wallSlideTime: number;
  springBoostTimer: number;
  lowStaminaFlash: number;
  scarf: ScarfNode[];
  dead: boolean;
  deathTimer: number;
  /** Track last platform stood on to prevent double-triggering */
  lastGroundId: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  altitude: number;
  bestAltitude: number;
  score: number;
  bestScore: number;
  orbs: number;
  stamina: number;
  combo: number;
  maxCombo: number;
  lavaDistance: number; // meters below player
  muted: boolean;
  isNewBest: boolean;
  zoneName: string;
}

export interface BgBuilding {
  x: number; // normalized 0..1 across viewport width
  w: number; // width in px at base scale
  h: number; // height in world-ish units
  layer: 0 | 1; // 0 far, 1 mid
  hasAntenna: boolean;
  hasWaterTank: boolean;
  windowSeed: number;
  tint: number;
}

export interface CloudWisp {
  x: number;
  y: number;
  w: number;
  h: number;
  speed: number;
  alpha: number;
}

export interface HighScoreRecord {
  bestAltitude: number;
  bestScore: number;
  bestCombo: number;
}
