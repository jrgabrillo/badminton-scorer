import { useState } from 'react';
import type { SyncConnectionStatus } from '../services/remoteSync';

interface ControlBarProps {
  mode: 'host' | 'remote';
  remoteConnected: boolean;
  remoteCode: string | null;
  syncStatus: SyncConnectionStatus;
  voiceSupported: boolean;
  voiceEnabled: boolean;
  voiceListening: boolean;
  ttsMuted: boolean;
  wakeLockSupported: boolean;
  keepAwake: boolean;
  wakeLockActive: boolean;
  onSwap: () => void;
  onReset: () => void;
  onToggleRemoteModal: () => void;
  onToggleVoice: () => void;
  onToggleTtsMute: () => void;
  onToggleKeepAwake: () => void;
}

export function ControlBar({
  mode,
  remoteConnected,
  remoteCode,
  syncStatus,
  voiceSupported,
  voiceEnabled,
  voiceListening,
  ttsMuted,
  wakeLockSupported,
  keepAwake,
  wakeLockActive,
  onSwap,
  onReset,
  onToggleRemoteModal,
  onToggleVoice,
  onToggleTtsMute,
  onToggleKeepAwake,
}: ControlBarProps) {
  const [confirmingReset, setConfirmingReset] = useState(false);

  const handleConfirmReset = () => {
    onReset();
    setConfirmingReset(false);
  };

  return (
    <div
      className="absolute bottom-3 sm:bottom-5 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full bg-black/45 backdrop-blur-md border border-white/15 shadow-xl"
      role="toolbar"
      aria-label="Scoreboard controls"
    >
      {confirmingReset ? (
        <>
          <span className="text-xs font-semibold text-white/90 pl-1 pr-1">
            Reset scores?
          </span>
          <button
            type="button"
            onClick={handleConfirmReset}
            className="px-2.5 py-1 rounded-full text-xs font-bold bg-white text-neutral-900 hover:bg-white/90 transition cursor-pointer"
          >
            Yes
          </button>
          <button
            type="button"
            onClick={() => setConfirmingReset(false)}
            className="px-2.5 py-1 rounded-full text-xs font-semibold text-white/85 hover:bg-white/15 transition cursor-pointer"
          >
            Cancel
          </button>
        </>
      ) : (
        <>
          <button
            type="button"
            onClick={onSwap}
            className="px-2 sm:px-2.5 py-1 rounded-full text-xs font-semibold text-white/90 hover:bg-white/15 active:scale-95 transition cursor-pointer"
            aria-label="Swap sides"
          >
            ⇄ Swap
          </button>
          <div className="w-[1px] h-4 bg-white/20" aria-hidden="true" />
          <button
            type="button"
            onClick={() => setConfirmingReset(true)}
            className="px-2 sm:px-2.5 py-1 rounded-full text-xs font-semibold text-white/90 hover:bg-white/15 active:scale-95 transition cursor-pointer"
            aria-label="Reset scores"
          >
            ↺ Reset
          </button>
          <div className="w-[1px] h-4 bg-white/20" aria-hidden="true" />
          <button
            type="button"
            data-testid="toggle-remote-button"
            onClick={onToggleRemoteModal}
            className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1 rounded-full text-xs font-semibold text-white/90 hover:bg-white/15 active:scale-95 transition cursor-pointer"
            aria-label={mode === 'remote' ? 'Remote connection status' : 'Show QR code'}
          >
            {mode === 'remote' ? (
              <>
                <span
                  className={`w-2 h-2 rounded-full ${
                    syncStatus === 'connected' ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
                  }`}
                />
                <span className="font-mono">{remoteCode ?? 'Remote'}</span>
              </>
            ) : (
              <>
                {remoteConnected && (
                  <span
                    data-testid="remote-connected-dot"
                    className="w-2 h-2 rounded-full bg-emerald-400"
                    aria-hidden="true"
                  />
                )}
                <span>QR</span>
              </>
            )}
          </button>
          {voiceSupported && (
            <>
              <div className="w-[1px] h-4 bg-white/20" aria-hidden="true" />
              <button
                type="button"
                data-testid="toggle-voice-button"
                onClick={onToggleVoice}
                aria-pressed={voiceEnabled}
                aria-label={voiceEnabled ? 'Turn off voice scoring' : 'Turn on voice scoring'}
                className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-full text-xs font-semibold active:scale-95 transition cursor-pointer ${
                  voiceEnabled
                    ? 'bg-emerald-500/85 text-white shadow-sm'
                    : 'text-white/90 hover:bg-white/15'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    voiceListening
                      ? 'bg-white animate-pulse'
                      : voiceEnabled
                        ? 'bg-amber-200'
                        : 'hidden'
                  }`}
                  aria-hidden="true"
                />
                <span>🎙</span>
              </button>
              {voiceEnabled && (
                <button
                  type="button"
                  data-testid="toggle-tts-button"
                  onClick={onToggleTtsMute}
                  aria-label={ttsMuted ? 'Unmute spoken score' : 'Mute spoken score'}
                  className="px-1.5 py-1 rounded-full text-xs text-white/90 hover:bg-white/15 active:scale-95 transition cursor-pointer"
                >
                  {ttsMuted ? '🔇' : '🔊'}
                </button>
              )}
            </>
          )}
          {wakeLockSupported && (
            <>
              <div className="w-[1px] h-4 bg-white/20" aria-hidden="true" />
              <button
                type="button"
                data-testid="toggle-awake-button"
                onClick={onToggleKeepAwake}
                aria-pressed={keepAwake}
                aria-label={
                  keepAwake ? 'Disable keep screen awake' : 'Enable keep screen awake'
                }
                title={
                  keepAwake
                    ? wakeLockActive
                      ? 'Screen awake (ON)'
                      : 'Screen awake (pending interaction)'
                    : 'Screen awake (OFF)'
                }
                className={`px-2 py-1 rounded-full text-xs font-semibold active:scale-95 transition cursor-pointer ${
                  keepAwake
                    ? 'bg-amber-400/25 text-amber-200 border border-amber-300/40'
                    : 'text-white/55 hover:bg-white/15 hover:text-white/90'
                }`}
              >
                ☀
              </button>
            </>
          )}
        </>
      )}
    </div>
  );
}
