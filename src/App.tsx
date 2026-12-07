import { useCallback, useEffect, useRef, useState } from 'react';
import { ControlBar } from './components/ControlBar';
import { RemoteModal } from './components/RemoteModal';
import { ScorePanel } from './components/ScorePanel';
import { TeamNameModal } from './components/TeamNameModal';
import { WatchScoreboard } from './components/WatchScoreboard';
import { usePortraitRotation } from './hooks/usePortraitRotation';
import { useVoiceScoring } from './hooks/useVoiceScoring';
import { useWakeLock } from './hooks/useWakeLock';
import { useWatchMode } from './hooks/useWatchMode';
import { isFirebaseConfigured } from './lib/firebase';
import {
  joinRemoteSession,
  startHostSession,
  type HostSyncHandle,
  type RemoteSyncHandle,
  type SessionLastAction,
  type SessionStatePayload,
  type SyncConnectionStatus,
} from './services/remoteSync';
import type { DeltaBadge, FlipTransition, TeamId } from './types/score';
import {
  clearJoinCodeFromUrl,
  generateSessionCode,
  getJoinCodeFromUrl,
} from './utils/sessionCode';
import {
  MAX_SCORE,
  MIN_SCORE,
  clearStoredScores,
  clearStoredServingTeam,
  loadOrCreateHostSessionCode,
  loadScores,
  loadServingTeam,
  loadSwapped,
  loadTeamNames,
  normalizeTeamName,
  saveHostSessionCode,
  saveScores,
  saveServingTeam,
  saveSwapped,
  saveTeamNames,
} from './utils/storage';
import { speakScoreConfirmation } from './utils/voiceCommands';

const DELTA_LIFETIME_MS = 680;
const SHAKE_DURATION_MS = 300;

interface AppProps {
  initialScores?: Record<TeamId, number>;
  /** Set false in isolated unit tests to skip live Firebase RTDB connections. */
  enableRemoteSync?: boolean;
}

