import React, { useState } from 'react';
import { Check, Download, Share, WifiOff, X } from 'lucide-react';
import { useOfflineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const OfflineStatusBadge: React.FC = () => {
  const { isOnline, offlineReady } = useOfflineStatus();

  if (!isOnline) {
    return (
      <div
        data-testid="offline-status"
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#162030]/92 border border-[#f0a626]/40 text-xs font-semibold text-[#ffbe55] shadow-lg"
      >
        <WifiOff className="w-3.5 h-3.5 shrink-0" />
        <span>Offline Mode</span>
      </div>
    );
  }

  if (offlineReady) {
    return (
      <div
        data-testid="offline-status"
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#162030]/92 border border-[#4be39a]/35 text-xs font-semibold text-[#7ce0b2] shadow-lg"
      >
        <Check className="w-3.5 h-3.5 shrink-0" />
        <span>Offline Ready</span>
      </div>
    );
  }

  return null;
};

export const PWAInstallButton: React.FC = () => {
  const { canPromptInstall, isIOS, isInstalled, promptInstall } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (canPromptInstall) {
    return (
      <button
        type="button"
        tabIndex={-1}
        data-testid="pwa-install-btn"
        onClick={(e) => {
          e.currentTarget.blur();
          void promptInstall();
        }}
        className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#f0a626] hover:bg-[#ffba42] text-[#162030] font-bold text-xs shadow-lg transition-colors cursor-pointer whitespace-nowrap"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          tabIndex={-1}
          data-testid="pwa-ios-btn"
          onClick={(e) => {
            e.currentTarget.blur();
            setShowIOSGuide(true);
          }}
          className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#162030]/92 border border-[#f0a626]/40 hover:bg-[#223149] text-[#ffbe55] font-semibold text-xs shadow-lg transition-colors cursor-pointer whitespace-nowrap"
        >
          <Share className="w-3.5 h-3.5 shrink-0" />
          <span>Install</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0d1522]/80 p-4 pointer-events-auto">
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Install Timberline Plow on iOS"
              className="w-full max-w-sm rounded-2xl bg-[#162030] border border-[#f5efe6]/20 p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-lg font-bold text-[#f5efe6]">
                  Play Offline on iPhone &amp; iPad
                </h3>
                <button
                  type="button"
                  aria-label="Close install instructions"
                  onClick={() => setShowIOSGuide(false)}
                  className="w-8 h-8 rounded-lg bg-[#223149] text-[#f5efe6] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2.5 text-sm text-[#c8d5e6]">
                <li className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#f0a626] text-[#162030] font-bold text-xs flex items-center justify-center shrink-0">
                    1
                  </span>
                  <span>
                    Tap the <strong>Share</strong> icon in Safari&apos;s bar.
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#f0a626] text-[#162030] font-bold text-xs flex items-center justify-center shrink-0">
                    2
                  </span>
                  <span>
                    Choose <strong>Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#f0a626] text-[#162030] font-bold text-xs flex items-center justify-center shrink-0">
                    3
                  </span>
                  <span>Launch anytime with full offline progress saved.</span>
                </li>
              </ol>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
