import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import QRCode from 'qrcode';
import type { SyncConnectionStatus } from '../services/remoteSync';
import {
  buildJoinUrl,
  formatSessionCode,
  isValidSessionCode,
  normalizeSessionCode,
  SESSION_CODE_LENGTH,
} from '../utils/sessionCode';

interface RemoteModalProps {
  mode: 'host' | 'remote';
  hostCode: string;
  remoteCode: string | null;
  remoteConnected: boolean;
  syncStatus: SyncConnectionStatus;
  syncError: string | null;
  initialTab?: 'host' | 'join';
  onClose: () => void;
  onRegenerateCode: () => void;
  onKickRemote: () => void;
  onJoinRemote: (code: string) => Promise<void>;
  onDisconnectRemote: () => void;
}

export function RemoteModal({
  mode,
  hostCode,
  remoteCode,
  remoteConnected,
  syncStatus,
  syncError,
  initialTab = 'host',
  onClose,
  onRegenerateCode,
  onKickRemote,
  onJoinRemote,
  onDisconnectRemote,
}: RemoteModalProps) {
  const [tab, setTab] = useState<'host' | 'join'>(initialTab);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [joinInput, setJoinInput] = useState<string>('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [copiedLabel, setCopiedLabel] = useState<'code' | 'link' | null>(null);

  const joinUrl = buildJoinUrl(hostCode);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(joinUrl, {
      width: 220,
      margin: 1,
      color: { dark: '#0a0a0a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [joinUrl]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleCopy = async (kind: 'code' | 'link') => {
    const text = kind === 'code' ? hostCode : joinUrl;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedLabel(kind);
      window.setTimeout(() => setCopiedLabel(null), 1600);
    } catch {
      // Clipboard API may be unavailable on insecure origins
    }
  };

  const handleJoinSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const normalized = normalizeSessionCode(joinInput);
    if (!isValidSessionCode(normalized)) {
      setJoinError(`Enter an ${SESSION_CODE_LENGTH}-character alphanumeric code.`);
      return;
    }

    setJoining(true);
    setJoinError(null);
    try {
      await onJoinRemote(normalized);
      onClose();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Unable to connect to remote session.';
      setJoinError(message);
    } finally {
      setJoining(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="remote-modal-title"
      className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3"
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-md max-h-[92%] overflow-y-auto rounded-2xl bg-neutral-900 border border-white/15 p-4 sm:p-5 shadow-2xl text-white space-y-3.5">
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <h2 id="remote-modal-title" className="text-sm font-bold tracking-wide uppercase">
            {mode === 'remote' ? 'Remote Controller' : 'Remote Device Pairing'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close remote dialog"
            className="px-2 py-0.5 rounded-lg text-xs font-semibold text-white/70 hover:bg-white/10 hover:text-white transition cursor-pointer"
          >
            ✕
          </button>
        </div>

        {mode === 'remote' && remoteCode ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-neutral-800/80 border border-white/10 p-4 text-center space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold">
                <span
                  className={`w-2 h-2 rounded-full ${
                    syncStatus === 'connected'
                      ? 'bg-emerald-400'
                      : syncStatus === 'reconnecting' || syncStatus === 'connecting'
                        ? 'bg-amber-400 animate-pulse'
                        : 'bg-red-400'
                  }`}
                />
                <span>
                  {syncStatus === 'connected'
                    ? 'Connected to Host'
                    : syncStatus === 'reconnecting'
                      ? 'Reconnecting to Host...'
                      : syncStatus === 'connecting'
                        ? 'Connecting...'
                        : 'Connection Issue'}
                </span>
              </div>
              <div
                data-testid="connected-remote-code"
                className="font-mono text-2xl font-black tracking-[0.22em] text-white"
              >
                {formatSessionCode(remoteCode)}
              </div>
              <p className="text-xs text-white/60">
                Swipes, Swap, Reset, and Team Name edits sync live to the host scoreboard.
              </p>
              {syncError && <p className="text-xs text-amber-300">{syncError}</p>}
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white/80 hover:bg-white/10 transition cursor-pointer"
              >
                Keep Controlling
              </button>
              <button
                type="button"
                onClick={() => {
                  onDisconnectRemote();
                  onClose();
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-500 text-white transition cursor-pointer"
              >
                Disconnect
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Mode Tabs: Host QR vs Join Remote */}
            <div className="grid grid-cols-2 rounded-xl bg-neutral-800 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setTab('host')}
                className={`py-1.5 rounded-lg transition cursor-pointer ${
                  tab === 'host'
                    ? 'bg-white text-neutral-900 shadow-sm'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                Host QR Code
              </button>
              <button
                type="button"
                onClick={() => setTab('join')}
                className={`py-1.5 rounded-lg transition cursor-pointer ${
                  tab === 'join'
                    ? 'bg-white text-neutral-900 shadow-sm'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                Join a Host
              </button>
            </div>

            {tab === 'host' ? (
              <div className="flex flex-col sm:flex-row items-center gap-4">
                {/* QR Image */}
                <div className="shrink-0 rounded-xl bg-white p-2.5 shadow-md">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`QR code for session ${hostCode}`}
                      data-testid="host-qr-image"
                      className="w-32 h-32 sm:w-40 sm:h-40 block"
                    />
                  ) : (
                    <div className="w-32 h-32 sm:w-40 sm:h-40 flex items-center justify-center text-xs text-neutral-500">
                      Generating QR...
                    </div>
                  )}
                </div>

                {/* Code + Status + Actions */}
                <div className="flex-1 w-full space-y-2.5 text-center sm:text-left">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-white/55">
                      8-Character Code
                    </div>
                    <div
                      data-testid="host-session-code"
                      className="font-mono text-2xl font-black tracking-[0.2em] text-white mt-0.5"
                    >
                      {formatSessionCode(hostCode)}
                    </div>
                  </div>

                  {/* Status Pill */}
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-xs font-medium">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        remoteConnected
                          ? 'bg-emerald-400'
                          : syncStatus === 'connected'
                            ? 'bg-sky-400'
                            : 'bg-amber-400'
                      }`}
                    />
                    <span>
                      {remoteConnected
                        ? '1 Remote Connected'
                        : syncStatus === 'connected'
                          ? 'Ready · Max 1 remote'
                          : syncStatus === 'connecting'
                            ? 'Connecting sync...'
                            : 'Offline · Local scoring active'}
                    </span>
                  </div>

                  {syncError && (
                    <p className="text-xs text-amber-300 leading-snug">{syncError}</p>
                  )}

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => void handleCopy('code')}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20 transition cursor-pointer"
                    >
                      {copiedLabel === 'code' ? 'Copied!' : 'Copy Code'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopy('link')}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20 transition cursor-pointer"
                    >
                      {copiedLabel === 'link' ? 'Copied!' : 'Copy Link'}
                    </button>
                    <button
                      type="button"
                      onClick={onRegenerateCode}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20 transition cursor-pointer"
                    >
                      New Code
                    </button>
                    {remoteConnected && (
                      <button
                        type="button"
                        onClick={onKickRemote}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-red-600/80 hover:bg-red-500 transition cursor-pointer"
                      >
                        Disconnect Remote
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <form onSubmit={handleJoinSubmit} className="space-y-3">
                <p className="text-xs text-white/70">
                  Enter the 8-character code displayed on the host scoreboard to control it remotely.
                </p>
                <input
                  type="text"
                  value={joinInput}
                  maxLength={SESSION_CODE_LENGTH}
                  placeholder="e.g. K7M3P9X2"
                  aria-label="8-character host code"
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(event) => {
                    setJoinInput(normalizeSessionCode(event.target.value));
                    setJoinError(null);
                  }}
                  className="w-full rounded-xl bg-neutral-800 border border-white/20 px-3.5 py-2.5 font-mono text-lg font-bold tracking-[0.22em] text-center uppercase text-white placeholder:text-white/35 focus:outline-none focus:ring-2 focus:ring-white/60 select-text"
                />

                {joinError && (
                  <p role="alert" className="text-xs text-red-400 text-center">
                    {joinError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold text-white/80 hover:bg-white/10 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={joining || joinInput.length < SESSION_CODE_LENGTH}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 disabled:opacity-45 text-white transition cursor-pointer"
                  >
                    {joining ? 'Connecting...' : 'Connect'}
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}