export function App({ initialScores, enableRemoteSync = true }: AppProps) {
  const isWatchMode = useWatchMode();
  const isPortraitPhone = usePortraitRotation() && !isWatchMode;

  const [mode, setMode] = useState<'host' | 'remote'>('host');
  const [hostCode, setHostCode] = useState<string>(() => loadOrCreateHostSessionCode());
  const [remoteCode, setRemoteCode] = useState<string | null>(null);
  const [remoteConnected, setRemoteConnected] = useState(false);
  const [syncStatus, setSyncStatus] = useState<SyncConnectionStatus>('offline');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [remoteModalOpen, setRemoteModalOpen] = useState(false);
  const [remoteModalTab, setRemoteModalTab] = useState<'host' | 'join'>('host');
  const [remoteBanner, setRemoteBanner] = useState<string | null>(null);

  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [ttsMuted, setTtsMuted] = useState(false);
  const [keepAwake, setKeepAwake] = useState(true);
  const wakeLock = useWakeLock(keepAwake);

  const [teamNames, setTeamNames] = useState<Record<TeamId, string>>(() => loadTeamNames());
  const [scores, setScores] = useState<Record<TeamId, number>>(
    () => initialScores ?? loadScores()
  );
  const [swapped, setSwapped] = useState<boolean>(() => loadSwapped());
  const [servingTeam, setServingTeam] = useState<TeamId | null>(() => loadServingTeam());
  const [editingTeam, setEditingTeam] = useState<TeamId | null>(null);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [transitions, setTransitions] = useState<Record<TeamId, FlipTransition | null>>({
    red: null,
    blue: null,
  });
  const [badges, setBadges] = useState<Record<TeamId, DeltaBadge[]>>({
    red: [],
    blue: [],
  });
  const [shaking, setShaking] = useState<Record<TeamId, boolean>>({
    red: false,
    blue: false,
  });

  const nextIdRef = useRef(1);
  const scoresRef = useRef(scores);
  scoresRef.current = scores;
  const teamNamesRef = useRef(teamNames);
  teamNamesRef.current = teamNames;
  const swappedRef = useRef(swapped);
  swappedRef.current = swapped;
  const servingTeamRef = useRef(servingTeam);
  servingTeamRef.current = servingTeam;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const ttsMutedRef = useRef(ttsMuted);
  ttsMutedRef.current = ttsMuted;

  const hostHandleRef = useRef<HostSyncHandle | null>(null);
  const remoteHandleRef = useRef<RemoteSyncHandle | null>(null);

  const spawnScoreEffects = useCallback(
    (team: TeamId, from: number, to: number, delta: 1 | -1) => {
      const id = nextIdRef.current++;
      setTransitions((prev) => ({
        ...prev,
        [team]: {
          id,
          from,
          to,
          direction: delta > 0 ? 'up' : 'down',
        },
      }));
      setBadges((prev) => ({
        ...prev,
        [team]: [...prev[team], { id, delta }],
      }));

      window.setTimeout(() => {
        setBadges((prev) => ({
          ...prev,
          [team]: prev[team].filter((item) => item.id !== id),
        }));
      }, DELTA_LIFETIME_MS);
    },
    []
  );

  const applyExternalState = useCallback(
    (incoming: SessionStatePayload, action: SessionLastAction | null) => {
      const prevScores = scoresRef.current;

      if (action?.type === 'score' && action.team) {
        const team = action.team;
        const from = prevScores[team];
        const to = incoming.scores[team];
        if (to !== from) {
          const delta: 1 | -1 = action.delta ?? (to > from ? 1 : -1);
          spawnScoreEffects(team, from, to, delta);
        }
      } else if (action?.type === 'reset') {
        setTransitions({ red: null, blue: null });
        setBadges({ red: [], blue: [] });
      }

      scoresRef.current = incoming.scores;
      teamNamesRef.current = incoming.teamNames;
      swappedRef.current = incoming.swapped;
      servingTeamRef.current = incoming.servingTeam;

      setScores(incoming.scores);
      setTeamNames(incoming.teamNames);
      setSwapped(incoming.swapped);
      setServingTeam(incoming.servingTeam);

      if (modeRef.current === 'host') {
        if (action?.type === 'reset') {
          clearStoredScores();
          clearStoredServingTeam();
        } else {
          saveScores(incoming.scores);
          saveServingTeam(incoming.servingTeam);
        }
        saveTeamNames(incoming.teamNames);
        saveSwapped(incoming.swapped);
      }
    },
    [spawnScoreEffects]
  );

  const pushStateToSync = useCallback(
    (nextState: SessionStatePayload, action: Omit<SessionLastAction, 'actorUid'>) => {
      const activeHandle =
        modeRef.current === 'remote' ? remoteHandleRef.current : hostHandleRef.current;
      if (!activeHandle) return;
      void activeHandle.pushState(nextState, action).catch(() => {
        // Non-blocking: local state remains authoritative if offline
      });
    },
    []
  );

  const connectAsRemote = useCallback(
    async (code: string) => {
      hostHandleRef.current?.cleanup();
      hostHandleRef.current = null;
      if (remoteHandleRef.current) {
        await remoteHandleRef.current.leave();
        remoteHandleRef.current = null;
      }

      setSyncError(null);
      const handle = await joinRemoteSession(code, {
        onExternalUpdate: (state, action) => applyExternalState(state, action),
        onSessionEnded: (reason) => {
          remoteHandleRef.current = null;
          clearJoinCodeFromUrl();
          setMode('host');
          setRemoteCode(null);
          setRemoteConnected(false);
          setRemoteBanner(reason);
          setScores(loadScores());
          setTeamNames(loadTeamNames());
          setSwapped(loadSwapped());
          setServingTeam(loadServingTeam());
        },
        onConnectionStatus: (status, err) => {
          setSyncStatus(status);
          if (err) setSyncError(err);
        },
      });

      remoteHandleRef.current = handle;
      setMode('remote');
      setRemoteCode(code);
      setRemoteConnected(true);
      setSyncStatus('connected');
      setRemoteBanner(null);

      scoresRef.current = handle.initialState.scores;
      teamNamesRef.current = handle.initialState.teamNames;
      swappedRef.current = handle.initialState.swapped;
      servingTeamRef.current = handle.initialState.servingTeam;
      setScores(handle.initialState.scores);
      setTeamNames(handle.initialState.teamNames);
      setSwapped(handle.initialState.swapped);
      setServingTeam(handle.initialState.servingTeam);
      setTransitions({ red: null, blue: null });
      setBadges({ red: [], blue: [] });
    },
    [applyExternalState]
  );

  const handleDisconnectRemote = useCallback(() => {
    const handle = remoteHandleRef.current;
    remoteHandleRef.current = null;
    if (handle) {
      void handle.leave();
    }
    clearJoinCodeFromUrl();
    setMode('host');
    setRemoteCode(null);
    setRemoteConnected(false);
    setSyncError(null);
    setRemoteBanner(null);

    const localScores = loadScores();
    const localNames = loadTeamNames();
    const localSwapped = loadSwapped();
    const localServing = loadServingTeam();
    scoresRef.current = localScores;
    teamNamesRef.current = localNames;
    swappedRef.current = localSwapped;
    servingTeamRef.current = localServing;
    setScores(localScores);
    setTeamNames(localNames);
    setSwapped(localSwapped);
    setServingTeam(localServing);
    setTransitions({ red: null, blue: null });
    setBadges({ red: [], blue: [] });
  }, []);

  // Auto-join when opened via QR URL (?join=XXXXXXXX)
  useEffect(() => {
    if (!enableRemoteSync || !isFirebaseConfigured()) return;
    const urlJoinCode = getJoinCodeFromUrl();
    if (!urlJoinCode) return;

    void connectAsRemote(urlJoinCode).catch((err) => {
      const msg = err instanceof Error ? err.message : 'Unable to connect to host session.';
      clearJoinCodeFromUrl();
      setSyncError(msg);
      setRemoteBanner(msg);
      setRemoteModalTab('join');
      setRemoteModalOpen(true);
    });
  }, [connectAsRemote, enableRemoteSync]);

  // Maintain Host RTDB session whenever in Host mode
  useEffect(() => {
    if (!enableRemoteSync || !isFirebaseConfigured() || mode !== 'host') {
      return;
    }
    if (getJoinCodeFromUrl()) {
      return;
    }

    let cancelled = false;
    setSyncError(null);

    void startHostSession(
      hostCode,
      {
        scores: scoresRef.current,
        teamNames: teamNamesRef.current,
        swapped: swappedRef.current,
        servingTeam: servingTeamRef.current,
      },
      {
        onExternalUpdate: (state, action) => {
          if (!cancelled) applyExternalState(state, action);
        },
        onRemotePresenceChange: (connected) => {
          if (!cancelled) setRemoteConnected(connected);
        },
        onConnectionStatus: (status, err) => {
          if (!cancelled) {
            setSyncStatus(status);
            if (err) setSyncError(err);
          }
        },
      }
    )
      .then((handle) => {
        if (cancelled) {
          handle.cleanup();
          return;
        }
        hostHandleRef.current = handle;
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : 'Sync unavailable';
        if (message === 'SESSION_OWNED_BY_OTHER_HOST') {
          const freshCode = generateSessionCode();
          saveHostSessionCode(freshCode);
          setHostCode(freshCode);
          return;
        }
        setSyncStatus('offline');
        setSyncError(message);
      });

    return () => {
      cancelled = true;
      hostHandleRef.current?.cleanup();
      hostHandleRef.current = null;
    };
  }, [applyExternalState, enableRemoteSync, hostCode, mode]);

  const handleRegenerateCode = useCallback(() => {
    const oldHandle = hostHandleRef.current;
    hostHandleRef.current = null;
    if (oldHandle) {
      void oldHandle.destroySession();
    }
    const freshCode = generateSessionCode();
    saveHostSessionCode(freshCode);
    setRemoteConnected(false);
    setHostCode(freshCode);
  }, []);

  const handleKickRemote = useCallback(() => {
    const handle = hostHandleRef.current;
    if (!handle) return;
    void handle.kickRemote();
  }, []);

  const updateScore = useCallback(
    (team: TeamId, delta: 1 | -1, options?: { fromVoice?: boolean }) => {
      setHasInteracted(true);
      const current = scoresRef.current[team];
      const next = current + delta;

      if (next < MIN_SCORE || next > MAX_SCORE) {
        setShaking((prev) => ({ ...prev, [team]: true }));
        window.setTimeout(() => {
          setShaking((prev) => ({ ...prev, [team]: false }));
        }, SHAKE_DURATION_MS);
        return;
      }

      const nextScores: Record<TeamId, number> = {
        ...scoresRef.current,
        [team]: next,
      };
      const nextServingTeam: TeamId | null = delta > 0 ? team : servingTeamRef.current;

      scoresRef.current = nextScores;
      servingTeamRef.current = nextServingTeam;
      setScores(nextScores);
      setServingTeam(nextServingTeam);

      if (modeRef.current === 'host') {
        saveScores(nextScores);
        saveServingTeam(nextServingTeam);
      }

      spawnScoreEffects(team, current, next, delta);
      if (options?.fromVoice && !ttsMutedRef.current) {
        speakScoreConfirmation(teamNamesRef.current, nextScores, team);
      }

      pushStateToSync(
        {
          scores: nextScores,
          teamNames: teamNamesRef.current,
          swapped: swappedRef.current,
          servingTeam: nextServingTeam,
        },
        {
          id: `${Date.now()}-${nextIdRef.current}`,
          type: 'score',
          team,
          delta,
        }
      );
    },
    [pushStateToSync, spawnScoreEffects]
  );

  const handleSaveTeamName = useCallback(
    (team: TeamId, rawName: string) => {
      const normalized = normalizeTeamName(rawName, team);
      const nextNames: Record<TeamId, string> = {
        ...teamNamesRef.current,
        [team]: normalized,
      };
      teamNamesRef.current = nextNames;
      setTeamNames(nextNames);
      if (modeRef.current === 'host') {
        saveTeamNames(nextNames);
      }
      setEditingTeam(null);

      pushStateToSync(
        {
          scores: scoresRef.current,
          teamNames: nextNames,
          swapped: swappedRef.current,
          servingTeam: servingTeamRef.current,
        },
        {
          id: `${Date.now()}-${nextIdRef.current++}`,
          type: 'teamName',
          team,
        }
      );
    },
    [pushStateToSync]
  );

  const handleReset = useCallback(() => {
    const zeroScores: Record<TeamId, number> = { red: 0, blue: 0 };
    scoresRef.current = zeroScores;
    servingTeamRef.current = null;
    setScores(zeroScores);
    setServingTeam(null);
    if (modeRef.current === 'host') {
      clearStoredScores();
      clearStoredServingTeam();
    }
    setTransitions({ red: null, blue: null });
    setBadges({ red: [], blue: [] });

    pushStateToSync(
      {
        scores: zeroScores,
        teamNames: teamNamesRef.current,
        swapped: swappedRef.current,
        servingTeam: null,
      },
      {
        id: `${Date.now()}-${nextIdRef.current++}`,
        type: 'reset',
      }
    );
  }, [pushStateToSync]);

  const handleSwap = useCallback(() => {
    const nextSwapped = !swappedRef.current;
    swappedRef.current = nextSwapped;
    setSwapped(nextSwapped);
    if (modeRef.current === 'host') {
      saveSwapped(nextSwapped);
    }

    pushStateToSync(
      {
        scores: scoresRef.current,
        teamNames: teamNamesRef.current,
        swapped: nextSwapped,
        servingTeam: servingTeamRef.current,
      },
      {
        id: `${Date.now()}-${nextIdRef.current++}`,
        type: 'swap',
      }
    );
  }, [pushStateToSync]);

  const isModalOpen = editingTeam !== null || remoteModalOpen;

  const voice = useVoiceScoring({
    enabled: voiceEnabled,
    paused: isModalOpen,
    teamNames,
    onCommand: (cmd) => updateScore(cmd.team, cmd.delta, { fromVoice: true }),
    onDisabledByError: (msg) => {
      setVoiceEnabled(false);
      setRemoteBanner(msg);
    },
  });

  // Desktop keyboard shortcuts: W/S for Red, ArrowUp/ArrowDown for Blue (disabled while modal is open)
  useEffect(() => {
    if (isModalOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if (event.key === 'w' || event.key === 'W') {
        updateScore('red', 1);
      } else if (event.key === 's' || event.key === 'S') {
        updateScore('red', -1);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        updateScore('blue', 1);
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        updateScore('blue', -1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isModalOpen, updateScore]);

  if (isWatchMode) {
    return (
      <>
        <WatchScoreboard
          mode={mode}
          remoteCode={remoteCode}
          syncStatus={syncStatus}
          scores={scores}
          teamNames={teamNames}
          servingTeam={servingTeam}
          swapped={swapped}
          voiceSupported={voice.isSupported}
          voiceEnabled={voiceEnabled}
          voiceListening={voice.isListening}
          wakeLockSupported={wakeLock.isSupported}
          keepAwake={keepAwake}
          onIncrement={(team) => updateScore(team, 1)}
          onDecrement={(team) => updateScore(team, -1)}
          onToggleVoice={() => setVoiceEnabled((prev) => !prev)}
          onToggleKeepAwake={() => setKeepAwake((prev) => !prev)}
          onOpenRemoteModal={() => {
            setRemoteModalTab('join');
            setRemoteModalOpen(true);
          }}
        />
        {remoteModalOpen && (
          <RemoteModal
            mode={mode}
            hostCode={hostCode}
            remoteCode={remoteCode}
            remoteConnected={remoteConnected}
            syncStatus={syncStatus}
            syncError={syncError}
            initialTab={remoteModalTab}
            onClose={() => setRemoteModalOpen(false)}
            onRegenerateCode={handleRegenerateCode}
            onKickRemote={handleKickRemote}
            onJoinRemote={connectAsRemote}
            onDisconnectRemote={handleDisconnectRemote}
          />
        )}
      </>
    );
  }

  const leftTeam: TeamId = swapped ? 'blue' : 'red';
  const rightTeam: TeamId = swapped ? 'red' : 'blue';

  return (
    <main
      data-testid="scoreboard-root"
      data-rotated={isPortraitPhone ? 'true' : 'false'}
      data-mode={mode}
      className={
        isPortraitPhone
          ? 'scoreboard-rotated-portrait flex overflow-hidden'
          : 'fixed inset-0 w-dvw h-dvh flex overflow-hidden'
      }
    >
      {/* Subtle Status Pill at Top Center (Remote / Voice Listening / Notices) */}
      {(mode === 'remote' || voice.isListening || remoteBanner) && (
        <div
          data-testid="top-status-pill"
          className="absolute top-1.5 sm:top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/20 text-xs font-semibold text-white shadow-lg"
        >
          {remoteBanner ? (
            <>
              <span>{remoteBanner}</span>
              <button
                type="button"
                onClick={() => setRemoteBanner(null)}
                aria-label="Dismiss notice"
                className="text-white/70 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </>
          ) : voice.isListening ? (
            <>
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>
                {voice.lastHeard
                  ? `🎙 "${voice.lastHeard}"`
                  : '🎙 Say "Red scored" / "Blue scored"'}
              </span>
            </>
          ) : (
            <>
              <span
                className={`w-2 h-2 rounded-full ${
                  syncStatus === 'connected' ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
                }`}
              />
              <span>
                {syncStatus === 'connected' ? 'REMOTE' : 'RECONNECTING'} · {remoteCode}
              </span>
            </>
          )}
        </div>
      )}

      <ScorePanel
        team={leftTeam}
        teamName={teamNames[leftTeam]}
        score={scores[leftTeam]}
        isServing={servingTeam === leftTeam}
        isRotated90={isPortraitPhone}
        isEditing={isModalOpen}
        transition={transitions[leftTeam]}
        badges={badges[leftTeam]}
        isShaking={shaking[leftTeam]}
        hasInteracted={hasInteracted}
        onEditName={() => setEditingTeam(leftTeam)}
        onIncrement={() => updateScore(leftTeam, 1)}
        onDecrement={() => updateScore(leftTeam, -1)}
      />

      <div className="w-[2px] h-full bg-white/20 shrink-0 z-10" aria-hidden="true" />

      <ScorePanel
        team={rightTeam}
        teamName={teamNames[rightTeam]}
        score={scores[rightTeam]}
        isServing={servingTeam === rightTeam}
        isRotated90={isPortraitPhone}
        isEditing={isModalOpen}
        transition={transitions[rightTeam]}
        badges={badges[rightTeam]}
        isShaking={shaking[rightTeam]}
        hasInteracted={hasInteracted}
        onEditName={() => setEditingTeam(rightTeam)}
        onIncrement={() => updateScore(rightTeam, 1)}
        onDecrement={() => updateScore(rightTeam, -1)}
      />

      <ControlBar
        mode={mode}
        remoteConnected={remoteConnected}
        remoteCode={remoteCode}
        syncStatus={syncStatus}
        voiceSupported={voice.isSupported}
        voiceEnabled={voiceEnabled}
        voiceListening={voice.isListening}
        ttsMuted={ttsMuted}
        wakeLockSupported={wakeLock.isSupported}
        keepAwake={keepAwake}
        wakeLockActive={wakeLock.isActive}
        onSwap={handleSwap}
        onReset={handleReset}
        onToggleRemoteModal={() => {
          setRemoteModalTab('host');
          setRemoteModalOpen((prev) => !prev);
        }}
        onToggleVoice={() => setVoiceEnabled((prev) => !prev)}
        onToggleTtsMute={() => setTtsMuted((prev) => !prev)}
        onToggleKeepAwake={() => setKeepAwake((prev) => !prev)}
      />

      {editingTeam !== null && (
        <TeamNameModal
          team={editingTeam}
          currentName={teamNames[editingTeam]}
          onSave={handleSaveTeamName}
          onCancel={() => setEditingTeam(null)}
        />
      )}

      {remoteModalOpen && (
        <RemoteModal
          mode={mode}
          hostCode={hostCode}
          remoteCode={remoteCode}
          remoteConnected={remoteConnected}
          syncStatus={syncStatus}
          syncError={syncError}
          initialTab={remoteModalTab}
          onClose={() => setRemoteModalOpen(false)}
          onRegenerateCode={handleRegenerateCode}
          onKickRemote={handleKickRemote}
          onJoinRemote={connectAsRemote}
          onDisconnectRemote={handleDisconnectRemote}
        />
      )}
    </main>
  );
}

export default App;
