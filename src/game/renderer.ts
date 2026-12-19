import {
  PALETTE,
  PIXELS_PER_METER,
  SHAFT_WIDTH,
  STAMINA_LOW_THRESHOLD,
} from './constants';
import {
  BgBuilding,
  CloudWisp,
  FloatingText,
  Particle,
  Platform,
  Player,
  StaminaOrb,
  WallSegment,
} from './types';

export interface RenderState {
  width: number;
  height: number;
  cameraY: number;
  shakeX: number;
  shakeY: number;
  time: number;
  altitude: number;
  lavaY: number;
  player: Player;
  platforms: Platform[];
  walls: WallSegment[];
  orbs: StaminaOrb[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  buildings: BgBuilding[];
  clouds: CloudWisp[];
  stars: Array<{ x: number; y: number; size: number; phase: number }>;
  scale: number;
  offsetX: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpColor(c1: [number, number, number], c2: [number, number, number], t: number): string {
  const k = Math.max(0, Math.min(1, t));
  const r = Math.round(lerp(c1[0], c2[0], k));
  const g = Math.round(lerp(c1[1], c2[1], k));
  const b = Math.round(lerp(c1[2], c2[2], k));
  return `rgb(${r},${g},${b})`;
}

function sampleSkyPalette(altMeters: number): { top: string; mid: string; low: string; starAlpha: number } {
  // 0m: Warm golden dusk -> 180m: Rose crimson twilight -> 400m+: Deep cobalt stratosphere
  const duskTop: [number, number, number] = [44, 34, 62];
  const duskMid: [number, number, number] = [118, 56, 72];
  const duskLow: [number, number, number] = [228, 134, 76];

  const twiTop: [number, number, number] = [22, 30, 58];
  const twiMid: [number, number, number] = [72, 46, 82];
  const twiLow: [number, number, number] = [184, 86, 74];

  const nightTop: [number, number, number] = [8, 14, 32];
  const nightMid: [number, number, number] = [22, 38, 68];
  const nightLow: [number, number, number] = [56, 68, 96];

  if (altMeters < 200) {
    const t = altMeters / 200;
    return {
      top: lerpColor(duskTop, twiTop, t),
      mid: lerpColor(duskMid, twiMid, t),
      low: lerpColor(duskLow, twiLow, t),
      starAlpha: Math.max(0, (t - 0.35) * 0.65),
    };
  }
  const t = Math.min(1, (altMeters - 200) / 280);
  return {
    top: lerpColor(twiTop, nightTop, t),
    mid: lerpColor(twiMid, nightMid, t),
    low: lerpColor(twiLow, nightLow, t),
    starAlpha: 0.42 + t * 0.56,
  };
}

export function renderGame(ctx: CanvasRenderingContext2D, state: RenderState): void {
  const { width, height, cameraY, shakeX, shakeY, time, altitude, lavaY, scale, offsetX } = state;

  // 1. Altitude-reactive twilight sky
  const sky = sampleSkyPalette(altitude);
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, sky.top);
  grad.addColorStop(0.56, sky.mid);
  grad.addColorStop(1, sky.low);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle setting sun disc in lower sky (sinks gracefully as altitude climbs)
  const sunAlpha = Math.max(0, 1 - altitude / 240);
  if (sunAlpha > 0.02) {
    const sunX = width * 0.5;
    const sunY = height * 0.72 + altitude * 0.45;
    const sunR = Math.min(width, height) * 0.16;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, sunR * 0.15, sunX, sunY, sunR * 2.2);
    sunGlow.addColorStop(0, `rgba(255, 224, 158, ${0.55 * sunAlpha})`);
    sunGlow.addColorStop(0.45, `rgba(255, 146, 84, ${0.28 * sunAlpha})`);
    sunGlow.addColorStop(1, 'rgba(255, 120, 60, 0)');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(sunX - sunR * 2.4, sunY - sunR * 2.4, sunR * 4.8, sunR * 4.8);
  }

  // Stars fading in at higher altitude
  if (sky.starAlpha > 0.01) {
    ctx.fillStyle = '#fff8ea';
    for (let i = 0; i < state.stars.length; i++) {
      const s = state.stars[i];
      const twinkle = 0.55 + 0.45 * Math.sin(time * 2.1 + s.phase);
      ctx.globalAlpha = sky.starAlpha * twinkle;
      const sx = s.x * width;
      const sy = ((s.y * height + cameraY * -0.025) % height + height) % height;
      ctx.fillRect(sx, sy, s.size, s.size);
    }
    ctx.globalAlpha = 1;
  }

