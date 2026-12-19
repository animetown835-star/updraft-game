import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GameEngine } from './game/engine';
import { HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'TITLE',
  altitude: 0,
  bestAltitude: 0,
  score: 0,
  bestScore: 0,
  orbs: 0,
  stamina: 100,
  combo: 0,
  maxCombo: 0,
  lavaDistance: 12,
  muted: false,
  isNewBest: false,
  zoneName: 'Lower Tenements',
};

function TitleLockup() {
  return (
    <svg
      viewBox="0 0 360 116"
      className="w-[min(82vw,340px)] h-auto drop-shadow-[0_10px_28px_rgba(12,10,18,0.68)]"
      role="img"
      aria-label="Updraft"
    >
      <defs>
        <linearGradient id="updraftFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff8eb" />
          <stop offset="68%" stopColor="#f3dec1" />
          <stop offset="100%" stopColor="#ffaa4c" />
        </linearGradient>
        <linearGradient id="updraftAccent" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#ff623d" />
          <stop offset="100%" stopColor="#ffb340" />
        </linearGradient>
      </defs>

      {/* Upward chevron parkour emblem */}
      <path
        d="M168 22 L180 8 L192 22 L186 22 L180 15 L174 22 Z"
        fill="url(#updraftAccent)"
      />
      <rect x="128" y="16" width="32" height="2" rx="1" fill="#f7e4c9" opacity="0.45" />
      <rect x="200" y="16" width="32" height="2" rx="1" fill="#f7e4c9" opacity="0.45" />

      {/* Expressive athletic display lettering */}
      <text
        x="180"
        y="90"
        textAnchor="middle"
        fill="url(#updraftFill)"
        style={{
          fontFamily: '"Barlow Condensed", sans-serif',
          fontWeight: 800,
          fontStyle: 'italic',
          fontSize: '84px',
          letterSpacing: '0.06em',
        }}
      >
        UPDRAFT
      </text>

      {/* Crisp horizontal horizon slash under title */}
      <path d="M52 103 L308 103 L302 107 L46 107 Z" fill="url(#updraftAccent)" opacity="0.92" />
    </svg>
  );
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [isTouch, setIsTouch] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)');
    setIsTouch(mq.matches || navigator.maxTouchPoints > 0);
    const onChange = (e: MediaQueryListEvent) => setIsTouch(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new GameEngine(canvas, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    engine.start();

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (hud.phase === 'PLAYING') {
      engineRef.current?.triggerJumpInput();
    }
  };

  const staminaLow = hud.stamina < 22;
  const lavaClose = hud.phase === 'PLAYING' && hud.lavaDistance <= 14;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#141722] text-[#f7f1e6]">
      {/* Isolated live 60fps Canvas viewport */}
      <canvas
        ref={canvasRef}
        onPointerDown={handleCanvasPointerDown}
        className="block w-full h-full cursor-pointer touch-none"
      />

      {/* ACTIVE PLAYING HUD — low occlusion, pointer-events: none, no backdrop-filter */}
      {hud.phase === 'PLAYING' && (
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-4 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            {/* Left perimeter cluster: Altitude, Score, Combo */}
            <div className="flex flex-col hud-text-shadow">
              <div className="flex items-baseline gap-1.5">
                <span
                  className="text-5xl sm:text-6xl font-extrabold leading-none tracking-tight tabular-nums text-[#fff6e8]"
                  style={{ fontFamily: '"Barlow Condensed", sans-serif' }}
                >
                  {hud.altitude}
                </span>
                <span
                  className="text-xl sm:text-2xl font-bold text-[#ffbe6b]"
                  style={{ fontFamily: '"Barlow Condensed", sans-serif' }}
                >
                  m
                </span>
              </div>
              <div className="mt-1 flex items-center gap-2 text-xs sm:text-sm font-medium text-[#f7f1e6]/80 tabular-nums">
                <span>{hud.score.toLocaleString()} pts</span>
                <span aria-hidden="true" className="opacity-45">
                  ·
                </span>
                <span>{hud.zoneName}</span>
                {hud.combo > 1 && (
                  <>
                    <span aria-hidden="true" className="opacity-45">
                      ·
                    </span>
                    <span className="font-semibold text-[#ffd166]">
                      {Math.min(5, hud.combo)}x streak
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Right perimeter cluster: Stamina bar + Pause/Mute controls */}
            <div className="flex flex-col items-end gap-2.5">
              <div className="pointer-events-auto flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => engineRef.current?.toggleMute()}
                  aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
                  className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#161924]/70 text-[#f7f1e6]/90 ring-1 ring-white/15 transition-colors hover:bg-[#1e2333]/90 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffb340]"
                >
                  {hud.muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
                </button>
                <button
                  type="button"
                  onClick={() => engineRef.current?.togglePause()}
                  aria-label="Pause game"
                  className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#161924]/70 text-[#f7f1e6]/90 ring-1 ring-white/15 transition-colors hover:bg-[#1e2333]/90 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffb340]"
                >
                  <Pause className="h-5 w-5" />
                </button>
              </div>

              {/* Stamina readout bar */}
              <div className="flex items-center gap-2 hud-text-shadow">
                <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0" aria-hidden="true">
                  <path
                    d="M11.5 1.5L3.5 11H10L8.5 18.5L16.5 9H10L11.5 1.5Z"
                    fill={staminaLow ? '#ff6242' : '#ffba49'}
                  />
                </svg>
                <div className="h-2.5 w-24 sm:w-28 overflow-hidden rounded-sm bg-[#10131c]/75 ring-1 ring-white/15">
                  <div
                    className={`h-full transition-transform duration-100 ease-out origin-left ${
                      staminaLow ? 'bg-[#ff6242]' : 'bg-[#ffb340]'
                    }`}
                    style={{ transform: `scaleX(${Math.max(0, Math.min(1, hud.stamina / 100))})` }}
                  />
                </div>
                <span
                  className={`w-9 text-right text-xs font-semibold tabular-nums ${
                    staminaLow ? 'text-[#ff7d5e]' : 'text-[#f7f1e6]/90'
                  }`}
                  style={{ fontFamily: '"IBM Plex Mono", monospace' }}
                >
                  {hud.stamina}
                </span>
              </div>
              {staminaLow && (
                <span className="text-[11px] font-semibold tracking-wide text-[#ff876b] hud-text-shadow">
                  Low stamina
                </span>
              )}
            </div>
          </div>

          {/* Bottom warning / touch steer controls */}
          <div className="flex items-end justify-between">
            {isTouch ? (
              <div className="pointer-events-auto flex items-center gap-2.5">
                <button
                  type="button"
                  aria-label="Steer left"
                  onPointerDown={() => engineRef.current?.setTouchSteer('left', true)}
                  onPointerUp={() => engineRef.current?.setTouchSteer('left', false)}
                  onPointerLeave={() => engineRef.current?.setTouchSteer('left', false)}
                  onPointerCancel={() => engineRef.current?.setTouchSteer('left', false)}
                  className="flex h-13 w-13 items-center justify-center rounded-xl bg-[#161924]/55 text-[#f7f1e6] ring-1 ring-white/20 active:bg-[#ffb340]/40"
                >
                  <ChevronLeft className="h-6 w-6" />
                </button>
                <button
                  type="button"
                  aria-label="Steer right"
                  onPointerDown={() => engineRef.current?.setTouchSteer('right', true)}
                  onPointerUp={() => engineRef.current?.setTouchSteer('right', false)}
                  onPointerLeave={() => engineRef.current?.setTouchSteer('right', false)}
                  onPointerCancel={() => engineRef.current?.setTouchSteer('right', false)}
                  className="flex h-13 w-13 items-center justify-center rounded-xl bg-[#161924]/55 text-[#f7f1e6] ring-1 ring-white/20 active:bg-[#ffb340]/40"
                >
                  <ChevronRight className="h-6 w-6" />
                </button>
              </div>
            ) : (
              <div />
            )}

            {lavaClose && (
              <div className="mx-auto flex items-center gap-1.5 text-sm font-semibold tabular-nums text-[#ff936e] hud-text-shadow">
                <svg viewBox="0 0 18 18" className="h-4 w-4" aria-hidden="true">
                  <path
                    d="M9 1L16.5 15H1.5L9 1Z"
                    fill="none"
                    stroke="#ff724c"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  />
                  <path d="M9 6.5V10.5M9 12.8V13" stroke="#ffd2a6" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
                <span>Lava {hud.lavaDistance}m below</span>
              </div>
            )}

            {isTouch ? (
              <button
                type="button"
                aria-label="Jump"
                onPointerDown={() => engineRef.current?.triggerJumpInput()}
                className="pointer-events-auto flex h-13 px-5 items-center justify-center rounded-xl bg-[#ffb340]/85 text-sm font-bold text-[#141720] active:bg-[#ffc86e]"
              >
                Jump
              </button>
            ) : (
              <div />
            )}
          </div>
        </div>
      )}

      {/* TITLE SCREEN — Live animated parkour canvas behind bespoke SVG lockup */}
      {hud.phase === 'TITLE' && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-between px-6 py-10 sm:py-14">
          {/* Quiet top corner mute button */}
          <div className="flex w-full max-w-5xl items-center justify-end">
            <button
              type="button"
              onClick={() => engineRef.current?.toggleMute()}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
              className="pointer-events-auto flex h-11 w-11 items-center justify-center rounded-lg bg-[#161924]/65 text-[#f7f1e6]/90 ring-1 ring-white/15 transition-colors hover:bg-[#1e2333]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffb340]"
            >
              {hud.muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </button>
          </div>

          {/* Center-upper title lockup floating over calm dusk sky */}
          <div className="flex flex-col items-center gap-6 text-center mb-10">
            <TitleLockup />

            <p className="max-w-xs text-sm sm:text-base font-medium text-[#f5ead9]/85 hud-text-shadow">
              Wall-jump, bounce, and climb ahead of the rising lava.
            </p>

            <button
              type="button"
              onClick={() => engineRef.current?.startGame()}
              className="pointer-events-auto mt-1 inline-flex items-center gap-2.5 rounded-lg bg-[#ffb340] px-9 py-3.5 text-base font-bold text-[#141720] shadow-[0_10px_28px_rgba(255,140,36,0.34)] transition-transform duration-150 hover:scale-[1.03] hover:bg-[#ffc361] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white cursor-pointer whitespace-nowrap"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Play</span>
            </button>

            {hud.bestAltitude > 0 && (
              <div className="text-xs font-medium text-[#f5ead9]/75 tabular-nums hud-text-shadow">
                Best {hud.bestAltitude}m
                <span aria-hidden="true" className="mx-2 opacity-45">
                  ·
                </span>
                {hud.bestScore.toLocaleString()} pts
              </div>
            )}
          </div>

          {/* Flat single-line control hint */}
          <div className="text-xs sm:text-[13px] font-medium tracking-wide text-[#f7f1e6]/78 hud-text-shadow">
            Space / Click Jump
            <span aria-hidden="true" className="mx-2 opacity-45">
              ·
            </span>
            A / D Steer
            <span aria-hidden="true" className="mx-2 opacity-45">
              ·
            </span>
            Esc Pause
          </div>
        </div>
      )}

      {/* PAUSED MODAL */}
      {hud.phase === 'PAUSED' && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0d1018]/65 p-5">
          <div className="w-full max-w-xs rounded-xl bg-[#181c28] p-6 ring-1 ring-[#ffb340]/30 shadow-2xl">
            <h2
              className="text-4xl font-extrabold tracking-wide text-[#fff6e8]"
              style={{ fontFamily: '"Barlow Condensed", sans-serif' }}
            >
              Paused
            </h2>
            <p className="mt-1 text-sm text-[#f7f1e6]/70 tabular-nums">
              {hud.altitude}m reached · {hud.score.toLocaleString()} pts
            </p>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#ffb340] px-4 py-2.5 text-sm font-bold text-[#141720] transition-colors hover:bg-[#ffc361] cursor-pointer"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-white/10 px-4 py-2.5 text-sm font-semibold text-[#f7f1e6] transition-colors hover:bg-white/15 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Restart</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                className="w-full rounded-lg px-4 py-2 text-sm font-medium text-[#f7f1e6]/70 transition-colors hover:text-white cursor-pointer"
              >
                Title Screen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GAME OVER SUMMARY MODAL */}
      {hud.phase === 'GAME_OVER' && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0d1018]/72 p-5">
          <div className="w-full max-w-sm rounded-xl bg-[#181c28] p-7 ring-1 ring-[#ff6a42]/40 shadow-2xl">
            <div className="flex items-baseline justify-between gap-2">
              <h2
                className="text-4xl font-extrabold tracking-wide text-[#fff6e8]"
                style={{ fontFamily: '"Barlow Condensed", sans-serif' }}
              >
                Run Over
              </h2>
              {hud.isNewBest && (
                <span className="text-xs font-semibold text-[#ffd166]">
                  New Record
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-[#f7f1e6]/65">{hud.zoneName}</p>

            {/* Primary result readout */}
            <div className="mt-5 flex items-baseline gap-2 border-y border-white/10 py-4">
              <span
                className="text-6xl font-extrabold leading-none tabular-nums text-[#ffb340]"
                style={{ fontFamily: '"Barlow Condensed", sans-serif' }}
              >
                {hud.altitude}
              </span>
              <span
                className="text-2xl font-bold text-[#ffcf82]"
                style={{ fontFamily: '"Barlow Condensed", sans-serif' }}
              >
                m
              </span>
              <span className="ml-auto text-sm font-medium text-[#f7f1e6]/70 tabular-nums">
                Best {hud.bestAltitude}m
              </span>
            </div>

            {/* Secondary unboxed stat breakdown */}
            <div className="mt-4 grid grid-cols-3 gap-3 text-left tabular-nums">
              <div>
                <div className="text-xs text-[#f7f1e6]/55">Score</div>
                <div className="mt-0.5 text-lg font-bold text-[#f7f1e6]">
                  {hud.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#f7f1e6]/55">Orbs</div>
                <div className="mt-0.5 text-lg font-bold text-[#f7f1e6]">{hud.orbs}</div>
              </div>
              <div>
                <div className="text-xs text-[#f7f1e6]/55">Max Streak</div>
                <div className="mt-0.5 text-lg font-bold text-[#f7f1e6]">{hud.maxCombo}x</div>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#ffb340] px-5 py-3 text-sm font-bold text-[#141720] transition-colors hover:bg-[#ffc361] cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Play Again</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                className="rounded-lg bg-white/10 px-4 py-3 text-sm font-semibold text-[#f7f1e6] transition-colors hover:bg-white/15 cursor-pointer whitespace-nowrap"
              >
                Title
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
