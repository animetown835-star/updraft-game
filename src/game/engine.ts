import {
  AIR_ACCEL,
  AIR_DRAG,
  AIR_MAX_SPEED,
  COMBO_WINDOW,
  COYOTE_TIME,
  CRUMBLE_DURATION,
  FALL_GRAVITY_MULT,
  GRAVITY,
  JUMP_BUFFER_TIME,
  JUMP_VY,
  LAVA_BASE_SPEED,
  LAVA_MAX_SPEED,
  LAVA_RUBBERBAND_DIST,
  LAVA_START_Y,
  MAX_FALL_SPEED,
  MAX_FLOATING_TEXTS,
  MAX_PARTICLES,
  MAX_STAMINA,
  ORB_AIR_BOOST_VY,
  PALETTE,
  PIXELS_PER_METER,
  PLAYER_H,
  PLAYER_W,
  RUN_SPEED,
  SHAFT_WIDTH,
  SIDE_SPRING_VX,
  SIDE_SPRING_VY,
  SPRING_VY,
  STAMINA_GROUND_REFILL,
  STAMINA_JUMP_COST,
  STAMINA_LOW_THRESHOLD,
  STAMINA_ORB_RESTORE,
  STAMINA_SLIDE_DRAIN,
  STAMINA_SUPER_ORB_RESTORE,
  STAMINA_WALL_JUMP_COST,
  STORAGE_KEY_SCORES,
  WALL_COYOTE_TIME,
  WALL_FRICTION_DAMP,
  WALL_JUMP_VX,
  WALL_JUMP_VY,
  WALL_LOCK_TIME,
  WALL_SLIDE_MAX_SPEED,
  WALL_SLIDE_TIRED_SPEED,
  getZoneName,
} from './constants';
import { LevelGenerator } from './levelGen';
import { renderGame } from './renderer';
import { SoundEngine } from './sound';
import {
  BgBuilding,
  CloudWisp,
  FloatingText,
  GamePhase,
  HighScoreRecord,
  HudSnapshot,
  Particle,
  Platform,
  Player,
  StaminaOrb,
  WallSegment,
} from './types';

function loadScores(): HighScoreRecord {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_SCORES);
    if (!raw) return { bestAltitude: 0, bestScore: 0, bestCombo: 0 };
    const parsed = JSON.parse(raw) as Partial<HighScoreRecord>;
    return {
      bestAltitude: typeof parsed.bestAltitude === 'number' ? parsed.bestAltitude : 0,
      bestScore: typeof parsed.bestScore === 'number' ? parsed.bestScore : 0,
      bestCombo: typeof parsed.bestCombo === 'number' ? parsed.bestCombo : 0,
    };
  } catch {
    return { bestAltitude: 0, bestScore: 0, bestCombo: 0 };
  }
}