  // Soft drifting cloud wisps behind skyline
  for (let i = 0; i < state.clouds.length; i++) {
    const c = state.clouds[i];
    const cx = ((c.x * width + time * c.speed) % (width + c.w * 2)) - c.w;
    const cy = ((c.y * height - cameraY * 0.04) % (height + 160) + (height + 160)) % (height + 160) - 80;
    ctx.fillStyle = `rgba(255, 226, 200, ${c.alpha * (0.5 + 0.5 * Math.max(0.2, sunAlpha))})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, c.w * 0.5, c.h * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Parallax background cityscape (extends full screen width)
  drawCityscape(ctx, state, 0, sunAlpha);
  drawCityscape(ctx, state, 1, sunAlpha);

  // Subtle vertical haze inside the climbing shaft for clean figure-ground contrast
  const shaftLeftPx = offsetX;
  const shaftRightPx = offsetX + SHAFT_WIDTH * scale;
  const hazeGrad = ctx.createLinearGradient(shaftLeftPx, 0, shaftRightPx, 0);
  hazeGrad.addColorStop(0, 'rgba(12, 16, 24, 0.34)');
  hazeGrad.addColorStop(0.14, 'rgba(12, 16, 24, 0.08)');
  hazeGrad.addColorStop(0.86, 'rgba(12, 16, 24, 0.08)');
  hazeGrad.addColorStop(1, 'rgba(12, 16, 24, 0.34)');
  ctx.fillStyle = hazeGrad;
  ctx.fillRect(shaftLeftPx, 0, SHAFT_WIDTH * scale, height);

  // World-space transform
  ctx.save();
  ctx.translate(offsetX + shakeX * scale, -cameraY * scale + shakeY * scale);
  ctx.scale(scale, scale);

  const viewTop = cameraY - 120;
  const viewBottom = cameraY + height / scale + 160;

  // 3. Subtle altitude milestone hairlines across the shaft
  drawAltitudeMarkers(ctx, viewTop, viewBottom);

  // 4. Outer flanking brutalist walls (fill past viewport edges cleanly on desktop)
  const extraOuterLeft = Math.max(180, offsetX / scale + 80);
  const extraOuterRight = Math.max(180, (width - shaftRightPx) / scale + 80);
  drawWalls(ctx, state.walls, viewTop, viewBottom, extraOuterLeft, extraOuterRight, time);

  // 5. Platforms & crumbling tiles & spring pads
  drawPlatforms(ctx, state.platforms, viewTop, viewBottom, time);

  // 6. Collectible stamina orbs
  drawOrbs(ctx, state.orbs, viewTop, viewBottom, time);

  // 7. Player character + scarf trail
  drawPlayer(ctx, state.player, time);

  // 8. Pooled particles
  drawParticles(ctx, state.particles);

  // 9. Floating world popups (+50, SPRING!, etc.)
  drawFloatingTexts(ctx, state.floatingTexts);

  // 10. Rising molten lava / magma surge
  drawLava(ctx, lavaY, viewBottom, extraOuterLeft, extraOuterRight, time);

  ctx.restore();

  // 11. Screen-space lava danger heat vignette when magma gets close
  const distPx = lavaY - (state.player.y + state.player.h);
  const distMeters = Math.max(0, distPx / PIXELS_PER_METER);
  if (distMeters < 18 && !state.player.dead) {
    const heat = Math.pow(1 - distMeters / 18, 1.6);
    const pulse = 0.8 + 0.2 * Math.sin(time * 9);
    const vGrad = ctx.createLinearGradient(0, height * 0.58, 0, height);
    vGrad.addColorStop(0, 'rgba(255, 80, 28, 0)');
    vGrad.addColorStop(1, `rgba(255, 76, 28, ${0.34 * heat * pulse})`);
    ctx.fillStyle = vGrad;
    ctx.fillRect(0, height * 0.58, width, height * 0.42);
  }
}

function drawCityscape(
  ctx: CanvasRenderingContext2D,
  state: RenderState,
  layer: 0 | 1,
  sunAlpha: number
): void {
  const { width, height, cameraY, time, buildings } = state;
  const parallax = layer === 0 ? 0.08 : 0.18;
  const scrollShift = cameraY * parallax;

  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    if (b.layer !== layer) continue;

    const bw = Math.max(54, b.w * (width / 1200));
    const bx = b.x * width - bw * 0.5;
    const baseHeight = b.h * (height / 820);
    // Buildings rise out of the bottom and slowly sink downward as you ascend past rooftops
    const topY = height - baseHeight - Math.min(scrollShift * -0.45, -140) + Math.max(0, -cameraY * parallax * 0.55);
    const clampedTopY = Math.min(height + 60, topY);

    if (clampedTopY > height) continue;

    // Atmosphere tint
    if (layer === 0) {
      ctx.fillStyle = sunAlpha > 0.3 ? `rgba(42, 34, 52, ${0.58 + b.tint * 0.14})` : `rgba(18, 24, 42, ${0.65 + b.tint * 0.15})`;
    } else {
      ctx.fillStyle = sunAlpha > 0.3 ? `rgba(28, 26, 38, ${0.84 + b.tint * 0.1})` : `rgba(14, 18, 30, ${0.88 + b.tint * 0.1})`;
    }

    ctx.fillRect(bx, clampedTopY, bw, height - clampedTopY + 12);

    // Subtle rim highlight along upper edge
    ctx.fillStyle = sunAlpha > 0.25 ? 'rgba(255, 190, 128, 0.14)' : 'rgba(160, 195, 255, 0.1)';
    ctx.fillRect(bx, clampedTopY, bw, 2);

    // Water tank / rooftop props on mid layer
    if (layer === 1 && b.hasWaterTank && bw > 70) {
      ctx.fillRect(bx + bw * 0.16, clampedTopY - 18, 18, 14);
      ctx.fillRect(bx + bw * 0.16 + 3, clampedTopY - 4, 2, 4);
      ctx.fillRect(bx + bw * 0.16 + 13, clampedTopY - 4, 2, 4);
    }

    // Antenna + blinking red aviation beacon
    if (b.hasAntenna) {
      const ax = bx + bw * 0.5;
      const ah = layer === 0 ? 28 : 42;
      ctx.fillStyle = layer === 0 ? 'rgba(42, 34, 52, 0.65)' : 'rgba(28, 26, 38, 0.9)';
      ctx.fillRect(ax - 1, clampedTopY - ah, 2, ah);
      const blink = Math.sin(time * 2.5 + b.windowSeed * 12) > 0.45;
      if (blink) {
        ctx.fillStyle = '#ff5a4a';
        ctx.beginPath();
        ctx.arc(ax, clampedTopY - ah, layer === 0 ? 1.8 : 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Warm lit window grid
    const cols = Math.floor((bw - 12) / 14);
    const rows = Math.min(24, Math.floor((height - clampedTopY - 16) / 18));
    if (cols > 0 && rows > 0) {
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const hash = Math.sin(b.windowSeed * 91.7 + r * 12.9898 + c * 78.233) * 43758.5453;
          const frac = hash - Math.floor(hash);
          if (frac > (layer === 0 ? 0.72 : 0.64)) {
            const wx = bx + 9 + c * 14;
            const wy = clampedTopY + 12 + r * 18;
            ctx.fillStyle =
              frac > 0.9
                ? layer === 0
                  ? 'rgba(255, 224, 150, 0.35)'
                  : 'rgba(255, 214, 128, 0.58)'
                : layer === 0
                ? 'rgba(255, 198, 128, 0.18)'
                : 'rgba(244, 186, 120, 0.3)';
            ctx.fillRect(wx, wy, 6, 9);
          }
        }
      }
    }
  }
}

function drawAltitudeMarkers(ctx: CanvasRenderingContext2D, viewTop: number, viewBottom: number): void {
  const stepMeters = 25;
  const startMeter = Math.max(stepMeters, Math.floor(-viewBottom / PIXELS_PER_METER / stepMeters) * stepMeters);
  const endMeter = Math.ceil(-viewTop / PIXELS_PER_METER / stepMeters) * stepMeters;

  ctx.font = '600 11px "IBM Plex Mono", monospace';
  ctx.textBaseline = 'bottom';

  for (let m = startMeter; m <= endMeter; m += stepMeters) {
    const y = -m * PIXELS_PER_METER;
    const isMajor = m % 50 === 0;
    ctx.strokeStyle = isMajor ? 'rgba(255, 228, 185, 0.22)' : 'rgba(255, 228, 185, 0.09)';
    ctx.lineWidth = isMajor ? 1.2 : 1;
    ctx.setLineDash(isMajor ? [8, 8] : [4, 10]);
    ctx.beginPath();
    ctx.moveTo(4, y);
    ctx.lineTo(SHAFT_WIDTH - 4, y);
    ctx.stroke();

    if (isMajor) {
      ctx.fillStyle = 'rgba(255, 232, 198, 0.52)';
      ctx.textAlign = 'right';
      ctx.fillText(`${m}m`, SHAFT_WIDTH - 10, y - 4);
    }
  }
  ctx.setLineDash([]);
}

function drawWalls(
  ctx: CanvasRenderingContext2D,
  walls: WallSegment[],
  viewTop: number,
  viewBottom: number,
  extraLeft: number,
  extraRight: number,
  time: number
): void {
  for (let i = 0; i < walls.length; i++) {
    const w = walls[i];
    if (w.yBottom < viewTop || w.yTop > viewBottom) continue;

    const h = w.yBottom - w.yTop;
    const isLeft = w.side === 'left';
    const x = isLeft ? -extraLeft : SHAFT_WIDTH;
    const width = isLeft ? extraLeft : extraRight;

    // Concrete wall mass
    ctx.fillStyle = w.style === 'brick' ? '#3d3134' : w.style === 'panel' ? '#2c323c' : '#353840';
    ctx.fillRect(x, w.yTop, width, h + 1);

    // Subtle tonal depth gradient away from the shaft
    const innerEdge = isLeft ? 0 : SHAFT_WIDTH;
    const edgeGrad = ctx.createLinearGradient(
      innerEdge,
      0,
      isLeft ? innerEdge - 88 : innerEdge + 88,
      0
    );
    edgeGrad.addColorStop(0, 'rgba(255, 240, 218, 0.14)');
    edgeGrad.addColorStop(0.16, 'rgba(18, 20, 26, 0.08)');
    edgeGrad.addColorStop(1, 'rgba(12, 14, 18, 0.62)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(x, w.yTop, width, h + 1);

    // Crisp inner concrete climbing edge
    ctx.fillStyle = w.style === 'brick' ? '#c89b86' : '#c8c3b8';
    ctx.fillRect(isLeft ? -5 : SHAFT_WIDTH, w.yTop, 5, h + 1);

    // Horizontal expansion seams every 64px
    const seamStart = Math.ceil(w.yTop / 64) * 64;
    ctx.strokeStyle = PALETTE.concreteSeam;
    ctx.lineWidth = 1.2;
    for (let sy = seamStart; sy < w.yBottom; sy += 64) {
      ctx.beginPath();
      ctx.moveTo(x, sy);
      ctx.lineTo(x + width, sy);
      ctx.stroke();
    }

    // Subtle glowing architectural windows embedded in outer flanking tower facade
    const winStartY = Math.ceil(w.yTop / 76) * 76 + 18;
    const winCols = 3;
    for (let wy = winStartY; wy < w.yBottom - 36; wy += 76) {
      for (let col = 0; col < winCols; col++) {
        const hash = Math.sin(w.seed * 53.1 + wy * 0.13 + col * 31.7) * 9123.3;
        const lit = hash - Math.floor(hash);
        const wx = isLeft ? -44 - col * 46 : SHAFT_WIDTH + 22 + col * 46;
        ctx.fillStyle = lit > 0.62 ? 'rgba(255, 200, 122, 0.36)' : 'rgba(16, 20, 28, 0.48)';
        ctx.fillRect(wx, wy, 24, 34);
        ctx.strokeStyle = 'rgba(255, 244, 224, 0.08)';
        ctx.strokeRect(wx, wy, 24, 34);
      }
    }

    // Wall-mounted pneumatic Side Spring Pad!
    if (w.hasSpringPad) {
      const py = w.springY;
      const padH = 56;
      const compress = w.springCompress;
      const plateExtend = 11 - compress * 6;
      const pulse = 0.72 + 0.28 * Math.sin(time * 5.2);

      // Glow aura
      ctx.fillStyle = `rgba(56, 211, 159, ${0.2 * pulse})`;
      if (isLeft) {
        ctx.fillRect(0, py - padH * 0.5 - 6, 24, padH + 12);
      } else {
        ctx.fillRect(SHAFT_WIDTH - 24, py - padH * 0.5 - 6, 24, padH + 12);
      }

      // Base housing
      ctx.fillStyle = PALETTE.springBase;
      if (isLeft) {
        ctx.fillRect(0, py - padH * 0.5, 5, padH);
      } else {
        ctx.fillRect(SHAFT_WIDTH - 5, py - padH * 0.5, 5, padH);
      }

      // Zigzag steel coil
      ctx.strokeStyle = PALETTE.springCoil;
      ctx.lineWidth = 2;
      ctx.beginPath();
      const coilBaseX = isLeft ? 5 : SHAFT_WIDTH - 5;
      const coilTipX = isLeft ? plateExtend : SHAFT_WIDTH - plateExtend;
      ctx.moveTo(coilBaseX, py - padH * 0.34);
      ctx.lineTo(coilTipX, py - padH * 0.14);
      ctx.lineTo(coilBaseX, py);
      ctx.lineTo(coilTipX, py + padH * 0.14);
      ctx.lineTo(coilBaseX, py + padH * 0.34);
      ctx.stroke();

      // Strike plate
      ctx.fillStyle = PALETTE.springAccent;
      if (isLeft) {
        ctx.fillRect(plateExtend - 3, py - padH * 0.44, 6, padH * 0.88);
      } else {
        ctx.fillRect(SHAFT_WIDTH - plateExtend - 3, py - padH * 0.44, 6, padH * 0.88);
      }
    }
  }
}

function drawPlatforms(
  ctx: CanvasRenderingContext2D,
  platforms: Platform[],
  viewTop: number,
  viewBottom: number,
  time: number
): void {
  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];
    if (p.broken || p.y > viewBottom + 40 || p.y + p.h < viewTop - 60) continue;

    let ox = 0;
    let oy = 0;
    if (p.crumbling) {
      const intensity = 1 - Math.max(0, p.crumbleTimer / 0.44);
      ox = Math.sin(time * 72 + p.shakePhase) * (1.8 + intensity * 3.8);
      oy = Math.cos(time * 64 + p.shakePhase) * (1.1 + intensity * 1.8);
    }

    const x = p.x + ox;
    const y = p.y + oy;

    // Soft cast shadow beneath ledge
    ctx.fillStyle = 'rgba(10, 12, 18, 0.36)';
    ctx.fillRect(x + 2, y + 6, p.w, p.h + 4);

    if (p.kind === 'solid') {
      // Brutalist concrete girder body
      ctx.fillStyle = PALETTE.concreteBody;
      ctx.fillRect(x, y, p.w, p.h);

      // Underside bevel
      ctx.fillStyle = PALETTE.concreteDark;
      ctx.fillRect(x, y + p.h - 6, p.w, 6);

      // Bright chamfered concrete landing surface
      ctx.fillStyle = PALETTE.concreteTop;
      ctx.fillRect(x, y, p.w, 5);

      // Support steel truss struts for side ledges
      ctx.strokeStyle = 'rgba(28, 32, 40, 0.65)';
      ctx.lineWidth = 2;
      if (p.ledgeSide === 'left') {
        ctx.beginPath();
        ctx.moveTo(x + 2, y + p.h + 18);
        ctx.lineTo(x + Math.min(48, p.w * 0.55), y + p.h - 2);
        ctx.stroke();
      } else if (p.ledgeSide === 'right') {
        ctx.beginPath();
        ctx.moveTo(x + p.w - 2, y + p.h + 18);
        ctx.lineTo(x + p.w - Math.min(48, p.w * 0.55), y + p.h - 2);
        ctx.stroke();
      }

      // Rivet accents
      ctx.fillStyle = 'rgba(28, 30, 36, 0.55)';
      ctx.fillRect(x + 8, y + 9, 3, 3);
      ctx.fillRect(x + p.w - 11, y + 9, 3, 3);
    } else {
      // Crumbling tile: cracked terracotta-amber concrete with telegraph fissures
      ctx.fillStyle = PALETTE.crumbleBody;
      ctx.fillRect(x, y, p.w, p.h);
      ctx.fillStyle = p.crumbling ? '#ffb864' : PALETTE.crumbleTop;
      ctx.fillRect(x, y, p.w, 4.5);

      // Fracture lines
      ctx.strokeStyle = p.crumbling ? PALETTE.crumbleGlow : PALETTE.crumbleCrack;
      ctx.lineWidth = p.crumbling ? 2 : 1.5;
      ctx.beginPath();
      const mid = x + p.w * (0.38 + p.seed * 0.24);
      ctx.moveTo(mid, y);
      ctx.lineTo(mid - 7, y + p.h * 0.48);
      ctx.lineTo(mid + 6, y + p.h);
      const mid2 = x + p.w * 0.72;
      ctx.moveTo(mid2, y + 1);
      ctx.lineTo(mid2 + 5, y + p.h * 0.55);
      ctx.lineTo(mid2 - 4, y + p.h);
      ctx.stroke();

      // Subtle dashed outline telegraphing fragility
      if (!p.crumbling) {
        ctx.fillStyle = 'rgba(255, 210, 148, 0.22)';
        for (let sx = x + 6; sx < x + p.w - 8; sx += 14) {
          ctx.fillRect(sx, y + p.h - 3, 7, 2);
        }
      }
    }

    // Horizontal platform spring pad
    if (p.hasSpring) {
      const sx = x + p.springX;
      const sy = y;
      const padW = 46;
      const extend = 12 - p.springCompress * 7;
      const pulse = 0.74 + 0.26 * Math.sin(time * 5.2 + p.seed * 4);

      // Soft launch glow
      ctx.fillStyle = `rgba(56, 211, 159, ${0.22 * pulse})`;
      ctx.beginPath();
      ctx.ellipse(sx, sy - extend * 0.6, padW * 0.65, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      // Housing base
      ctx.fillStyle = PALETTE.springBase;
      ctx.fillRect(sx - padW * 0.5, sy - 4, padW, 5);

      // Coil zigzag
      ctx.strokeStyle = PALETTE.springCoil;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(sx - 12, sy - 4);
      ctx.lineTo(sx + 10, sy - 4 - extend * 0.35);
      ctx.lineTo(sx - 10, sy - 4 - extend * 0.68);
      ctx.lineTo(sx + 12, sy - extend);
      ctx.stroke();

      // Bright launch plate
      ctx.fillStyle = PALETTE.springAccent;
      ctx.fillRect(sx - padW * 0.46, sy - extend - 4, padW * 0.92, 6);
      ctx.fillStyle = '#d9fff1';
      ctx.fillRect(sx - padW * 0.4, sy - extend - 4, padW * 0.8, 2);
    }
  }
}

function drawOrbs(
  ctx: CanvasRenderingContext2D,
  orbs: StaminaOrb[],
  viewTop: number,
  viewBottom: number,
  time: number
): void {
  for (let i = 0; i < orbs.length; i++) {
    const o = orbs[i];
    if (o.collected || o.y < viewTop - 30 || o.y > viewBottom + 30) continue;

    const bob = Math.sin(time * 3.4 + o.phase) * 4.5;
    const pulse = 0.88 + 0.12 * Math.sin(time * 5.2 + o.phase * 1.7);
    const ox = o.x;
    const oy = o.y + bob;
    const r = o.radius * pulse;

    // Outer halo
    const haloGrad = ctx.createRadialGradient(ox, oy, r * 0.25, ox, oy, r * 2.5);
    if (o.superOrb) {
      haloGrad.addColorStop(0, 'rgba(94, 242, 197, 0.55)');
      haloGrad.addColorStop(1, 'rgba(94, 242, 197, 0)');
    } else {
      haloGrad.addColorStop(0, 'rgba(255, 173, 51, 0.5)');
      haloGrad.addColorStop(1, 'rgba(255, 173, 51, 0)');
    }
    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.arc(ox, oy, r * 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Rotating crisp geometric diamond ring
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(time * (o.superOrb ? 2.4 : 1.5) + o.phase);
    ctx.strokeStyle = o.superOrb ? '#a3ffe0' : '#ffd88a';
    ctx.lineWidth = 1.6;
    const d = r * 1.05;
    ctx.beginPath();
    ctx.moveTo(0, -d);
    ctx.lineTo(d, 0);
    ctx.lineTo(0, d);
    ctx.lineTo(-d, 0);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();

    // Core energy sphere
    ctx.fillStyle = o.superOrb ? PALETTE.superOrbMain : PALETTE.orbMain;
    ctx.beginPath();
    ctx.arc(ox, oy, r * 0.62, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = PALETTE.orbCore;
    ctx.beginPath();
    ctx.arc(ox - r * 0.16, oy - r * 0.16, r * 0.25, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(ctx: CanvasRenderingContext2D, p: Player, time: number): void {
  if (p.dead) return;

  const isTired = p.stamina < STAMINA_LOW_THRESHOLD;

  // Flowing multi-segment scarf behind runner
  if (p.scarf.length > 1) {
    ctx.save();
    ctx.strokeStyle = isTired && Math.sin(time * 18) > 0 ? '#ffd0a8' : isTired ? PALETTE.playerScarfTired : PALETTE.playerScarf;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < p.scarf.length - 1; i++) {
      const a = p.scarf[i];
      const b = p.scarf[i + 1];
      ctx.lineWidth = Math.max(2, 6.2 - i * 0.72);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Upward wind trail aura during spring boost
  if (p.springBoostTimer > 0) {
    const cx = p.x + p.w * 0.5;
    const cy = p.y + p.h * 0.5;
    const alpha = Math.min(0.6, p.springBoostTimer * 1.4);
    ctx.strokeStyle = `rgba(94, 242, 197, ${alpha})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx - 10, cy + 16);
    ctx.lineTo(cx - 10, cy + 48);
    ctx.moveTo(cx + 10, cy + 16);
    ctx.lineTo(cx + 10, cy + 48);
    ctx.stroke();
  }

  const cx = p.x + p.w * 0.5;
  const footY = p.y + p.h;

  ctx.save();
  ctx.translate(cx, footY);
  ctx.scale(p.squashX, p.squashY);

  // Subtle flip rotation around torso center on wall-jumps
  if (Math.abs(p.flipAngle) > 0.01) {
    ctx.translate(0, -p.h * 0.5);
    ctx.rotate(p.flipAngle);
    ctx.translate(0, p.h * 0.5);
  }

  const dir = p.facing;
  const sliding = p.onWall !== 0 && !p.grounded;
  const lean = sliding ? p.onWall * -0.18 : p.grounded ? dir * 0.14 : dir * Math.min(0.24, Math.abs(p.vx) / 1400);
  ctx.rotate(lean);

  // Athletic leg kinematics
  const stride = p.grounded ? Math.sin(p.runCycle) : 0;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Back leg
  ctx.strokeStyle = '#181c24';
  ctx.lineWidth = 5.4;
  ctx.beginPath();
  if (sliding) {
    ctx.moveTo(-2 * p.onWall, -16);
    ctx.lineTo(7 * p.onWall, -9);
    ctx.lineTo(10 * p.onWall, -2);
  } else if (!p.grounded) {
    ctx.moveTo(-2 * dir, -15);
    ctx.lineTo(-9 * dir, -8);
    ctx.lineTo(-5 * dir, -1);
  } else {
    ctx.moveTo(0, -15);
    ctx.lineTo(-stride * 9, -8);
    ctx.lineTo(-stride * 12, -2);
  }
  ctx.stroke();

  // Front leg
  ctx.strokeStyle = PALETTE.playerPants;
  ctx.lineWidth = 5.6;
  ctx.beginPath();
  if (sliding) {
    ctx.moveTo(0, -16);
    ctx.lineTo(9 * p.onWall, -11);
    ctx.lineTo(11 * p.onWall, -5);
  } else if (!p.grounded) {
    ctx.moveTo(2 * dir, -15);
    ctx.lineTo(9 * dir, -9);
    ctx.lineTo(4 * dir, -2);
  } else {
    ctx.moveTo(0, -15);
    ctx.lineTo(stride * 10, -8);
    ctx.lineTo(stride * 12, -2);
  }
  ctx.stroke();

  // Shoe accent tips
  ctx.fillStyle = PALETTE.playerShoe;
  if (sliding) {
    ctx.fillRect(7 * p.onWall - 2, -4, 6, 3.5);
  } else if (p.grounded) {
    ctx.fillRect(stride * 12 - 3, -4, 7, 3.5);
  } else {
    ctx.fillRect(4 * dir - 3, -4, 6.5, 3.5);
  }

  // Torso jacket (crisp ivory athletic hoodie/shell for sharp silhouette contrast)
  ctx.fillStyle = PALETTE.playerJacket;
  ctx.beginPath();
  ctx.roundRect(-7, -29, 14, 16, 4);
  ctx.fill();

  // Subtle jacket shadow side
  ctx.fillStyle = 'rgba(35, 40, 51, 0.16)';
  ctx.fillRect(dir > 0 ? -7 : 2, -29, 5, 15);

  // Arms
  ctx.strokeStyle = PALETTE.playerJacket;
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  if (sliding) {
    // Hand braced against concrete wall
    ctx.moveTo(2 * p.onWall, -26);
    ctx.lineTo(11 * p.onWall, -30);
  } else if (!p.grounded) {
    ctx.moveTo(0, -25);
    ctx.lineTo(9 * dir, p.vy < 0 ? -34 : -22);
  } else {
    ctx.moveTo(0, -25);
    ctx.lineTo(-stride * 10, -18);
  }
  ctx.stroke();

  // Scarf collar wrap
  ctx.fillStyle = isTired ? PALETTE.playerScarfTired : PALETTE.playerScarf;
  ctx.fillRect(-7.5, -31, 15, 4.5);

  // Head + visor/hair silhouette
  ctx.fillStyle = '#252a36';
  ctx.beginPath();
  ctx.arc(0, -35.5, 6.2, 0, Math.PI * 2);
  ctx.fill();

  // Athletic headband / light rim accent
  ctx.fillStyle = PALETTE.playerJacket;
  ctx.fillRect(dir > 0 ? 1.5 : -5.5, -37.2, 4, 2.2);

  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
  for (let i = 0; i < particles.length; i++) {
    const pt = particles[i];
    if (!pt.active) continue;
    const alpha = Math.max(0, pt.life / pt.maxLife);
    ctx.globalAlpha = alpha;

    if (pt.shape === 'ring') {
      const expand = (1 - alpha) * 28 + pt.size;
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = Math.max(1, alpha * 3.5);
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, expand, 0, Math.PI * 2);
      ctx.stroke();
    } else if (pt.shape === 'rect') {
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.fillStyle = pt.color;
      ctx.fillRect(-pt.size * 0.5, -pt.size * 0.5, pt.size, pt.size * 0.72);
      ctx.restore();
    } else if (pt.shape === 'spark') {
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = pt.size * 0.65;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
      ctx.lineTo(pt.x - pt.vx * 0.032, pt.y - pt.vy * 0.032);
      ctx.stroke();
    } else {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (0.45 + 0.55 * alpha), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawFloatingTexts(ctx: CanvasRenderingContext2D, texts: FloatingText[]): void {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < texts.length; i++) {
    const ft = texts[i];
    if (!ft.active) continue;
    const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.45);
    ctx.globalAlpha = Math.max(0, alpha);
    const px = Math.round(15 * ft.scale);
    ctx.font = `700 ${px}px "Barlow Condensed", sans-serif`;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(12, 14, 20, 0.8)';
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
  }
  ctx.globalAlpha = 1;
}

