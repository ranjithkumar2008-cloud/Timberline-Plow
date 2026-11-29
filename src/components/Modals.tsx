import React from 'react';
import { UPGRADE_DEFS } from '../game/levels';
import { getUpgradeCost } from '../game/simulation';
import { GameOutcome, HudSnapshot, UpgradeKey, UpgradeLevels } from '../game/types';

interface PauseModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  hud,
  onResume,
  onRestart,
  onTitle,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0d1522]/70 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Shift Paused"
        className="w-full max-w-sm rounded-2xl bg-[#162030] border border-[#f5efe6]/20 p-6 shadow-2xl"
      >
        <h2 className="font-display text-2xl font-bold text-[#f5efe6] mb-1">Shift Paused</h2>
        <p className="text-sm text-[#a9b9ce] mb-5">
          Block {hud.round} · {hud.levelName}
        </p>

        <div className="grid grid-cols-2 gap-3 mb-6">
          <div className="rounded-xl bg-[#0f1724] border border-[#f5efe6]/10 p-3">
            <div className="text-xs text-[#9db0c7]">Cleared</div>
            <div className="font-mono-num text-xl font-bold text-[#7ce0b2]">
              {Math.round(hud.clearedPct)}%
            </div>
          </div>
          <div className="rounded-xl bg-[#0f1724] border border-[#f5efe6]/10 p-3">
            <div className="text-xs text-[#9db0c7]">Clock Left</div>
            <div className="font-mono-num text-xl font-bold text-[#f5efe6]">
              {Math.max(0, Math.ceil(hud.timeRemaining))}s
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onResume();
            }}
            className="w-full py-3 px-4 rounded-xl bg-[#d95338] hover:bg-[#e56247] text-[#fff9f2] font-display font-bold text-base cursor-pointer transition-colors"
          >
            Resume Shift
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-[#223149] hover:bg-[#2c3e5b] text-[#f5efe6] font-semibold text-sm cursor-pointer transition-colors"
          >
            Restart Block
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onTitle();
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-transparent hover:bg-[#223149]/60 text-[#b8c7da] font-semibold text-sm cursor-pointer transition-colors"
          >
            Main Title
          </button>
        </div>
      </div>
    </div>
  );
};

interface OutcomeModalProps {
  outcome: GameOutcome;
  hud: HudSnapshot;
  upgrades: UpgradeLevels;
  onBuyUpgrade: (key: UpgradeKey) => void;
  onNextOrRetry: () => void;
  onTitle: () => void;
}