function saveScores(record: HighScoreRecord): void {
  try {
    localStorage.setItem(STORAGE_KEY_SCORES, JSON.stringify(record));
  } catch {
    // ignore storage failures
  }
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private sound = new SoundEngine();
  private generator = new LevelGenerator();
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private rafId: number | null = null;
  private lastTime = 0;
  private time = 0;
  private hudEmitTimer = 0;

  private width = 800;
  private height = 600;
  private dpr = 1;
  private scale = 1;
  private offsetX = 0;

  private phase: GamePhase = 'TITLE';
  private cameraY = -300;
  private shakeMag = 0;
  private shakeX = 0;
  private shakeY = 0;
  private hitstopTimer = 0;

  private lavaY = LAVA_START_Y;
  private highestY = 0;
  private altitude = 0;
  private lastMilestone = 0;
  private score = 0;
  private orbScore = 0;
  private orbsCollected = 0;
  private combo = 0;
  private maxCombo = 0;
  private comboTimer = 0;
  private isNewBest = false;
  private scores: HighScoreRecord = loadScores();

  private player: Player;
  private platforms: Platform[] = [];
  private walls: WallSegment[] = [];
  private orbs: StaminaOrb[] = [];
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private buildings: BgBuilding[] = [];
  private clouds: CloudWisp[] = [];
  private stars: Array<{ x: number; y: number; size: number; phase: number }> = [];

  private heldLeft = false;
  private heldRight = false;
  private touchLeft = false;
  private touchRight = false;
  private jumpJustPressed = false;
  private aiCooldown = 0;

  private lavaEmberTimer = 0;

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.onHudUpdate = onHudUpdate;

    // Pre-allocate pooled particles & floating text nodes (zero GC churn)
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 1,
        size: 3,
        color: '#fff',
        gravity: 0,
        rot: 0,
        vrot: 0,
        shape: 'circle',
      });
    }
    for (let i = 0; i < MAX_FLOATING_TEXTS; i++) {
      this.floatingTexts.push({
        active: false,
        x: 0,
        y: 0,
        vy: 0,
        text: '',
        color: '#fff',
        life: 0,
        maxLife: 1,
        scale: 1,
      });
    }

    this.initScenery();
    this.player = this.createPlayer();
    this.resetWorld(true);
    this.resize();
    this.bindEvents();
    this.emitHud();
  }

  private initScenery(): void {
    this.buildings = [];
    // Far layer skyline silhouettes
    for (let i = 0; i < 16; i++) {
      this.buildings.push({
        x: i / 15 + (Math.random() - 0.5) * 0.04,
        w: 68 + Math.random() * 88,
        h: 220 + Math.random() * 260,
        layer: 0,
        hasAntenna: Math.random() < 0.45,
        hasWaterTank: false,
        windowSeed: Math.random() * 100,
        tint: Math.random(),
      });
    }
    // Mid layer buildings
    for (let i = 0; i < 11; i++) {
      this.buildings.push({
        x: i / 10 + (Math.random() - 0.5) * 0.05,
        w: 84 + Math.random() * 105,
        h: 160 + Math.random() * 220,
        layer: 1,
        hasAntenna: Math.random() < 0.5,
        hasWaterTank: Math.random() < 0.45,
        windowSeed: Math.random() * 100,
        tint: Math.random(),
      });
    }

    this.clouds = [];
    for (let i = 0; i < 8; i++) {
      this.clouds.push({
        x: Math.random(),
        y: Math.random(),
        w: 190 + Math.random() * 220,
        h: 34 + Math.random() * 44,
        speed: 6 + Math.random() * 14,
        alpha: 0.06 + Math.random() * 0.07,
      });
    }

    this.stars = [];
    for (let i = 0; i < 65; i++) {
      this.stars.push({
        x: Math.random(),
        y: Math.random(),
        size: Math.random() < 0.2 ? 2.4 : 1.5,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private createPlayer(): Player {
    const startX = SHAFT_WIDTH * 0.5 - PLAYER_W * 0.5;
    const startY = -PLAYER_H;
    const scarf = Array.from({ length: 7 }, (_, i) => ({
      x: startX + PLAYER_W * 0.5 - i * 5,
      y: startY + 10,
    }));
    return {
      x: startX,
      y: startY,
      w: PLAYER_W,
      h: PLAYER_H,
      vx: 0,
      vy: 0,
      facing: 1,
      grounded: true,
      onWall: 0,
      lastWall: 0,
      coyoteTimer: COYOTE_TIME,
      wallCoyoteTimer: 0,
      jumpBufferTimer: 0,
      wallLockTimer: 0,
      stamina: MAX_STAMINA,
      squashX: 1,
      squashY: 1,
      flipAngle: 0,
      flipVel: 0,
      runCycle: 0,
      wallSlideTime: 0,
      springBoostTimer: 0,
      lowStaminaFlash: 0,
      scarf,
      dead: false,
      deathTimer: 0,
      lastGroundId: -1,
    };
  }

  private resetWorld(isTitleAttract: boolean): void {
    this.generator.reset(isTitleAttract ? 4242 : Date.now());
    const slice = this.generator.createInitialWorld();
    this.platforms = slice.platforms;
    this.walls = slice.walls;
    this.orbs = slice.orbs;

    this.player = this.createPlayer();
    this.player.facing = 1;

    this.lavaY = LAVA_START_Y + (isTitleAttract ? 140 : 0);
    this.highestY = 0;
    this.altitude = 0;
    this.lastMilestone = 0;
    this.score = 0;
    this.orbScore = 0;
    this.orbsCollected = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.isNewBest = false;
    this.shakeMag = 0;
    this.hitstopTimer = 0;
    this.jumpJustPressed = false;
    this.aiCooldown = 0.28;

    // Position camera nicely showing runner near lower third with climb sky ahead
    this.cameraY = this.player.y - (this.height / Math.max(0.5, this.scale)) * 0.64;

    for (const pt of this.particles) pt.active = false;
    for (const ft of this.floatingTexts) ft.active = false;
    this.sound.updateWallSlide(0);
  }

  start(): void {
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      const dt = Math.min(rawDt, 0.05);

      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.sound.updateWallSlide(0);
    this.unbindEvents();
  }

  startGame(): void {
    this.sound.unlock();
    this.phase = 'PLAYING';
    this.heldLeft = false;
    this.heldRight = false;
    this.touchLeft = false;
    this.touchRight = false;
    this.resetWorld(false);
    // Give the player an immediate energetic first hop cue? No, wait for their first jump or let them auto-run on the wide roof slab!
    this.emitHud();
  }

  togglePause(): void {
    if (this.phase === 'PLAYING') {
      this.phase = 'PAUSED';
      this.sound.updateWallSlide(0);
      this.emitHud();
    } else if (this.phase === 'PAUSED') {
      this.phase = 'PLAYING';
      this.lastTime = performance.now();
      this.emitHud();
    }
  }

  returnToTitle(): void {
    this.phase = 'TITLE';
    this.resetWorld(true);
    this.emitHud();
  }

  toggleMute(): boolean {
    const muted = this.sound.toggleMute();
    this.emitHud();
    return muted;
  }

  triggerJumpInput(): void {
    this.sound.unlock();
    if (this.phase === 'TITLE') {
      this.startGame();
      return;
    }
    if (this.phase === 'GAME_OVER') {
      this.startGame();
      return;
    }
    if (this.phase === 'PLAYING') {
      this.jumpJustPressed = true;
    }
  }

  setTouchSteer(dir: 'left' | 'right', active: boolean): void {
    if (dir === 'left') this.touchLeft = active;
    else this.touchRight = active;
  }

  private handleResize = (): void => {
    this.resize();
  };

  private resize(): void {
    const parent = this.canvas.parentElement;
    this.width = parent ? parent.clientWidth : window.innerWidth;
    this.height = parent ? parent.clientHeight : window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;

    // Frame shaft cleanly across mobile portrait (360px+) and wide desktop (1440px+)
    const maxScaleByWidth = (this.width - 28) / SHAFT_WIDTH;
    const targetScaleByHeight = this.height / 760;
    this.scale = Math.max(0.72, Math.min(1.22, Math.min(maxScaleByWidth, Math.max(0.95, targetScaleByHeight))));
    this.offsetX = (this.width - SHAFT_WIDTH * this.scale) * 0.5;
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      code === 'Space' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }

    if (e.repeat) return;

    if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'PLAYING' || this.phase === 'PAUSED') {
        this.togglePause();
      }
      return;
    }

    if (code === 'KeyM') {
      this.toggleMute();
      return;
    }

    if (this.phase === 'TITLE' && (code === 'Enter' || code === 'Space')) {
      this.startGame();
      return;
    }

    if (this.phase === 'GAME_OVER' && (code === 'Enter' || code === 'Space' || code === 'KeyR')) {
      this.startGame();
      return;
    }

    if (code === 'KeyR' && this.phase === 'PLAYING') {
      this.startGame();
      return;
    }

    if (code === 'ArrowLeft' || code === 'KeyA') this.heldLeft = true;
    if (code === 'ArrowRight' || code === 'KeyD') this.heldRight = true;
    if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
      this.sound.unlock();
      if (this.phase === 'PLAYING') this.jumpJustPressed = true;
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    const code = e.code;
    if (code === 'ArrowLeft' || code === 'KeyA') this.heldLeft = false;
    if (code === 'ArrowRight' || code === 'KeyD') this.heldRight = false;
  };

  private handleBlur = (): void => {
    this.heldLeft = false;
    this.heldRight = false;
    this.touchLeft = false;
    this.touchRight = false;
    this.sound.updateWallSlide(0);
  };

  private handleVisibility = (): void => {
    if (document.hidden && this.phase === 'PLAYING') {
      this.togglePause();
    }
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibility);
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibility);
  }

  private hasWallAt(side: 'left' | 'right', yTop: number, yBottom: number): WallSegment | null {
    for (let i = 0; i < this.walls.length; i++) {
      const w = this.walls[i];
      if (w.side !== side) continue;
      if (yBottom > w.yTop && yTop < w.yBottom) {
        return w;
      }
    }
    return null;
  }

  private update(dt: number): void {
    this.time += dt;

    if (this.phase === 'PAUSED') return;

    // Decaying camera shake always updates smoothly
    if (this.shakeMag > 0.05) {
      this.shakeX = (Math.random() - 0.5) * 2 * this.shakeMag;
      this.shakeY = (Math.random() - 0.5) * 2 * this.shakeMag;
      this.shakeMag *= Math.exp(-14 * dt);
    } else {
      this.shakeMag = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }

    // Brief hitstop freeze-frame for punchy impacts (springs & lava impact)
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updateParticles(dt * 0.25);
      return;
    }

    // Title screen runs a live autonomous parkour demo
    if (this.phase === 'TITLE') {
      this.updateAttractAI(dt);
    }

    if (this.phase === 'PLAYING' || this.phase === 'TITLE') {
      this.updatePlayer(dt);
      this.updatePlatforms(dt);
      this.updateOrbs(dt);
      this.updateLava(dt);
      this.updateCamera(dt);
      this.maintainWorldGeneration();
    } else if (this.phase === 'GAME_OVER') {
      this.player.deathTimer += dt;
    }

    this.updateParticles(dt);
    this.updateFloatingTexts(dt);

    // Emit rising embers from magma surface
    this.lavaEmberTimer -= dt;
    if (this.lavaEmberTimer <= 0) {
      this.lavaEmberTimer = 0.085;
      const ex = Math.random() * SHAFT_WIDTH;
      this.spawnParticle(
        ex,
        this.lavaY - 2,
        (Math.random() - 0.5) * 42,
        -65 - Math.random() * 110,
        0.7 + Math.random() * 0.7,
        2.2 + Math.random() * 2.5,
        Math.random() < 0.4 ? '#fff3a8' : '#ff7b24',
        -25,
        'circle'
      );
    }

    // Throttle React HUD updates (~18 Hz) to keep simulation buttery
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.055) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private updateAttractAI(dt: number): void {
    const p = this.player;
    this.aiCooldown -= dt;
    if (this.aiCooldown > 0) return;

    if (p.onWall !== 0) {
      this.jumpJustPressed = true;
      this.aiCooldown = 0.24 + Math.random() * 0.16;
    } else if (p.grounded && (p.x < 46 || p.x + p.w > SHAFT_WIDTH - 46 || Math.random() < 0.08)) {
      this.jumpJustPressed = true;
      this.aiCooldown = 0.32;
    } else if (!p.grounded && p.y > this.lavaY - 190) {
      this.jumpJustPressed = true;
      this.aiCooldown = 0.2;
    }

    // Seamlessly loop attract runner if it ever hits lava
    if (p.dead || p.y > this.lavaY - 10) {
      this.resetWorld(true);
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    if (p.dead) return;

    // Input buffer handling
    if (this.jumpJustPressed) {
      p.jumpBufferTimer = JUMP_BUFFER_TIME;
      this.jumpJustPressed = false;
    } else if (p.jumpBufferTimer > 0) {
      p.jumpBufferTimer -= dt;
    }

    // Timers
    if (p.coyoteTimer > 0) p.coyoteTimer -= dt;
    if (p.wallCoyoteTimer > 0) p.wallCoyoteTimer -= dt;
    if (p.wallLockTimer > 0) p.wallLockTimer -= dt;
    if (p.springBoostTimer > 0) p.springBoostTimer -= dt;

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
      }
    }

    const steerLeft = this.phase === 'PLAYING' && (this.heldLeft || this.touchLeft);
    const steerRight = this.phase === 'PLAYING' && (this.heldRight || this.touchRight);
    const inputX = (steerRight ? 1 : 0) - (steerLeft ? 1 : 0);

    // Horizontal motion
    if (p.grounded) {
      // Auto-stride forward effortlessly OR obey manual steering
      const desiredDir = inputX !== 0 ? inputX : p.facing;
      p.facing = desiredDir > 0 ? 1 : -1;
      const targetVx = desiredDir * RUN_SPEED;
      p.vx += (targetVx - p.vx) * Math.min(1, 16 * dt);
      p.runCycle += Math.abs(p.vx) * dt * 0.068;
      p.stamina = Math.min(MAX_STAMINA, p.stamina + STAMINA_GROUND_REFILL * dt);
    } else if (p.wallLockTimer <= 0) {
      if (inputX !== 0) {
        p.vx += inputX * AIR_ACCEL * dt;
        p.vx = Math.max(-AIR_MAX_SPEED, Math.min(AIR_MAX_SPEED, p.vx));
        p.facing = inputX > 0 ? 1 : -1;
      } else {
        // Gentle air drag preserves strong wall-kick arcs
        p.vx *= Math.max(0, 1 - AIR_DRAG * dt);
      }
    }

    // Execute buffered Jump / Wall-Jump
    if (p.jumpBufferTimer > 0) {
      const lowPenalty = p.stamina <= 1 ? 0.86 : 1;

      if (p.coyoteTimer > 0) {
        // Ground jump (with coyote grace)
        p.vy = JUMP_VY * lowPenalty;
        p.grounded = false;
        p.coyoteTimer = 0;
        p.jumpBufferTimer = 0;
        p.stamina = Math.max(0, p.stamina - STAMINA_JUMP_COST);
        p.squashX = 0.74;
        p.squashY = 1.28;
        p.flipAngle = 0;
        p.flipVel = 0;
        if (this.phase === 'PLAYING') this.sound.playJump();
        this.spawnBurst(p.x + p.w * 0.5, p.y + p.h, 7, '#e2d8c7', 110, 0, -40);
      } else if (p.onWall !== 0 || p.wallCoyoteTimer > 0) {
        // Wall-Kick jump launching upward and across shaft!
        const wallDir = p.onWall !== 0 ? p.onWall : p.lastWall;
        const kickDir = wallDir === -1 ? 1 : -1;
        p.vx = kickDir * WALL_JUMP_VX;
        p.vy = WALL_JUMP_VY * lowPenalty;
        p.facing = kickDir;
        p.onWall = 0;
        p.wallCoyoteTimer = 0;
        p.wallLockTimer = WALL_LOCK_TIME;
        p.jumpBufferTimer = 0;
        p.stamina = Math.max(0, p.stamina - STAMINA_WALL_JUMP_COST);
        p.squashX = 0.7;
        p.squashY = 1.32;
        p.flipVel = kickDir * 12.5;
        p.wallSlideTime = 0;
        this.shakeMag = Math.max(this.shakeMag, 2.2);
        if (this.phase === 'PLAYING') this.sound.playWallJump();

        const wx = wallDir === -1 ? 2 : SHAFT_WIDTH - 2;
        this.spawnBurst(wx, p.y + p.h * 0.5, 9, '#ebe0cf', 165, kickDir * 60, -50);
      }
    }

    // Vertical gravity & wall friction
    const gravMult = p.vy > 0 ? FALL_GRAVITY_MULT : 1;
    p.vy += GRAVITY * gravMult * dt;

    if (p.onWall !== 0 && !p.grounded && p.vy > 0) {
      // Wall friction: strong grip when rested, slips faster when exhausted
      const tiredFactor = p.stamina < STAMINA_LOW_THRESHOLD ? 1 - p.stamina / STAMINA_LOW_THRESHOLD : 0;
      const slideCap = WALL_SLIDE_MAX_SPEED + (WALL_SLIDE_TIRED_SPEED - WALL_SLIDE_MAX_SPEED) * tiredFactor;
      p.vy += (slideCap - p.vy) * Math.min(1, WALL_FRICTION_DAMP * dt);
      p.vy = Math.min(p.vy, slideCap);
      p.wallSlideTime += dt;
      p.stamina = Math.max(0, p.stamina - STAMINA_SLIDE_DRAIN * dt);

      // Friction chalk/spark particles
      if (Math.random() < (tiredFactor > 0.3 ? 0.55 : 0.28)) {
        const sx = p.onWall === -1 ? 1 : SHAFT_WIDTH - 1;
        this.spawnParticle(
          sx,
          p.y + p.h * 0.65,
          -p.onWall * (18 + Math.random() * 44),
          -20 - Math.random() * 35,
          0.26 + Math.random() * 0.2,
          tiredFactor > 0.3 ? 2.6 : 2.2,
          tiredFactor > 0.3 ? '#ff9d54' : '#e6ddd0',
          120,
          tiredFactor > 0.3 ? 'spark' : 'circle'
        );
      }

      if (this.phase === 'PLAYING') {
        this.sound.updateWallSlide(Math.min(1, Math.abs(p.vy) / 210));
      }
    } else {
      p.vy = Math.min(p.vy, MAX_FALL_SPEED);
      p.wallSlideTime = 0;
      if (this.phase === 'PLAYING') this.sound.updateWallSlide(0);
    }

    // Horizontal step & wall collisions
    const prevY = p.y;
    const prevBottom = p.y + p.h;
    p.x += p.vx * dt;

    let touchingWall: -1 | 0 | 1 = 0;
    if (p.x <= 0) {
      const wall = this.hasWallAt('left', p.y + 4, p.y + p.h - 4);
      if (wall) {
        p.x = 0;
        if (wall.hasSpringPad && Math.abs(p.y + p.h * 0.5 - wall.springY) < 34) {
          // Side-wall spring pad mega bounce!
          this.triggerSideSpring(wall, 1);
        } else {
          if (p.grounded) {
            p.facing = 1;
            p.vx = Math.abs(p.vx) * 0.4;
          } else {
            touchingWall = -1;
            if (p.vx < -180) {
              p.squashX = 0.72;
              p.squashY = 1.24;
              this.spawnBurst(2, p.y + p.h * 0.5, 5, '#e8dfd1', 90, 40, 0);
            }
            p.vx = 0;
            p.facing = 1;
          }
        }
      } else if (p.x < -12) {
        // Bounced into a brief skyline gap: gently deflect back inward so player never falls out of world
        p.x = -12;
        p.vx = Math.max(95, -p.vx * 0.45);
        p.facing = 1;
      }
    } else if (p.x + p.w >= SHAFT_WIDTH) {
      const wall = this.hasWallAt('right', p.y + 4, p.y + p.h - 4);
      if (wall) {
        p.x = SHAFT_WIDTH - p.w;
        if (wall.hasSpringPad && Math.abs(p.y + p.h * 0.5 - wall.springY) < 34) {
          this.triggerSideSpring(wall, -1);
        } else {
          if (p.grounded) {
            p.facing = -1;
            p.vx = -Math.abs(p.vx) * 0.4;
          } else {
            touchingWall = 1;
            if (p.vx > 180) {
              p.squashX = 0.72;
              p.squashY = 1.24;
              this.spawnBurst(SHAFT_WIDTH - 2, p.y + p.h * 0.5, 5, '#e8dfd1', 90, -40, 0);
            }
            p.vx = 0;
            p.facing = -1;
          }
        }
      } else if (p.x + p.w > SHAFT_WIDTH + 12) {
        p.x = SHAFT_WIDTH + 12 - p.w;
        p.vx = Math.min(-95, -p.vx * 0.45);
        p.facing = -1;
      }
    }

    p.onWall = touchingWall;
    if (touchingWall !== 0) {
      p.lastWall = touchingWall;
      p.wallCoyoteTimer = WALL_COYOTE_TIME;
      p.flipAngle = 0;
      p.flipVel = 0;
    }

    // Vertical step & one-way platform landing collisions
    p.y += p.vy * dt;
    const newBottom = p.y + p.h;
    const wasGrounded = p.grounded;
    p.grounded = false;

    if (p.vy >= 0) {
      for (let i = 0; i < this.platforms.length; i++) {
        const pl = this.platforms[i];
        if (pl.broken) continue;
        // Horizontal overlap (generous 2px forgiveness)
        if (p.x + p.w <= pl.x + 2 || p.x >= pl.x + pl.w - 2) continue;

        // Check one-way top crossing
        if (prevBottom <= pl.y + 10 && newBottom >= pl.y) {
          // Spring pad hit?
          if (pl.hasSpring && Math.abs(p.x + p.w * 0.5 - (pl.x + pl.springX)) < 31) {
            p.y = pl.y - p.h;
            this.triggerPlatformSpring(pl);
            break;
          }

          const impactSpeed = p.vy;
          p.y = pl.y - p.h;
          p.vy = 0;
          p.grounded = true;
          p.coyoteTimer = COYOTE_TIME;
          p.onWall = 0;
          p.flipAngle = 0;
          p.flipVel = 0;

          if (!wasGrounded) {
            const strength = Math.min(1, impactSpeed / 640);
            p.squashX = 1 + 0.34 * strength;
            p.squashY = 1 - 0.28 * strength;
            if (this.phase === 'PLAYING') this.sound.playLand(strength);
            this.spawnBurst(p.x + p.w * 0.5, pl.y, Math.round(5 + strength * 5), '#d8cfc0', 85, 0, -25);
          }

          if (pl.kind === 'crumble' && !pl.crumbling) {
            pl.crumbling = true;
            pl.crumbleTimer = CRUMBLE_DURATION;
            if (this.phase === 'PLAYING') this.sound.playCrumbleStart();
            this.spawnBurst(p.x + p.w * 0.5, pl.y + 6, 4, '#d99a6c', 60, 0, 20);
          }
          break;
        }
      }
    }

    // Track if player missed standing on a ledge but is slightly below while moving smoothly
    if (!wasGrounded && p.grounded && p.lastGroundId === -1) {
      p.lastGroundId = 1;
    } else if (!p.grounded && wasGrounded) {
      p.lastGroundId = -1;
    }

    // Flip animation decay
    if (Math.abs(p.flipVel) > 0.1) {
      p.flipAngle += p.flipVel * dt;
      if (Math.abs(p.flipAngle) >= Math.PI * 2) {
        p.flipAngle = 0;
        p.flipVel = 0;
      }
    } else {
      p.flipAngle *= Math.exp(-16 * dt);
    }

    // Springy squash & stretch return to (1,1)
    p.squashX += (1 - p.squashX) * Math.min(1, 14 * dt);
    p.squashY += (1 - p.squashY) * Math.min(1, 14 * dt);

    // Update trailing scarf physics chain
    this.updateScarf(p, dt);

    // Update altitude & score
    if (p.y < this.highestY) {
      this.highestY = p.y;
      const newAlt = Math.floor(-this.highestY / PIXELS_PER_METER);
      if (newAlt > this.altitude) {
        this.altitude = newAlt;
        // Milestone celebration every 50m
        if (this.phase === 'PLAYING' && Math.floor(this.altitude / 50) > Math.floor(this.lastMilestone / 50)) {
          this.lastMilestone = Math.floor(this.altitude / 50) * 50;
          this.sound.playMilestone();
          this.spawnFloatingText(SHAFT_WIDTH * 0.5, p.y - 44, `${this.lastMilestone}m!`, '#ffd573', 1.35);
          this.spawnRing(SHAFT_WIDTH * 0.5, p.y - 24, '#ffd573', 18);
        }
      }
      this.score = this.altitude * 10 + this.orbScore;
    }

    // Lava death check
    if (prevY < this.lavaY + 40 && p.y + p.h * 0.72 >= this.lavaY) {
      if (this.phase === 'TITLE') {
        this.resetWorld(true);
      } else {
        this.triggerGameOver();
      }
    }
  }

  private triggerPlatformSpring(pl: Platform): void {
    const p = this.player;
    pl.springCompress = 1;
    p.vy = SPRING_VY;
    p.grounded = false;
    p.onWall = 0;
    p.coyoteTimer = 0;
    p.springBoostTimer = 0.55;
    p.stamina = Math.min(MAX_STAMINA, p.stamina + 18);
    p.squashX = 0.62;
    p.squashY = 1.44;
    p.flipVel = p.facing * 14;
    this.hitstopTimer = 0.036;
    this.shakeMag = Math.max(this.shakeMag, 6.2);

    if (this.phase === 'PLAYING') {
      this.sound.playSpring();
      this.orbScore += 30;
      this.score = this.altitude * 10 + this.orbScore;
      this.spawnFloatingText(pl.x + pl.springX, pl.y - 28, 'BOOST!', '#5ef2c5', 1.2);
    }
    this.spawnRing(pl.x + pl.springX, pl.y - 8, '#38d39f', 12);
    this.spawnBurst(pl.x + pl.springX, pl.y - 4, 14, '#5ef2c5', 220, 0, -140);
  }

  private triggerSideSpring(wall: WallSegment, launchDir: 1 | -1): void {
    const p = this.player;
    wall.springCompress = 1;
    p.vx = launchDir * SIDE_SPRING_VX;
    p.vy = SIDE_SPRING_VY;
    p.facing = launchDir;
    p.onWall = 0;
    p.wallLockTimer = 0.14;
    p.springBoostTimer = 0.52;
    p.stamina = Math.min(MAX_STAMINA, p.stamina + 18);
    p.squashX = 0.65;
    p.squashY = 1.38;
    p.flipVel = launchDir * 15;
    this.hitstopTimer = 0.032;
    this.shakeMag = Math.max(this.shakeMag, 5.8);

    const sx = wall.side === 'left' ? 8 : SHAFT_WIDTH - 8;
    if (this.phase === 'PLAYING') {
      this.sound.playSpring();
      this.orbScore += 35;
      this.score = this.altitude * 10 + this.orbScore;
      this.spawnFloatingText(sx + launchDir * 44, wall.springY - 18, 'RICOCHET!', '#5ef2c5', 1.15);
    }
    this.spawnRing(sx, wall.springY, '#38d39f', 10);
    this.spawnBurst(sx, wall.springY, 12, '#5ef2c5', 210, launchDir * 120, -110);
  }

  private updateScarf(p: Player, dt: number): void {
    const anchorX = p.x + p.w * 0.5 - p.facing * 5;
    const anchorY = p.y + 10;
    p.scarf[0].x = anchorX;
    p.scarf[0].y = anchorY;

    const segLen = 5.4;
    for (let i = 1; i < p.scarf.length; i++) {
      const prev = p.scarf[i - 1];
      const cur = p.scarf[i];

      // Breeze opposite runner motion + flutter wave
      cur.x -= p.facing * 26 * dt;
      cur.y += (55 + Math.sin(this.time * 12 + i * 0.9) * 32) * dt;

      const dx = cur.x - prev.x;
      const dy = cur.y - prev.y;
      const dist = Math.hypot(dx, dy) || 0.001;
      if (dist > segLen) {
        cur.x = prev.x + (dx / dist) * segLen;
        cur.y = prev.y + (dy / dist) * segLen;
      }
    }
  }

  private updatePlatforms(dt: number): void {
    for (let i = 0; i < this.platforms.length; i++) {
      const pl = this.platforms[i];
      if (pl.springCompress > 0) {
        pl.springCompress = Math.max(0, pl.springCompress - dt * 5.2);
      }
      if (pl.crumbling && !pl.broken) {
        pl.crumbleTimer -= dt;
        // Occasional fine grit falls off during telegraph
        if (Math.random() < 0.45) {
          this.spawnParticle(
            pl.x + Math.random() * pl.w,
            pl.y + pl.h,
            (Math.random() - 0.5) * 28,
            25 + Math.random() * 40,
            0.35 + Math.random() * 0.25,
            3,
            '#c9855c',
            520,
            'rect'
          );
        }
        if (pl.crumbleTimer <= 0) {
          pl.broken = true;
          pl.crumbling = false;
          this.shakeMag = Math.max(this.shakeMag, 3.2);
          if (this.phase === 'PLAYING') this.sound.playCrumbleBreak();
          // Shatter debris chunks
          const count = Math.max(8, Math.round(pl.w / 14));
          for (let k = 0; k < count; k++) {
            this.spawnParticle(
              pl.x + (k + 0.5) * (pl.w / count),
              pl.y + pl.h * 0.5,
              (Math.random() - 0.5) * 140,
              -40 - Math.random() * 90,
              0.7 + Math.random() * 0.45,
              6 + Math.random() * 5,
              Math.random() < 0.5 ? '#b36b4c' : '#8a523c',
              760,
              'rect'
            );
          }
        }
      }
    }

    for (let i = 0; i < this.walls.length; i++) {
      if (this.walls[i].springCompress > 0) {
        this.walls[i].springCompress = Math.max(0, this.walls[i].springCompress - dt * 5.2);
      }
    }
  }

  private updateOrbs(dt: number): void {
    const p = this.player;
    const pcx = p.x + p.w * 0.5;
    const pcy = p.y + p.h * 0.5;

    for (let i = 0; i < this.orbs.length; i++) {
      const o = this.orbs[i];
      if (o.collected) continue;

      const bobY = o.y + Math.sin(this.time * 3.4 + o.phase) * 4.5;
      const dist = Math.hypot(pcx - o.x, pcy - bobY);
      if (dist < o.radius + 20) {
        o.collected = true;
        this.orbsCollected++;
        this.combo = this.comboTimer > 0 ? this.combo + 1 : 1;
        this.comboTimer = COMBO_WINDOW;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;

        const basePts = o.superOrb ? 100 : 50;
        const pts = basePts * Math.min(5, this.combo);
        this.orbScore += pts;
        this.score = this.altitude * 10 + this.orbScore;

        const restore = o.superOrb ? STAMINA_SUPER_ORB_RESTORE : STAMINA_ORB_RESTORE;
        p.stamina = Math.min(MAX_STAMINA, p.stamina + restore);

        // Reward mid-air orb catches with a subtle crisp vertical lift if descending!
        if (!p.grounded && p.vy > ORB_AIR_BOOST_VY) {
          p.vy = Math.min(p.vy, ORB_AIR_BOOST_VY);
        }

        if (this.phase === 'PLAYING') {
          this.sound.playOrb(this.combo, o.superOrb);
          const label = this.combo > 1 ? `+${pts} ×${Math.min(5, this.combo)}` : `+${pts}`;
          this.spawnFloatingText(o.x, bobY - 12, label, o.superOrb ? '#7efcd4' : '#ffcf6b', o.superOrb ? 1.15 : 1);
        }

        this.spawnRing(o.x, bobY, o.superOrb ? '#5ef2c5' : '#ffad33', 8);
        this.spawnBurst(o.x, bobY, o.superOrb ? 12 : 8, o.superOrb ? '#7efcd4' : '#ffcf6b', 160, 0, -30);
      }
    }
    void dt;
  }

  private updateLava(dt: number): void {
    const alt = this.altitude;
    const ramp = Math.min(1, alt / 460);
    let speed = LAVA_BASE_SPEED + (LAVA_MAX_SPEED - LAVA_BASE_SPEED) * Math.pow(ramp, 0.9);

    // Gentle grace during first 8m so player can orient immediately
    if (alt < 8 && this.phase === 'PLAYING') {
      speed *= 0.62;
    }

    // Rubber-band catch-up if player rockets far ahead via springs
    const dist = this.lavaY - (this.player.y + this.player.h);
    if (dist > LAVA_RUBBERBAND_DIST) {
      speed += (dist - LAVA_RUBBERBAND_DIST) * 0.62;
    }

    if (this.phase === 'TITLE') {
      // Keep magma visible near bottom edge during attract demo
      speed = Math.max(38, (dist - 230) * 0.45);
    }

    this.lavaY -= speed * dt;
  }

  private updateCamera(dt: number): void {
    const viewH = this.height / this.scale;
    // Place runner comfortably around 60% down screen (lots of sightline upward!)
    const targetY = this.player.y - viewH * 0.58 + Math.min(0, this.player.vy * 0.14);

    // Follow swiftly upward, gently downward so missed drops still show recovery walls
    const speed = targetY < this.cameraY ? 8.2 : 3.6;
    this.cameraY += (targetY - this.cameraY) * Math.min(1, speed * dt);

    // Prevent camera from dropping excessively far below lava
    const maxCamY = this.lavaY - viewH * 0.88;
    if (this.cameraY > maxCamY) {
      this.cameraY = maxCamY;
    }
  }

  private maintainWorldGeneration(): void {
    const viewH = this.height / this.scale;
    const needTop = this.cameraY - viewH * 1.4;
    if (this.generator.getTopY() > needTop) {
      const slice = this.generator.generateUpTo(needTop - 900);
      this.platforms.push(...slice.platforms);
      this.walls.push(...slice.walls);
      this.orbs.push(...slice.orbs);
    }

    // Prune far-behind entities below magma
    const pruneY = this.lavaY + 320;
    if (this.platforms.length > 90) {
      this.platforms = this.platforms.filter((p) => p.y < pruneY);
    }
    if (this.walls.length > 90) {
      this.walls = this.walls.filter((w) => w.yTop < pruneY);
    }
    if (this.orbs.length > 100) {
      this.orbs = this.orbs.filter((o) => !o.collected && o.y < pruneY);
    }
  }

  private triggerGameOver(): void {
    const p = this.player;
    p.dead = true;
    p.deathTimer = 0;
    this.phase = 'GAME_OVER';
    this.hitstopTimer = 0.055;
    this.shakeMag = 12;
    this.sound.playLavaDeath();

    this.spawnBurst(p.x + p.w * 0.5, this.lavaY - 4, 24, '#ff9436', 260, 0, -180);
    this.spawnBurst(p.x + p.w * 0.5, this.lavaY - 4, 14, '#fff3a8', 190, 0, -210);
    this.spawnRing(p.x + p.w * 0.5, this.lavaY - 2, '#ff6a26', 18);

    // Update persistent records
    let updated = false;
    if (this.altitude > this.scores.bestAltitude) {
      this.scores.bestAltitude = this.altitude;
      this.isNewBest = true;
      updated = true;
    }
    if (this.score > this.scores.bestScore) {
      this.scores.bestScore = this.score;
      this.isNewBest = true;
      updated = true;
    }
    if (this.maxCombo > this.scores.bestCombo) {
      this.scores.bestCombo = this.maxCombo;
      updated = true;
    }
    if (updated) saveScores(this.scores);

    this.emitHud();
  }

  private spawnParticle(
    x: number,
    y: number,
    vx: number,
    vy: number,
    maxLife: number,
    size: number,
    color: string,
    gravity: number,
    shape: Particle['shape']
  ): void {
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      if (!pt.active) {
        pt.active = true;
        pt.x = x;
        pt.y = y;
        pt.vx = vx;
        pt.vy = vy;
        pt.life = maxLife;
        pt.maxLife = maxLife;
        pt.size = size;
        pt.color = color;
        pt.gravity = gravity;
        pt.rot = Math.random() * Math.PI * 2;
        pt.vrot = (Math.random() - 0.5) * 10;
        pt.shape = shape;
        return;
      }
    }
  }

  private spawnBurst(
    x: number,
    y: number,
    count: number,
    color: string,
    speed: number,
    biasVx: number,
    biasVy: number
  ): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const sp = (0.35 + Math.random() * 0.65) * speed;
      this.spawnParticle(
        x,
        y,
        Math.cos(angle) * sp + biasVx,
        Math.sin(angle) * sp + biasVy,
        0.3 + Math.random() * 0.32,
        2.6 + Math.random() * 2.8,
        color,
        420,
        Math.random() < 0.35 ? 'spark' : 'circle'
      );
    }
  }

  private spawnRing(x: number, y: number, color: string, size: number): void {
    this.spawnParticle(x, y, 0, 0, 0.34, size, color, 0, 'ring');
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string, scale = 1): void {
    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) {
        ft.active = true;
        ft.x = x;
        ft.y = y;
        ft.vy = -58;
        ft.text = text;
        ft.color = color;
        ft.life = 0.85;
        ft.maxLife = 0.85;
        ft.scale = scale;
        return;
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        continue;
      }
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.rot += pt.vrot * dt;
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = 0; i < this.floatingTexts.length; i++) {
      const ft = this.floatingTexts[i];
      if (!ft.active) continue;
      ft.life -= dt;
      if (ft.life <= 0) {
        ft.active = false;
        continue;
      }
      ft.y += ft.vy * dt;
      ft.vy *= Math.exp(-3.2 * dt);
    }
  }

  private render(): void {
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    renderGame(this.ctx, {
      width: this.width,
      height: this.height,
      cameraY: this.cameraY,
      shakeX: this.shakeX,
      shakeY: this.shakeY,
      time: this.time,
      altitude: this.altitude,
      lavaY: this.lavaY,
      player: this.player,
      platforms: this.platforms,
      walls: this.walls,
      orbs: this.orbs,
      particles: this.particles,
      floatingTexts: this.floatingTexts,
      buildings: this.buildings,
      clouds: this.clouds,
      stars: this.stars,
      scale: this.scale,
      offsetX: this.offsetX,
    });
  }

  private emitHud(): void {
    const lavaDist = Math.max(0, Math.round((this.lavaY - (this.player.y + this.player.h)) / PIXELS_PER_METER));
    this.onHudUpdate({
      phase: this.phase,
      altitude: this.altitude,
      bestAltitude: this.scores.bestAltitude,
      score: this.score,
      bestScore: this.scores.bestScore,
      orbs: this.orbsCollected,
      stamina: Math.round(this.player.stamina),
      combo: this.combo,
      maxCombo: this.maxCombo,
      lavaDistance: lavaDist,
      muted: this.sound.isMuted(),
      isNewBest: this.isNewBest,
      zoneName: getZoneName(this.altitude),
    });
  }
}
