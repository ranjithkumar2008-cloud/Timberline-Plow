import React from 'react';
import { Lock, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { LEVELS } from '../game/levels';
import { OfflineStatusBadge, PWAInstallButton } from './PWAInstallButton';

interface TitleOverlayProps {
  bestScore: number;
  highestDistrict: number;
  selectedDistrict: number;
  careerBucks: number;
  blocksCleared: number;
  hasCareerProgress: boolean;
  muted: boolean;
  onSelectDistrict: (district: number) => void;
  onStart: () => void;
  onResetCareer: () => void;
  onToggleMute: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  bestScore,
  highestDistrict,
  selectedDistrict,
  careerBucks,
  blocksCleared,
  hasCareerProgress,
  muted,
  onSelectDistrict,
  onStart,
  onResetCareer,
  onToggleMute,
}) => {
  const activeLevel = LEVELS[(selectedDistrict - 1) % LEVELS.length];

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-4 sm:p-8">
      {/* Top row: subtle best score, offline status, install & mute toggle */}
      <div className="flex items-start justify-between gap-2">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2">
          {bestScore > 0 && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#162030]/92 border border-[#f5efe6]/15 shadow-lg">
              <span className="text-xs font-medium text-[#a9b9ce]">Best Shift</span>
              <span className="font-mono-num text-sm font-bold text-[#ffbe55]">
                {Math.round(bestScore).toLocaleString()}
              </span>
            </div>
          )}
          {careerBucks > 0 && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#162030]/92 border border-[#f5efe6]/15 shadow-lg">
              <span className="text-xs font-medium text-[#a9b9ce]">Garage</span>
              <span className="font-mono-num text-sm font-bold text-[#7ce0b2]">
                ${Math.round(careerBucks)}
              </span>
            </div>
          )}
          <OfflineStatusBadge />
        </div>

        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="w-10 h-10 rounded-lg bg-[#162030]/92 border border-[#f5efe6]/15 text-[#f5efe6] hover:bg-[#223149] flex items-center justify-center transition-colors shadow-lg cursor-pointer"
          >
            {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Main Title Lockup over calm left negative space */}
      <div className="max-w-md my-auto">
        <div className="p-5 sm:p-7 rounded-2xl bg-[#162030]/90 border border-[#f5efe6]/15 shadow-2xl pointer-events-auto">
          {/* Bespoke inline SVG Title Crest & Wordmark */}
          <svg
            viewBox="0 0 360 118"
            className="w-full h-auto mb-3.5"
            role="img"
            aria-label="Timberline Plow"
          >
            <g transform="translate(4, 10)">
              <rect
                x="0"
                y="6"
                width="68"
                height="68"
                rx="14"
                fill="#223247"
                stroke="#f0a626"
                strokeWidth="2.5"
              />
              <polygon points="34,16 20,40 48,40" fill="#3e7865" />
              <polygon points="34,26 16,52 52,52" fill="#2d5d4e" />
              <path
                d="M12 56 Q34 49 56 56 L53 66 Q34 61 15 66 Z"
                fill="#f0a626"
                stroke="#162030"
                strokeWidth="2"
              />
              <circle cx="57" cy="48" r="3" fill="#e8f2ff" />
              <circle cx="11" cy="49" r="2.5" fill="#e8f2ff" />
            </g>

            <text
              x="88"
              y="46"
              fill="#f5efe6"
              fontFamily="'Bricolage Grotesque', system-ui, sans-serif"
              fontWeight="800"
              fontSize="36"
              letterSpacing="-0.8"
            >
              TIMBERLINE
            </text>
            <text
              x="88"
              y="80"
              fill="#f0a626"
              fontFamily="'Bricolage Grotesque', system-ui, sans-serif"
              fontWeight="800"
              fontSize="30"
              letterSpacing="3.5"
            >
              PLOW
            </text>
            <line x1="88" y1="94" x2="346" y2="94" stroke="#f5efe6" strokeOpacity="0.18" strokeWidth="2" />
            <text
              x="88"
              y="111"
              fill="#b5c4d8"
              fontFamily="'Plus Jakarta Sans', system-ui, sans-serif"
              fontWeight="600"
              fontSize="13"
            >
              Full Town Campaign · Offline Ready
            </text>
          </svg>

          <p className="text-xs sm:text-sm text-[#c8d5e6] leading-relaxed mb-4">
            Sweep 5 snow-blanketed town districts before sundown, chain clean-drift combos around corners, and save garage upgrades locally.
          </p>

          {/* Compact 5-District Campaign Selector */}
          <div className="mb-4">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-semibold text-[#f5efe6]">
                Block {selectedDistrict}: {activeLevel.name}
              </span>
              <span className="text-[#9db0c7]">
                {blocksCleared > 0 ? `${blocksCleared} Cleared` : activeLevel.subtitle}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-1.5" role="group" aria-label="Select District">
              {LEVELS.map((lvl, idx) => {
                const roundNum = idx + 1;
                const unlocked = roundNum <= highestDistrict;
                const selected = roundNum === selectedDistrict;
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    disabled={!unlocked}
                    data-testid={`district-btn-${roundNum}`}
                    aria-label={`Block ${roundNum}: ${lvl.name}${unlocked ? '' : ' (Locked)'}`}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectDistrict(roundNum);
                    }}
                    className={`py-2 px-1 rounded-lg border text-xs font-mono-num font-bold flex items-center justify-center gap-1 transition-colors ${
                      selected
                        ? 'bg-[#f0a626] border-[#ffcf75] text-[#162030] cursor-pointer'
                        : unlocked
                          ? 'bg-[#0f1724] border-[#f5efe6]/20 text-[#f5efe6] hover:bg-[#223149] cursor-pointer'
                          : 'bg-[#0d1522]/70 border-[#f5efe6]/8 text-[#5c6d82] cursor-not-allowed'
                    }`}
                  >
                    {unlocked ? (
                      <span>{roundNum}</span>
                    ) : (
                      <Lock className="w-3 h-3" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="w-full py-3.5 px-6 rounded-xl bg-[#d95338] hover:bg-[#e56247] active:translate-y-0.5 text-[#fff9f2] font-display font-bold text-lg tracking-wide shadow-lg transition-all cursor-pointer whitespace-nowrap"
          >
            {selectedDistrict > 1 ? `Start Block ${selectedDistrict}` : 'Start Shift'}
          </button>

          {hasCareerProgress && (
            <button
              type="button"
              data-testid="reset-career-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onResetCareer();
              }}
              className="mt-2.5 w-full py-1.5 px-3 rounded-lg text-xs font-medium text-[#9db0c7] hover:text-[#f5efe6] hover:bg-[#223149]/60 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Career Progress</span>
            </button>
          )}
        </div>
      </div>

      {/* Single flat borderless control-hint line in bottom safe margin */}
      <div className="flex justify-center">
        <p className="px-3.5 py-1 rounded-md bg-[#162030]/85 text-[11px] sm:text-sm font-medium text-[#e8f0fb] tracking-wide text-center shadow-md">
          WASD / Arrows or Touch Drive · Space Boost &amp; Drift · P Pause · M Mute
        </p>
      </div>
    </div>
  );
};
