import type { SyncConnectionStatus } from '../services/remoteSync';
import type { TeamId } from '../types/score';

interface WatchScoreboardProps {
  mode: 'host' | 'remote';
  remoteCode: string | null;
  syncStatus: SyncConnectionStatus;
  scores: Record<TeamId, number>;
  teamNames: Record<TeamId, string>;
  servingTeam: TeamId | null;
  swapped: boolean;
  voiceSupported: boolean;
  voiceEnabled: boolean;
  voiceListening: boolean;
  wakeLockSupported: boolean;
  keepAwake: boolean;
  onIncrement: (team: TeamId) => void;
  onDecrement: (team: TeamId) => void;
  onToggleVoice: () => void;
  onToggleKeepAwake: () => void;
  onOpenRemoteModal: () => void;
}

export function WatchScoreboard({
  mode,
  remoteCode,
  syncStatus,
  scores,
  teamNames,
  servingTeam,
  swapped,
  voiceSupported,
  voiceEnabled,
  voiceListening,
  wakeLockSupported,
  keepAwake,
  onIncrement,
  onDecrement,
  onToggleVoice,
  onToggleKeepAwake,
  onOpenRemoteModal,
}: WatchScoreboardProps) {
  const leftTeam: TeamId = swapped ? 'blue' : 'red';
  const rightTeam: TeamId = swapped ? 'red' : 'blue';

  const renderHalf = (team: TeamId) => {
    const isRed = team === 'red';
    const isServing = servingTeam === team;
    const score = scores[team];
    const serveSide = score % 2 === 1 ? '◀ L' : 'R ▶';

    return (
      <div
        key={team}
        className="relative flex-1 h-full flex flex-col items-center justify-between py-2 px-1 overflow-hidden"
        style={{
          background: isRed
            ? 'linear-gradient(155deg, #dc2626 0%, #991b1b 100%)'
            : 'linear-gradient(155deg, #2563eb 0%, #1e3a8a 100%)',
        }}
      >
        <span className="text-[11px] font-extrabold tracking-wider text-white/90 truncate max-w-full uppercase z-10">
          {teamNames[team]}
        </span>

        {/* Big 1-tap +1 target */}
        <button
          type="button"
          data-testid={`watch-score-btn-${team}`}
          aria-label={`Add 1 point to ${teamNames[team]}`}
          onClick={() => onIncrement(team)}
          className="relative flex-1 w-full flex items-center justify-center active:scale-95 transition cursor-pointer"
        >
          {isServing && (
            <div
              data-testid={`serve-circle-${team}`}
              aria-label={`${teamNames[team]} is serving`}
              className="absolute inset-0 pointer-events-none"
            >
              <div className="serve-circle-core" />
            </div>
          )}
          <span
            data-testid={`score-value-${team}`}
            className="relative z-10 text-6xl font-normal text-white leading-none tabular-nums"
            style={{ fontFamily: "'Special Gothic Condensed One', sans-serif" }}
          >
            {score}
          </span>
        </button>

        <div className="flex items-center gap-1.5 z-10">
          <button
            type="button"
            data-testid={`watch-minus-btn-${team}`}
            aria-label={`Subtract 1 point from ${teamNames[team]}`}
            onClick={() => onDecrement(team)}
            className="px-2 py-0.5 rounded-full bg-black/35 text-xs font-bold text-white active:scale-90 cursor-pointer"
          >
            -1
          </button>
          <span
            data-testid={`serve-side-${team}`}
            className="text-[10px] font-bold text-white/85"
          >
            {serveSide}
          </span>
        </div>
      </div>
    );
  };

  return (
    <main
      data-testid="watch-scoreboard-root"
      data-mode={mode}
      className="fixed inset-0 w-dvw h-dvh flex flex-col overflow-hidden bg-neutral-950 select-none"
    >
      {/* Split tap-to-score area */}
      <div className="flex-1 flex min-h-0">
        {renderHalf(leftTeam)}
        <div className="w-[2px] h-full bg-white/20 shrink-0" aria-hidden="true" />
        {renderHalf(rightTeam)}
      </div>

      {/* Compact Watch Footer Bar */}
      <div className="flex items-center justify-between px-2 py-1.5 bg-neutral-950 border-t border-white/15 text-xs text-white">
        <button
          type="button"
          data-testid="toggle-remote-button"
          onClick={onOpenRemoteModal}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 text-[11px] font-semibold cursor-pointer"
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              syncStatus === 'connected' ? 'bg-emerald-400' : 'bg-amber-400'
            }`}
          />
          <span>{mode === 'remote' && remoteCode ? remoteCode.slice(0, 4) : 'Pair'}</span>
        </button>

        <div className="flex items-center gap-1">
          {wakeLockSupported && (
            <button
              type="button"
              data-testid="toggle-awake-button"
              onClick={onToggleKeepAwake}
              aria-pressed={keepAwake}
              aria-label={keepAwake ? 'Disable keep screen awake' : 'Enable keep screen awake'}
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold cursor-pointer ${
                keepAwake ? 'bg-amber-400/25 text-amber-200' : 'bg-white/10 text-white/55'
              }`}
            >
              ☀
            </button>
          )}
          {voiceSupported && (
            <button
              type="button"
              data-testid="toggle-voice-button"
              onClick={onToggleVoice}
              aria-pressed={voiceEnabled}
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold cursor-pointer ${
                voiceEnabled ? 'bg-emerald-600 text-white' : 'bg-white/10 text-white/85'
              }`}
            >
              {voiceListening ? '🎙 ON' : '🎙 Mic'}
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