const UpgradeIcon: React.FC<{ type: UpgradeKey }> = ({ type }) => {
  switch (type) {
    case 'bladeWidth':
      return (
        <svg viewBox="0 0 24 24" className="w-6 h-6 shrink-0" aria-hidden="true">
          <path d="M3 15 L6 8 L18 8 L21 15 Q12 18 3 15 Z" fill="#f0a626" stroke="#162030" strokeWidth="1.6" />
          <path d="M7 11 L17 11" stroke="#162030" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'engineBoost':
      return (
        <svg viewBox="0 0 24 24" className="w-6 h-6 shrink-0" aria-hidden="true">
          <path d="M13 3 L5 14 H12 L11 21 L19 10 H12 Z" fill="#ff7b47" stroke="#162030" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      );
    case 'heatedTires':
      return (
        <svg viewBox="0 0 24 24" className="w-6 h-6 shrink-0" aria-hidden="true">
          <circle cx="12" cy="12" r="8" fill="#2c3b52" stroke="#f0a626" strokeWidth="2.4" strokeDasharray="3 2" />
          <circle cx="12" cy="12" r="3" fill="#f5efe6" />
        </svg>
      );
    case 'saltMelter':
      return (
        <svg viewBox="0 0 24 24" className="w-6 h-6 shrink-0" aria-hidden="true">
          <path d="M12 4 C8 9 7 12.5 7 15 A5 5 0 0 0 17 15 C17 12.5 16 9 12 4 Z" fill="#ffb347" stroke="#162030" strokeWidth="1.6" />
        </svg>
      );
  }
};

export const OutcomeModal: React.FC<OutcomeModalProps> = ({
  outcome,
  hud,
  upgrades,
  onBuyUpgrade,
  onNextOrRetry,
  onTitle,
}) => {
  if (outcome === 'victory') {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0d1522]/75 p-4">
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Block Cleared and Plow Garage"
          className="w-full max-w-2xl rounded-2xl bg-[#162030] border border-[#f5efe6]/20 p-6 sm:p-7 shadow-2xl max-h-[92vh] overflow-y-auto"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#7ce0b2]">
                Block {hud.round} Cleared
              </h2>
              <p className="text-sm text-[#b8c7da]">
                {hud.levelName} · Outfit your plow for the next district
              </p>
            </div>
            <div className="px-4 py-2 rounded-xl bg-[#0f1724] border border-[#f0a626]/35 flex items-center gap-2">
              <span className="text-xs font-semibold text-[#b8c7da]">Snow Bucks</span>
              <span data-testid="shop-bucks" className="font-mono-num text-xl font-bold text-[#ffbe55]">
                ${Math.round(hud.snowBucks)}
              </span>
            </div>
          </div>

          {/* 3 Mastery Stat Tiles */}
          <div className="grid grid-cols-3 gap-3 mb-6">
            <div className="rounded-xl bg-[#0f1724] border border-[#f5efe6]/10 p-3">
              <div className="text-xs text-[#9db0c7]">Snow Cleared</div>
              <div className="font-mono-num text-lg sm:text-xl font-bold text-[#f5efe6]">
                {Math.round(hud.clearedPct)}%
              </div>
            </div>
            <div className="rounded-xl bg-[#0f1724] border border-[#f5efe6]/10 p-3">
              <div className="text-xs text-[#9db0c7]">Peak Combo</div>
              <div className="font-mono-num text-lg sm:text-xl font-bold text-[#ffbe55]">
                {hud.peakCombo}x
              </div>
            </div>
            <div className="rounded-xl bg-[#0f1724] border border-[#f5efe6]/10 p-3">
              <div className="text-xs text-[#9db0c7]">Total Score</div>
              <div className="font-mono-num text-lg sm:text-xl font-bold text-[#f5efe6]">
                {Math.round(hud.score).toLocaleString()}
              </div>
            </div>
          </div>

          {/* Plow Garage Upgrades */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-6">
            {UPGRADE_DEFS.map((def) => {
              const lvl = upgrades[def.key];
              const isMax = lvl >= def.maxLevel;
              const cost = getUpgradeCost(def.key, lvl);
              const canAfford = !isMax && hud.snowBucks >= cost;

              return (
                <div
                  key={def.key}
                  className="rounded-xl bg-[#0f1724] border border-[#f5efe6]/12 p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-2">
                        <UpgradeIcon type={def.key} />
                        <span className="font-display font-bold text-base text-[#f5efe6]">
                          {def.name}
                        </span>
                      </div>
                      {/* Tier Pips */}
                      <div className="flex items-center gap-1" aria-label={`Level ${lvl} of ${def.maxLevel}`}>
                        {Array.from({ length: def.maxLevel }).map((_, i) => (
                          <span
                            key={i}
                            className={`w-2.5 h-2.5 rounded-sm border ${
                              i < lvl
                                ? 'bg-[#f0a626] border-[#ffcf75]'
                                : 'bg-[#1a2638] border-[#f5efe6]/20'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    <p className="text-xs text-[#a9b9ce] leading-relaxed">{def.effectLabel}</p>
                  </div>

                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onBuyUpgrade(def.key);
                    }}
                    className={`w-full py-2 px-3 rounded-lg font-semibold text-xs whitespace-nowrap transition-colors ${
                      isMax
                        ? 'bg-[#1f2e43] text-[#7ce0b2] cursor-default'
                        : canAfford
                          ? 'bg-[#f0a626] hover:bg-[#ffba42] text-[#162030] cursor-pointer font-bold'
                          : 'bg-[#1a2638] text-[#6d7f96] cursor-not-allowed'
                    }`}
                  >
                    {isMax ? 'Maxed Out' : `Upgrade · $${cost}`}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onNextOrRetry();
              }}
              className="flex-1 py-3.5 px-6 rounded-xl bg-[#d95338] hover:bg-[#e56247] text-[#fff9f2] font-display font-bold text-base cursor-pointer transition-colors whitespace-nowrap"
            >
              Next Block
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onTitle();
              }}
              className="py-3.5 px-5 rounded-xl bg-[#223149] hover:bg-[#2c3e5b] text-[#d8e3f2] font-semibold text-sm cursor-pointer transition-colors whitespace-nowrap"
            >
              Main Title
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Defeat / Time Up Modal
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0d1522]/75 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Shift Ended"
        className="w-full max-w-md rounded-2xl bg-[#162030] border border-[#f5efe6]/20 p-6 sm:p-7 shadow-2xl"
      >
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#ff7661] mb-1">
          Time Up
        </h2>
        <p className="text-sm text-[#b8c7da] mb-5">
          Block {hud.round} · {hud.levelName} needed {Math.round(hud.targetPct)}% cleared
        </p>

        <div className="grid grid-cols-3 gap-3 mb-6">
          <div className="rounded-xl bg-[#0f1724] border border-[#f5efe6]/10 p-3">
            <div className="text-xs text-[#9db0c7]">Cleared</div>
            <div className="font-mono-num text-lg font-bold text-[#f5efe6]">
              {Math.round(hud.clearedPct)}%
            </div>
          </div>
          <div className="rounded-xl bg-[#0f1724] border border-[#f5efe6]/10 p-3">
            <div className="text-xs text-[#9db0c7]">Blocks</div>
            <div className="font-mono-num text-lg font-bold text-[#7ce0b2]">
              {hud.blocksCleared}
            </div>
          </div>
          <div className="rounded-xl bg-[#0f1724] border border-[#f5efe6]/10 p-3">
            <div className="text-xs text-[#9db0c7]">Best Score</div>
            <div className="font-mono-num text-lg font-bold text-[#ffbe55]">
              {Math.round(hud.bestScore).toLocaleString()}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onNextOrRetry();
            }}
            className="w-full py-3.5 px-6 rounded-xl bg-[#d95338] hover:bg-[#e56247] text-[#fff9f2] font-display font-bold text-base cursor-pointer transition-colors"
          >
            Try Again
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onTitle();
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-[#223149] hover:bg-[#2c3e5b] text-[#d8e3f2] font-semibold text-sm cursor-pointer transition-colors"
          >
            Main Title
          </button>
        </div>
      </div>
    </div>
  );
};
