import { useCallback, useEffect, useRef, useState } from 'react';
import { ControlBar } from './components/ControlBar';
import { ScorePanel } from './components/ScorePanel';
import { TeamNameModal } from './components/TeamNameModal';
import { usePortraitRotation } from './hooks/usePortraitRotation';
import type { DeltaBadge, FlipTransition, TeamId } from './types/score';
import {
  MAX_SCORE,
  MIN_SCORE,
  clearStoredScores,
  loadScores,
  loadSwapped,
  loadTeamNames,
  normalizeTeamName,
  saveScores,
  saveSwapped,
  saveTeamNames,
} from './utils/storage';

const DELTA_LIFETIME_MS = 680;
const SHAKE_DURATION_MS = 300;

interface AppProps {
  initialScores?: Record<TeamId, number>;
}

export function App({ initialScores }: AppProps) {
  const isPortraitPhone = usePortraitRotation();

  const [teamNames, setTeamNames] = useState<Record<TeamId, string>>(() => loadTeamNames());
  const [scores, setScores] = useState<Record<TeamId, number>>(
    () => initialScores ?? loadScores()
  );
  const [swapped, setSwapped] = useState<boolean>(() => loadSwapped());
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

  const updateScore = useCallback((team: TeamId, delta: 1 | -1) => {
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

    const id = nextIdRef.current++;
    const nextScores: Record<TeamId, number> = {
      ...scoresRef.current,
      [team]: next,
    };

    scoresRef.current = nextScores;
    setScores(nextScores);
    saveScores(nextScores);

    setTransitions((prev) => ({
      ...prev,
      [team]: {
        id,
        from: current,
        to: next,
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
  }, []);

  const handleSaveTeamName = useCallback((team: TeamId, rawName: string) => {
    const normalized = normalizeTeamName(rawName, team);
    setTeamNames((prev) => {
      const next = { ...prev, [team]: normalized };
      saveTeamNames(next);
      return next;
    });
    setEditingTeam(null);
  }, []);

  const handleReset = useCallback(() => {
    const zeroScores: Record<TeamId, number> = { red: 0, blue: 0 };
    scoresRef.current = zeroScores;
    setScores(zeroScores);
    clearStoredScores();
    setTransitions({ red: null, blue: null });
    setBadges({ red: [], blue: [] });
  }, []);

  const handleSwap = useCallback(() => {
    setSwapped((prev) => {
      const next = !prev;
      saveSwapped(next);
      return next;
    });
  }, []);

  // Desktop keyboard shortcuts: W/S for Red, ArrowUp/ArrowDown for Blue (disabled while editing)
  useEffect(() => {
    if (editingTeam !== null) return;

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
  }, [editingTeam, updateScore]);

  const leftTeam: TeamId = swapped ? 'blue' : 'red';
  const rightTeam: TeamId = swapped ? 'red' : 'blue';

  return (
    <main
      data-testid="scoreboard-root"
      data-rotated={isPortraitPhone ? 'true' : 'false'}
      className={
        isPortraitPhone
          ? 'scoreboard-rotated-portrait flex overflow-hidden'
          : 'fixed inset-0 w-dvw h-dvh flex overflow-hidden'
      }
    >
      <ScorePanel
        team={leftTeam}
        teamName={teamNames[leftTeam]}
        score={scores[leftTeam]}
        isRotated90={isPortraitPhone}
        isEditing={editingTeam !== null}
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
        isRotated90={isPortraitPhone}
        isEditing={editingTeam !== null}
        transition={transitions[rightTeam]}
        badges={badges[rightTeam]}
        isShaking={shaking[rightTeam]}
        hasInteracted={hasInteracted}
        onEditName={() => setEditingTeam(rightTeam)}
        onIncrement={() => updateScore(rightTeam, 1)}
        onDecrement={() => updateScore(rightTeam, -1)}
      />

      <ControlBar onSwap={handleSwap} onReset={handleReset} />

      {editingTeam !== null && (
        <TeamNameModal
          team={editingTeam}
          currentName={teamNames[editingTeam]}
          onSave={handleSaveTeamName}
          onCancel={() => setEditingTeam(null)}
        />
      )}
    </main>
  );
}

export default App;