function drawLava(
  ctx: CanvasRenderingContext2D,
  lavaY: number,
  viewBottom: number,
  extraLeft: number,
  extraRight: number,
  time: number
): void {
  if (lavaY > viewBottom + 90) return;

  const startX = -extraLeft;
  const endX = SHAFT_WIDTH + extraRight;
  const span = endX - startX;

  // Upward radiant molten glow on concrete walls
  const glowGrad = ctx.createLinearGradient(0, lavaY - 110, 0, lavaY + 24);
  glowGrad.addColorStop(0, 'rgba(255, 102, 32, 0)');
  glowGrad.addColorStop(0.75, 'rgba(255, 108, 32, 0.28)');
  glowGrad.addColorStop(1, 'rgba(255, 180, 64, 0.56)');
  ctx.fillStyle = glowGrad;
  ctx.fillRect(startX, lavaY - 110, span, 134);

  // Main magma body wave path
  const step = 18;
  ctx.beginPath();
  ctx.moveTo(startX, viewBottom + 160);
  for (let x = startX; x <= endX + step; x += step) {
    const wave =
      Math.sin(x * 0.025 + time * 3.1) * 6 +
      Math.cos(x * 0.052 - time * 4.4) * 3.2;
    ctx.lineTo(x, lavaY + wave);
  }
  ctx.lineTo(endX + step, viewBottom + 160);
  ctx.closePath();

  const bodyGrad = ctx.createLinearGradient(0, lavaY - 8, 0, lavaY + 210);
  bodyGrad.addColorStop(0, '#ff8d29');
  bodyGrad.addColorStop(0.28, '#e33b1b');
  bodyGrad.addColorStop(1, '#5e0e0f');
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  // Bright incandescent crest ribbon
  ctx.strokeStyle = PALETTE.lavaCrest;
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let x = startX; x <= endX + step; x += step) {
    const wave =
      Math.sin(x * 0.025 + time * 3.1) * 6 +
      Math.cos(x * 0.052 - time * 4.4) * 3.2;
    if (x === startX) ctx.moveTo(x, lavaY + wave + 1);
    else ctx.lineTo(x, lavaY + wave + 1);
  }
  ctx.stroke();

  // Bubbling glowing magma pockets underneath surface
  ctx.fillStyle = 'rgba(255, 226, 128, 0.34)';
  for (let i = 0; i < 8; i++) {
    const bx = ((i * 68 + time * 12) % SHAFT_WIDTH);
    const by = lavaY + 28 + Math.sin(time * 2.2 + i * 1.9) * 14 + (i % 3) * 16;
    const br = 8 + Math.sin(time * 3.8 + i) * 3;
    ctx.beginPath();
    ctx.ellipse(bx, by, br * 1.8, br * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}
