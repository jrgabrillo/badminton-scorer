import { useSwipeScore } from '../hooks/useSwipeScore';
import type { DeltaBadge, FlipTransition, TeamId } from '../types/score';
import { FlipScoreCard } from './FlipScoreCard';
import { FloatingDelta } from './FloatingDelta';

interface ScorePanelProps {
  team: TeamId;
  teamName: string;
  score: number;
  isServing: boolean;
  isRotated90: boolean;
  isEditing: boolean;
  transition: FlipTransition | null;
  badges: DeltaBadge[];
  isShaking: boolean;
  hasInteracted: boolean;
  onEditName: () => void;
  onIncrement: () => void;
  onDecrement: () => void;
}

const PANEL_GRADIENTS: Record<TeamId, string> = {
  red: 'linear-gradient(155deg, #dc2626 0%, #991b1b 100%)',
  blue: 'linear-gradient(155deg, #2563eb 0%, #1e3a8a 100%)',
};

export function ScorePanel({
  team,
  teamName,
  score,
  isServing,
  isRotated90,
  isEditing,
  transition,
  badges,
  isShaking,
  hasInteracted,
  onEditName,
  onIncrement,
  onDecrement,
}: ScorePanelProps) {
  const swipeHandlers = useSwipeScore({
    isRotated90,
    disabled: isEditing,
    onSwipeUp: onIncrement,
    onSwipeDown: onDecrement,
  });

  const gradient = PANEL_GRADIENTS[team];
  const hintOpacity = hasInteracted ? 'opacity-30' : 'opacity-65';
  const isOddScore = score % 2 === 1;
  const serveLabel = isOddScore ? '◀ LEFT SERVE' : 'RIGHT SERVE ▶';

  return (
    <section
      data-testid={`score-panel-${team}`}
      aria-label={`${teamName} score panel. Swipe up to add 1, swipe down to subtract 1.`}
      className="score-panel-container relative flex-1 h-full flex flex-col items-center justify-center select-none cursor-grab active:cursor-grabbing overflow-hidden touch-none"
      style={{ background: gradient }}
      {...swipeHandlers}
    >
      {/* Top Team Name (Clickable to Edit) & Swipe Up Hint */}
      <div className="absolute top-1 sm:top-3 inset-x-2 flex items-center justify-center gap-2.5 z-20 pointer-events-none">
        <button
          type="button"
          data-testid={`team-name-${team}`}
          onClick={onEditName}
          aria-label={`Edit ${teamName} team name`}
          className="pointer-events-auto inline-flex items-center gap-1.5 max-w-[70%] px-2.5 py-0.5 rounded-full bg-black/20 hover:bg-black/35 active:scale-95 border border-white/15 transition cursor-pointer"
        >
          <span className="text-xs sm:text-base font-extrabold tracking-[0.18em] leading-none text-white truncate uppercase">
            {teamName}
          </span>
          <span aria-hidden="true" className="text-[11px] leading-none text-white/60">
            ✎
          </span>
        </button>
        <span
          className={`text-xs leading-none font-medium text-white transition-opacity duration-500 ${hintOpacity}`}
        >
          ▲ +1
        </span>
      </div>

      {/* 3D Flip Score Card */}
      <FlipScoreCard
        team={team}
        score={score}
        transition={transition}
        isShaking={isShaking}
      />

      {/* Pulsating Big White Circle at Center When This Team Serves */}
      {isServing && (
        <div
          data-testid={`serve-circle-${team}`}
          aria-label={`${teamName} is serving`}
          className="absolute inset-0 pointer-events-none z-20 overflow-hidden"
        >
          <div className="serve-circle-ripple" />
          <div className="serve-circle-core" />
        </div>
      )}

      {/* Animated +1 / -1 Feedback */}
      <FloatingDelta badges={badges} />

      {/* Bottom Serve-Side Indicator (Odd = Left Serve, Even = Right Serve) */}
      <div className="absolute bottom-1 sm:bottom-3 inset-x-0 flex items-center justify-center pointer-events-none z-10">
        <span
          data-testid={`serve-side-${team}`}
          className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-black/30 border border-white/15 text-[11px] sm:text-xs font-bold tracking-wider leading-none text-white/95"
        >
          {serveLabel}
        </span>
      </div>
    </section>
  );
}
