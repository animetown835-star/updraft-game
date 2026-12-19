import {
  PIXELS_PER_METER,
  SHAFT_WIDTH,
} from './constants';
import { Platform, StaminaOrb, WallSegment } from './types';

let nextId = 1;
const allocId = () => nextId++;

export interface GeneratedWorldSlice {
  platforms: Platform[];
  walls: WallSegment[];
  orbs: StaminaOrb[];
}

export class LevelGenerator {
  private topY = 0;
  private lastSide: 'left' | 'right' | 'center' = 'center';
  private rngState = 1337;

  reset(seed = Date.now()): void {
    nextId = 1;
    this.rngState = seed >>> 0 || 1337;
    this.topY = 0;
    this.lastSide = 'center';
  }

  private rand(): number {
    // Fast deterministic mulberry32
    let t = (this.rngState += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  private range(min: number, max: number): number {
    return min + this.rand() * (max - min);
  }

  getTopY(): number {
    return this.topY;
  }

  /** Creates the broad welcoming starting rooftop slab and first wall-kick runway */
  createInitialWorld(): GeneratedWorldSlice {
    const platforms: Platform[] = [];
    const walls: WallSegment[] = [];
    const orbs: StaminaOrb[] = [];

    // Ground rooftop terrace spanning full shaft wall-to-wall
    platforms.push({
      id: allocId(),
      x: 0,
      y: 0,
      w: SHAFT_WIDTH,
      h: 24,
      kind: 'solid',
      crumbleTimer: 0,
      crumbling: false,
      broken: false,
      shakePhase: 0,
      hasSpring: false,
      springX: 0,
      springCompress: 0,
      seed: this.rand(),
      ledgeSide: 'center',
    });

    // Opening solid walls so player immediately sees the climbing shaft
    walls.push({
      id: allocId(),
      side: 'left',
      yTop: -360,
      yBottom: 280,
      hasSpringPad: false,
      springY: 0,
      springCompress: 0,
      style: 'concrete',
      seed: this.rand(),
    });
    walls.push({
      id: allocId(),
      side: 'right',
      yTop: -360,
      yBottom: 280,
      hasSpringPad: false,
      springY: 0,
      springCompress: 0,
      style: 'concrete',
      seed: this.rand(),
    });

    // First welcoming teaching arc: low ledge -> orb trail -> spring pad
    platforms.push({
      id: allocId(),
      x: SHAFT_WIDTH - 146,
      y: -102,
      w: 146,
      h: 18,
      kind: 'solid',
      crumbleTimer: 0,
      crumbling: false,
      broken: false,
      shakePhase: 0,
      hasSpring: false,
      springX: 0,
      springCompress: 0,
      seed: this.rand(),
      ledgeSide: 'right',
    });
    orbs.push({
      id: allocId(),
      x: SHAFT_WIDTH - 76,
      y: -140,
      radius: 11,
      collected: false,
      phase: 0.4,
      superOrb: false,
    });

    platforms.push({
      id: allocId(),
      x: 0,
      y: -210,
      w: 152,
      h: 18,
      kind: 'solid',
      crumbleTimer: 0,
      crumbling: false,
      broken: false,
      shakePhase: 0,
      hasSpring: true,
      springX: 74,
      springCompress: 0,
      seed: this.rand(),
      ledgeSide: 'left',
    });
    orbs.push({
      id: allocId(),
      x: SHAFT_WIDTH * 0.5,
      y: -165,
      radius: 11,
      collected: false,
      phase: 1.2,
      superOrb: false,
    });
    orbs.push({
      id: allocId(),
      x: 118,
      y: -308,
      radius: 11,
      collected: false,
      phase: 2.0,
      superOrb: false,
    });
    orbs.push({
      id: allocId(),
      x: 196,
      y: -362,
      radius: 11,
      collected: false,
      phase: 2.6,
      superOrb: false,
    });

    this.topY = -360;
    this.lastSide = 'left';

    // Fill initial viewport generously upward
    const extra = this.generateUpTo(-2200);
    platforms.push(...extra.platforms);
    walls.push(...extra.walls);
    orbs.push(...extra.orbs);

    return { platforms, walls, orbs };
  }

  /** Generates guaranteed-reachable vertical chunks up to targetY (remember: smaller y = higher) */
  generateUpTo(targetY: number): GeneratedWorldSlice {
    const platforms: Platform[] = [];
    const walls: WallSegment[] = [];
    const orbs: StaminaOrb[] = [];

    while (this.topY > targetY) {
      const altitude = Math.max(0, -this.topY / PIXELS_PER_METER);
      const diff = Math.min(1, altitude / 360); // 0..1 difficulty ramp

      const chunkHeight = this.range(240, 320);
      const chunkBottom = this.topY;
      const chunkTop = this.topY - chunkHeight;

      // Always keep continuous side walls with occasional recessed opening style variations
      // In higher zones, occasional short side-wall spring pads make wall-bounce chains exhilarating!
      const wallStyles: Array<'concrete' | 'panel' | 'brick'> = ['concrete', 'panel', 'brick'];
      const leftStyle = wallStyles[Math.floor(this.rand() * wallStyles.length)];
      const rightStyle = wallStyles[Math.floor(this.rand() * wallStyles.length)];

      // Occasional brief skyline gap on one side ONLY above 110m and never both sides simultaneously
      const allowGap = altitude > 110 && this.rand() < 0.16 + diff * 0.14;
      const gapSide = allowGap ? (this.rand() < 0.5 ? 'left' : 'right') : null;

      const addWall = (side: 'left' | 'right', style: 'concrete' | 'panel' | 'brick') => {
        if (gapSide === side) {
          // Leave only top & bottom concrete nubs for architectural realism
          walls.push({
            id: allocId(),
            side,
            yTop: chunkBottom - 54,
            yBottom: chunkBottom,
            hasSpringPad: false,
            springY: 0,
            springCompress: 0,
            style,
            seed: this.rand(),
          });
          walls.push({
            id: allocId(),
            side,
            yTop: chunkTop,
            yBottom: chunkTop + 54,
            hasSpringPad: false,
            springY: 0,
            springCompress: 0,
            style,
            seed: this.rand(),
          });
          return;
        }
        const canWallSpring = altitude > 30 && this.rand() < 0.22 + diff * 0.12;
        walls.push({
          id: allocId(),
          side,
          yTop: chunkTop,
          yBottom: chunkBottom,
          hasSpringPad: canWallSpring,
          springY: chunkBottom - chunkHeight * this.range(0.32, 0.68),
          springCompress: 0,
          style,
          seed: this.rand(),
        });
      };

      addWall('left', leftStyle);
      addWall('right', rightStyle);

      // Select chunk archetype for varied vertical parkour pacing
      const roll = this.rand();
      if (roll < 0.34) {
        // Archetype A: Alternating staggered ledges (classic rhythmic zigzag)
        const steps = 2 + (this.rand() < 0.45 ? 1 : 0);
        const stepGap = chunkHeight / steps;
        for (let i = 0; i < steps; i++) {
          const py = chunkBottom - (i + 0.55) * stepGap;
          const nextSide: 'left' | 'right' = this.lastSide === 'left' ? 'right' : 'left';
          this.lastSide = nextSide;

          const pw = this.range(118 - diff * 32, 156 - diff * 28);
          const px = nextSide === 'left' ? 0 : SHAFT_WIDTH - pw;
          const isCrumble = altitude > 22 && this.rand() < 0.28 + diff * 0.34;
          const hasSpring = !isCrumble && this.rand() < 0.2;

          platforms.push({
            id: allocId(),
            x: px,
            y: py,
            w: pw,
            h: isCrumble ? 16 : 18,
            kind: isCrumble ? 'crumble' : 'solid',
            crumbleTimer: 0,
            crumbling: false,
            broken: false,
            shakePhase: 0,
            hasSpring,
            springX: hasSpring ? pw * 0.5 : 0,
            springCompress: 0,
            seed: this.rand(),
            ledgeSide: nextSide,
          });

          // Place inviting stamina orb arc guiding the jump
          if (this.rand() < 0.72) {
            const ox = nextSide === 'left' ? pw * 0.62 : SHAFT_WIDTH - pw * 0.62;
            const superOrb = this.rand() < 0.14;
            orbs.push({
              id: allocId(),
              x: ox,
              y: py - (hasSpring ? 96 : 44),
              radius: superOrb ? 13 : 10.5,
              collected: false,
              phase: this.rand() * Math.PI * 2,
              superOrb,
            });
          }
        }
      } else if (roll < 0.64) {
        // Archetype B: Central island crumbling bridges + spring pad launcher
        const y1 = chunkBottom - chunkHeight * 0.34;
        const y2 = chunkBottom - chunkHeight * 0.74;
        const cw1 = this.range(92 - diff * 18, 128 - diff * 20);
        const cx1 = this.range(58, SHAFT_WIDTH - cw1 - 58);
        const hasSpring1 = this.rand() < 0.36;
        const crumble1 = !hasSpring1 && altitude > 18 && this.rand() < 0.58;

        platforms.push({
          id: allocId(),
          x: cx1,
          y: y1,
          w: cw1,
          h: crumble1 ? 16 : 18,
          kind: crumble1 ? 'crumble' : 'solid',
          crumbleTimer: 0,
          crumbling: false,
          broken: false,
          shakePhase: 0,
          hasSpring: hasSpring1,
          springX: cw1 * 0.5,
          springCompress: 0,
          seed: this.rand(),
          ledgeSide: 'center',
        });

        // Vertical orb ribbon rewarding spring or wall-kick climb
        const orbCount = hasSpring1 ? 3 : 2;
        for (let k = 0; k < orbCount; k++) {
          const superOrb = k === orbCount - 1 && hasSpring1 && this.rand() < 0.4;
          orbs.push({
            id: allocId(),
            x: cx1 + cw1 * 0.5 + (k % 2 === 0 ? -12 : 12),
            y: y1 - 46 - k * 48,
            radius: superOrb ? 13 : 10.5,
            collected: false,
            phase: this.rand() * Math.PI * 2,
            superOrb,
          });
        }

        // Flanking upper platform
        const side: 'left' | 'right' = cx1 + cw1 * 0.5 < SHAFT_WIDTH * 0.5 ? 'right' : 'left';
        const cw2 = this.range(96 - diff * 22, 134 - diff * 22);
        const px2 = side === 'left' ? 0 : SHAFT_WIDTH - cw2;
        const crumble2 = altitude > 25 && this.rand() < 0.38 + diff * 0.28;
        platforms.push({
          id: allocId(),
          x: px2,
          y: y2,
          w: cw2,
          h: crumble2 ? 16 : 18,
          kind: crumble2 ? 'crumble' : 'solid',
          crumbleTimer: 0,
          crumbling: false,
          broken: false,
          shakePhase: 0,
          hasSpring: false,
          springX: 0,
          springCompress: 0,
          seed: this.rand(),
          ledgeSide: side,
        });
        this.lastSide = side;
      } else {
        // Archetype C: Pure wall-jump chimney with diagonal stamina orb ribbon & rest ledge at top
        const orbCount = 3;
        const startLeft = this.lastSide === 'right';
        for (let i = 0; i < orbCount; i++) {
          const t = (i + 0.5) / orbCount;
          const ox = startLeft
            ? 85 + (i % 2 === 0 ? 0 : SHAFT_WIDTH - 170)
            : SHAFT_WIDTH - 85 - (i % 2 === 0 ? 0 : SHAFT_WIDTH - 170);
          const superOrb = i === 1 && this.rand() < 0.28;
          orbs.push({
            id: allocId(),
            x: ox,
            y: chunkBottom - t * chunkHeight * 0.85,
            radius: superOrb ? 13 : 10.5,
            collected: false,
            phase: this.rand() * Math.PI * 2,
            superOrb,
          });
        }

        // Rest or crumble ledge near the top of the chimney (especially safe if gap exists)
        if (gapSide === null || this.rand() < 0.8) {
          const w = this.range(98, 136 - diff * 20);
          const side: 'left' | 'right' =
            gapSide === 'left'
              ? 'right'
              : gapSide === 'right'
              ? 'left'
              : this.rand() < 0.5
              ? 'left'
              : 'right';
          const px = side === 'left' ? 0 : SHAFT_WIDTH - w;
          const hasSpring = this.rand() < 0.34;
          const crumble = !hasSpring && this.rand() < 0.32 + diff * 0.22;

          platforms.push({
            id: allocId(),
            x: px,
            y: chunkTop + 42,
            w,
            h: crumble ? 16 : 18,
            kind: crumble ? 'crumble' : 'solid',
            crumbleTimer: 0,
            crumbling: false,
            broken: false,
            shakePhase: 0,
            hasSpring,
            springX: w * 0.5,
            springCompress: 0,
            seed: this.rand(),
            ledgeSide: side,
          });
          this.lastSide = side;
        }
      }

      this.topY = chunkTop;
    }

    return { platforms, walls, orbs };
  }
}
