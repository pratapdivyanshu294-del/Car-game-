import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Fuel,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { RacingGameEngine } from './game/engine';
import { GAME_CONSTANTS, type HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  phase: 'TITLE',
  score: 0,
  highScore: 0,
  isNewBest: false,
  fuel: 100,
  speedKmh: 106,
  level: 1,
  coins: 0,
  distanceMeters: 0,
  gameOverReason: null,
  muted: false,
  levelBannerText: null,
  levelBannerId: 0,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<RacingGameEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new RacingGameEngine(canvas, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    engine.start();

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStart = () => {
    engineRef.current?.startRace();
  };

  const handleToggleMute = () => {
    engineRef.current?.toggleMute();
  };

  const handleLaneLeft = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    engineRef.current?.shiftLane(-1);
  };

  const handleLaneRight = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    engineRef.current?.shiftLane(1);
  };

  const isLowFuel = hud.fuel <= GAME_CONSTANTS.LOW_FUEL_THRESHOLD;
  const fuelBarColor = isLowFuel
    ? 'bg-red-500'
    : hud.fuel <= 50
      ? 'bg-amber-400'
      : 'bg-emerald-400';
  const fuelTextColor = isLowFuel
    ? 'text-red-300'
    : hud.fuel <= 50
      ? 'text-amber-200'
      : 'text-emerald-200';

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#1f3d28] no-select">
      {/* Full-viewport HTML5 Arcade Highway Canvas */}
      <canvas
        ref={canvasRef}
        className="block h-full w-full touch-none"
        aria-label="Apex Highway 3-lane arcade racing canvas"
      />

      {/* Top Live HUD Bar (always concise, unobstructed view of lanes below) */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-3 px-3 py-2.5 sm:px-5 sm:py-3">
        <div className="pointer-events-auto flex flex-wrap items-center gap-4 rounded-xl bg-slate-950/78 px-3.5 py-2 text-slate-50 shadow-lg backdrop-blur-md sm:gap-6 sm:px-4">
          <div className="flex flex-col leading-none">
            <span className="text-[11px] font-medium tracking-wide text-slate-400">
              Score
            </span>
            <span className="font-mono-tabular mt-0.5 text-lg font-bold text-white sm:text-xl">
              {hud.score.toLocaleString()}
            </span>
          </div>

          <div className="h-6 w-px bg-white/15" aria-hidden="true" />

          <div className="flex flex-col leading-none">
            <span className="text-[11px] font-medium tracking-wide text-slate-400">
              Best
            </span>
            <span className="font-mono-tabular mt-0.5 text-lg font-bold text-amber-300 sm:text-xl">
              {hud.highScore.toLocaleString()}
            </span>
          </div>

          {hud.phase === 'PLAYING' && (
            <>
              <div className="hidden h-6 w-px bg-white/15 sm:block" aria-hidden="true" />
              <div className="hidden flex-col leading-none sm:flex">
                <span className="text-[11px] font-medium tracking-wide text-slate-400">
                  Speed
                </span>
                <span className="font-mono-tabular mt-0.5 text-sm font-semibold text-slate-100">
                  Lvl {hud.level}
                  <span className="mx-1.5 text-slate-500">·</span>
                  {hud.speedKmh} km/h
                </span>
              </div>
            </>
          )}
        </div>

        {/* Right Cluster: Fuel Gauge + Sound Toggle */}
        <div className="pointer-events-auto flex items-center gap-2.5 sm:gap-3">
          {hud.phase !== 'TITLE' && (
            <div
              className={`flex flex-col rounded-xl bg-slate-950/78 px-3 py-2 shadow-lg backdrop-blur-md sm:px-3.5 ${
                isLowFuel && hud.phase === 'PLAYING' ? 'animate-fuel-warning' : ''
              }`}
              role="status"
              aria-label={`Fuel ${hud.fuel} percent`}
            >
              <div className="flex items-center justify-between gap-2.5 leading-none">
                <span className={`flex items-center gap-1 text-[11px] font-semibold tracking-wide ${fuelTextColor}`}>
                  <Fuel className="h-3.5 w-3.5" aria-hidden="true" />
                  Fuel
                </span>
                <span className={`font-mono-tabular text-xs font-bold ${fuelTextColor}`}>
                  {hud.fuel}%
                </span>
              </div>
              <div className="mt-1.5 h-2 w-24 overflow-hidden rounded-full bg-slate-800 sm:w-32">
                <div
                  className={`h-full rounded-full transition-[width,background-color] duration-150 ${fuelBarColor}`}
                  style={{ width: `${Math.max(0, Math.min(100, hud.fuel))}%` }}
                />
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={hud.muted ? 'Unmute sound effects' : 'Mute sound effects'}
            title={hud.muted ? 'Unmute sound (M)' : 'Mute sound (M)'}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-slate-950/78 text-slate-100 shadow-lg backdrop-blur-md transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 sm:h-11 sm:w-11"
          >
            {hud.muted ? (
              <VolumeX className="h-5 w-5 text-slate-400" aria-hidden="true" />
            ) : (
              <Volume2 className="h-5 w-5 text-amber-300" aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      {/* Transient Speed-Up Banner every 500 points */}
      {hud.phase === 'PLAYING' && hud.levelBannerText && (
        <div
          key={hud.levelBannerId}
          className="animate-level-banner pointer-events-none fixed left-1/2 top-20 z-20 rounded-lg bg-amber-400 px-4 py-1.5 text-center shadow-lg sm:top-24"
        >
          <span className="font-display text-lg font-extrabold tracking-wide text-slate-950 sm:text-xl">
            {hud.levelBannerText}
          </span>
        </div>
      )}

      {/* Compact Mobile Speed Indicator inside lower-top center */}
      {hud.phase === 'PLAYING' && (
        <div className="pointer-events-none fixed left-1/2 top-[68px] z-10 -translate-x-1/2 text-[11px] font-semibold text-white/85 drop-shadow sm:hidden">
          <span className="font-mono-tabular">
            Lvl {hud.level} · {hud.speedKmh} km/h
          </span>
        </div>
      )}

      {/* On-Screen Left / Right Touch Steering Buttons (Mobile & Pointer) */}
      {hud.phase === 'PLAYING' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-20 flex items-center justify-between px-4 sm:bottom-6 sm:px-7">
          <button
            type="button"
            onPointerDown={handleLaneLeft}
            aria-label="Steer left lane"
            className="pointer-events-auto flex h-16 w-16 cursor-pointer items-center justify-center rounded-2xl bg-slate-950/70 text-white shadow-xl backdrop-blur-md transition-transform active:scale-92 active:bg-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 sm:h-15 sm:w-15"
          >
            <ChevronLeft className="h-9 w-9" aria-hidden="true" />
          </button>

          <button
            type="button"
            onPointerDown={handleLaneRight}
            aria-label="Steer right lane"
            className="pointer-events-auto flex h-16 w-16 cursor-pointer items-center justify-center rounded-2xl bg-slate-950/70 text-white shadow-xl backdrop-blur-md transition-transform active:scale-92 active:bg-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 sm:h-15 sm:w-15"
          >
            <ChevronRight className="h-9 w-9" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Start Screen Overlay (floats cleanly over live animated highway) */}
      {hud.phase === 'TITLE' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/38 px-4 backdrop-blur-[2px]">
          <div className="animate-panel-enter flex w-full max-w-md flex-col items-center rounded-2xl bg-slate-950/88 px-7 py-8 text-center text-white shadow-2xl backdrop-blur-md sm:px-9 sm:py-10">
            <h1 className="font-display text-5xl font-extrabold italic tracking-tight text-white sm:text-6xl">
              Apex Highway
            </h1>
            <p className="mt-2 max-w-xs text-sm leading-relaxed text-slate-300">
              Dodge traffic across three lanes, grab coins and fuel cans, and hold your line as speeds climb every 500 points.
            </p>

            {hud.highScore > 0 && (
              <div className="mt-4 text-xs font-medium text-amber-300">
                High Score{' '}
                <span className="font-mono-tabular ml-1 text-sm font-bold">
                  {hud.highScore.toLocaleString()}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={handleStart}
              className="mt-6 flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-red-600 px-8 py-3.5 font-display text-xl font-bold tracking-wide text-white shadow-lg transition-all hover:bg-red-500 active:scale-97 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 whitespace-nowrap"
            >
              <Play className="h-5 w-5 fill-current" aria-hidden="true" />
              Start Race
            </button>

            <div className="mt-6 w-full border-t border-white/10 pt-4 text-xs text-slate-400">
              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
                <span>
                  <strong className="font-semibold text-slate-200">← / →</strong> or{' '}
                  <strong className="font-semibold text-slate-200">A / D</strong> steer
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="font-semibold text-slate-200">↑ / ↓</strong> accelerate / brake
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Overlay */}
      {hud.phase === 'GAME_OVER' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/55 px-4 backdrop-blur-[3px]">
          <div className="animate-panel-enter flex w-full max-w-sm flex-col items-center rounded-2xl bg-slate-950/92 px-7 py-8 text-center text-white shadow-2xl backdrop-blur-md">
            <h2 className="font-display text-4xl font-extrabold tracking-tight text-white">
              {hud.gameOverReason === 'fuel' ? 'Out of Fuel' : 'Collision'}
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              {hud.gameOverReason === 'fuel'
                ? 'Your tank ran dry on the highway.'
                : 'You clipped traffic on the highway.'}
            </p>

            <div className="mt-5 flex flex-col items-center">
              <span className="text-xs font-medium text-slate-400">Final Score</span>
              <span className="font-mono-tabular mt-0.5 text-5xl font-bold tracking-tight text-white">
                {hud.score.toLocaleString()}
              </span>
              {hud.isNewBest && (
                <span className="mt-1.5 text-xs font-semibold text-amber-300">
                  New High Score
                </span>
              )}
            </div>

            <div className="mt-6 grid w-full grid-cols-3 divide-x divide-white/10 border-y border-white/10 py-3.5 text-center">
              <div className="px-2">
                <div className="text-[11px] font-medium text-slate-400">Best</div>
                <div className="font-mono-tabular mt-0.5 text-base font-bold text-amber-300">
                  {hud.highScore.toLocaleString()}
                </div>
              </div>
              <div className="px-2">
                <div className="text-[11px] font-medium text-slate-400">Coins</div>
                <div className="font-mono-tabular mt-0.5 text-base font-bold text-slate-100">
                  {hud.coins}
                </div>
              </div>
              <div className="px-2">
                <div className="text-[11px] font-medium text-slate-400">Level</div>
                <div className="font-mono-tabular mt-0.5 text-base font-bold text-slate-100">
                  {hud.level}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleStart}
              className="mt-6 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-red-600 px-6 py-3.5 font-display text-xl font-bold tracking-wide text-white shadow-lg transition-all hover:bg-red-500 active:scale-97 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 whitespace-nowrap"
            >
              <RotateCcw className="h-5 w-5" aria-hidden="true" />
              Play Again
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
