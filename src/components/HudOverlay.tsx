import React, { useCallback, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CloudSnow,
  Flame,
  Pause,
  RotateCcw,
  Snowflake,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { HudSnapshot } from '../game/types';

export interface TouchControlState {
  throttle?: number;
  steer?: number;
  boost?: boolean;
}

interface HudOverlayProps {
  hud: HudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
  onTouchInput: (next: TouchControlState) => void;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  muted,
  onToggleMute,
  onPause,
  onRestart,
  onTouchInput,
}) => {
  const secs = Math.max(0, Math.ceil(hud.timeRemaining));
  const mins = Math.floor(secs / 60);
  const remSecs = secs % 60;
  const timeStr = `${mins}:${remSecs.toString().padStart(2, '0')}`;
  const lowTime = secs <= 12;

  const clearedInt = Math.min(100, Math.round(hud.clearedPct));
  const targetInt = Math.round(hud.targetPct);
  const progressRatio = Math.min(100, (hud.clearedPct / Math.max(1, hud.targetPct)) * 100);

  const touchStateRef = useRef({ left: false, right: false, forward: false, boost: false });

  const syncTouch = useCallback(() => {
    const t = touchStateRef.current;
    onTouchInput({
      steer: (t.left ? 1 : 0) - (t.right ? 1 : 0),
      throttle: t.forward ? 1 : 0,
      boost: t.boost,
    });
  }, [onTouchInput]);

  useEffect(() => {
    return () => {
      touchStateRef.current = { left: false, right: false, forward: false, boost: false };
      onTouchInput({ steer: 0, throttle: 0, boost: false });
    };
  }, [onTouchInput]);

  const bindTouchKey = (key: 'left' | 'right' | 'forward' | 'boost') => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      touchStateRef.current[key] = true;
      syncTouch();
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      touchStateRef.current[key] = false;
      syncTouch();
    },
    onPointerCancel: () => {
      touchStateRef.current[key] = false;
      syncTouch();
    },
    onLostPointerCapture: () => {
      touchStateRef.current[key] = false;
      syncTouch();
    },
  });

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-5">
      {/* Top Perimeter Row */}
      <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-2 sm:gap-3">
        {/* Top-Left: Block Progress & Score/Bucks */}
        <div className="bg-[#162030]/90 border border-[#f5efe6]/15 rounded-xl px-3 sm:px-4 py-2.5 sm:py-3 shadow-lg min-w-[170px] sm:min-w-[215px]">
          <div className="flex items-center justify-between gap-2 sm:gap-3 mb-1.5">
            <span className="text-[11px] sm:text-xs font-semibold text-[#b8c7da] whitespace-nowrap truncate max-w-[120px] sm:max-w-none">
              Block {hud.round} · {hud.levelName}
            </span>
            <span
              data-testid="hud-cleared"
              className="font-mono-num text-xs sm:text-sm font-bold text-[#7ce0b2] shrink-0"
            >
              {clearedInt}% / {targetInt}%
            </span>
          </div>

          {/* Snow Clear Meter */}
          <div className="relative h-2 sm:h-2.5 w-full rounded-full bg-[#0d1522] overflow-hidden mb-2 border border-[#f5efe6]/10">
            <div
              className="h-full bg-[#4be39a] transition-transform duration-150 origin-left"
              style={{ width: '100%', transform: `scaleX(${progressRatio / 100})` }}
            />
          </div>

          <div className="flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-1.5">
              <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                <circle cx="12" cy="12" r="10" fill="#223247" stroke="#8cc8ff" strokeWidth="1.8" />
                <path d="M12 6v12M6.8 9l10.4 6M17.2 9L6.8 15" stroke="#e6f2ff" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              <span data-testid="hud-score" className="font-mono-num text-xs sm:text-sm font-bold text-[#f5efe6]">
                {Math.round(hud.score).toLocaleString()}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
                <circle cx="12" cy="12" r="10" fill="#f0a626" stroke="#162030" strokeWidth="1.8" />
                <text x="12" y="16" textAnchor="middle" fill="#162030" fontSize="12" fontWeight="800">
                  $
                </text>
              </svg>
              <span data-testid="hud-bucks" className="font-mono-num text-xs sm:text-sm font-bold text-[#ffbe55]">
                ${Math.round(hud.snowBucks)}
              </span>
            </div>
          </div>
        </div>

        {/* Top-Center: Countdown Clock & Combo Multiplier */}
        <div className="flex flex-col items-center gap-2 order-3 sm:order-2 w-full sm:w-auto">
          <div className="flex items-center gap-3 bg-[#162030]/92 border border-[#f5efe6]/15 rounded-xl px-3.5 sm:px-4 py-2 sm:py-2.5 shadow-lg">
            <div className="text-center">
              <div className="text-[10px] font-semibold tracking-wider text-[#9db0c7] uppercase">
                Clock
              </div>
              <div
                data-testid="hud-timer"
                className={`font-mono-num text-xl sm:text-2xl font-bold leading-none ${
                  lowTime ? 'text-[#ff7661]' : 'text-[#f5efe6]'
                }`}
              >
                {timeStr}
              </div>
            </div>

            <div className="w-px h-7 sm:h-8 bg-[#f5efe6]/15" />

            <div className="min-w-[70px] sm:min-w-[82px]">
              <div className="flex items-center justify-between gap-1.5">
                <span className="text-[10px] font-semibold tracking-wider text-[#9db0c7] uppercase">
                  {hud.isDrifting ? 'Drift' : 'Combo'}
                </span>
                <span
                  data-testid="hud-combo"
                  className={`font-mono-num text-base sm:text-lg font-bold leading-none ${
                    hud.multiplier > 1 ? 'text-[#ffbe55]' : 'text-[#b8c7da]'
                  }`}
                >
                  {hud.multiplier}x
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#0d1522] overflow-hidden">
                <div
                  className="h-full bg-[#f0a626] origin-left transition-transform duration-100"
                  style={{ width: '100%', transform: `scaleX(${hud.comboTimerRatio})` }}
                />
              </div>
            </div>

            <div className="w-px h-7 sm:h-8 bg-[#f5efe6]/15" />

            <div data-testid="hud-weather" className="min-w-[86px] sm:min-w-[106px]">
              <div className="flex items-center gap-1 text-[10px] font-semibold tracking-wider text-[#9db0c7] uppercase">
                {hud.weatherKind === 'whiteout' || hud.weatherKind === 'squall' ? (
                  <Wind className="w-3 h-3 text-[#9bd6ff] shrink-0" aria-hidden="true" />
                ) : hud.weatherKind === 'flurry' ? (
                  <CloudSnow className="w-3 h-3 text-[#b8dcff] shrink-0" aria-hidden="true" />
                ) : (
                  <Snowflake className="w-3 h-3 text-[#9db0c7] shrink-0" aria-hidden="true" />
                )}
                <span>Weather</span>
              </div>
              <div className="flex items-baseline justify-between gap-1.5 mt-0.5">
                <span
                  className={`text-xs font-bold whitespace-nowrap leading-tight ${
                    hud.weatherKind === 'whiteout'
                      ? 'text-[#ff9c8a]'
                      : hud.weatherKind === 'squall'
                        ? 'text-[#ffbe55]'
                        : hud.weatherKind === 'flurry'
                          ? 'text-[#9bd6ff]'
                          : 'text-[#e6effa]'
                  }`}
                >
                  {hud.weatherLabel}
                </span>
                {hud.weatherSpeedPct < 100 && (
                  <span className="font-mono-num text-[10px] font-semibold text-[#b8c7da] whitespace-nowrap">
                    {hud.weatherSpeedPct}%
                  </span>
                )}
              </div>
            </div>
          </div>

          {hud.toastText && (
            <div
              key={hud.toastKey}
              className="px-3.5 py-1 rounded-lg bg-[#d95338] text-[#fff9f2] text-xs font-bold tracking-wide shadow-md border border-[#fff9f2]/20"
            >
              {hud.toastText}
            </div>
          )}
        </div>

        {/* Top-Right: Square Icon Utility Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto order-2 sm:order-3">
          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
            title="Mute (M)"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#162030]/90 border border-[#f5efe6]/15 text-[#f5efe6] hover:bg-[#233248] flex items-center justify-center shadow-lg transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause shift (P)"
            title="Pause (P)"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#162030]/90 border border-[#f5efe6]/15 text-[#f5efe6] hover:bg-[#233248] flex items-center justify-center shadow-lg transition-colors cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Restart block (R)"
            title="Restart Block (R)"
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-[#162030]/90 border border-[#f5efe6]/15 text-[#f5efe6] hover:bg-[#233248] flex items-center justify-center shadow-lg transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Bottom Perimeter: Touch Controls (mobile/tablet) + Compact Boost & Priority Curb Counter */}
      <div className="flex flex-col gap-2.5">
        {/* Touch Controls visible on mobile/small viewports */}
        <div
          data-testid="mobile-touch-controls"
          className="flex md:hidden items-end justify-between gap-3 pointer-events-auto touch-none select-none"
        >
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Steer Left"
              data-testid="touch-left"
              {...bindTouchKey('left')}
              className="w-14 h-14 rounded-2xl bg-[#162030]/90 active:bg-[#f0a626] border border-[#f5efe6]/25 text-[#f5efe6] active:text-[#162030] flex items-center justify-center shadow-lg touch-none"
            >
              <ArrowLeft className="w-6 h-6" />
            </button>
            <button
              type="button"
              aria-label="Steer Right"
              data-testid="touch-right"
              {...bindTouchKey('right')}
              className="w-14 h-14 rounded-2xl bg-[#162030]/90 active:bg-[#f0a626] border border-[#f5efe6]/25 text-[#f5efe6] active:text-[#162030] flex items-center justify-center shadow-lg touch-none"
            >
              <ArrowRight className="w-6 h-6" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Boost and Drift"
              data-testid="touch-boost"
              {...bindTouchKey('boost')}
              className="w-14 h-14 rounded-2xl bg-[#f0a626]/92 active:bg-[#ffba42] border border-[#ffcf75]/50 text-[#162030] flex flex-col items-center justify-center shadow-lg touch-none"
            >
              <Flame className="w-5 h-5" />
              <span className="text-[10px] font-bold leading-none mt-0.5">Turbo</span>
            </button>
            <button
              type="button"
              aria-label="Drive Forward"
              data-testid="touch-drive"
              {...bindTouchKey('forward')}
              className="w-16 h-16 rounded-2xl bg-[#d95338]/95 active:bg-[#e56247] border border-[#fff9f2]/30 text-[#fff9f2] flex flex-col items-center justify-center shadow-lg touch-none"
            >
              <ArrowUp className="w-6 h-6" />
              <span className="text-[10px] font-bold leading-none mt-0.5">Drive</span>
            </button>
          </div>
        </div>

        <div className="flex items-end justify-between gap-4">
          <div className="bg-[#162030]/90 border border-[#f5efe6]/15 rounded-xl px-3.5 py-2 sm:py-2.5 shadow-lg flex items-center gap-3 sm:gap-4">
            <div className="w-28 sm:w-32">
              <div className="flex items-center justify-between text-[11px] font-semibold text-[#b8c7da] mb-1">
                <span>Turbo Boost</span>
                <span className="font-mono-num text-[#f5efe6]">{Math.round(hud.boostEnergy)}%</span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#0d1522] overflow-hidden border border-[#f5efe6]/10">
                <div
                  className={`h-full origin-left transition-transform duration-100 ${
                    hud.isBoosting ? 'bg-[#ff7b47]' : 'bg-[#f0a626]'
                  }`}
                  style={{ width: '100%', transform: `scaleX(${hud.boostEnergy / 100})` }}
                />
              </div>
            </div>

            {hud.curbsTotal > 0 && (
              <>
                <div className="w-px h-7 bg-[#f5efe6]/15" />
                <div>
                  <div className="text-[10px] font-semibold text-[#9db0c7] uppercase">
                    Priority Curbs
                  </div>
                  <div className="font-mono-num text-sm font-bold text-[#ffbe55]">
                    {hud.curbsCompleted} / {hud.curbsTotal}
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="hidden md:block px-3 py-1 rounded-md bg-[#162030]/82 text-xs font-medium text-[#e6effa] shadow-md">
            Drive WASD · Boost Space · Gold Curbs +4s
          </div>
        </div>
      </div>
    </div>
  );
};
