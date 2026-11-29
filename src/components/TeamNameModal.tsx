import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { TeamId } from '../types/score';
import { DEFAULT_TEAM_NAMES, MAX_TEAM_NAME_LENGTH } from '../utils/storage';

interface TeamNameModalProps {
  team: TeamId;
  currentName: string;
  onSave: (team: TeamId, name: string) => void;
  onCancel: () => void;
}

export function TeamNameModal({
  team,
  currentName,
  onSave,
  onCancel,
}: TeamNameModalProps) {
  const [value, setValue] = useState(currentName);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onCancel]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSave(team, value);
  };

  const accentClass =
    team === 'red'
      ? 'bg-red-600 hover:bg-red-500 focus:ring-red-400'
      : 'bg-blue-600 hover:bg-blue-500 focus:ring-blue-400';

  const defaultLabel = DEFAULT_TEAM_NAMES[team];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="team-name-modal-title"
      className="absolute inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
      onPointerDown={(event) => event.stopPropagation()}
      onPointerUp={(event) => event.stopPropagation()}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onCancel();
        }
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-2xl bg-neutral-900 border border-white/15 p-5 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2
            id="team-name-modal-title"
            className="text-sm font-bold tracking-wide uppercase text-white"
          >
            Edit {defaultLabel} Team Name
          </h2>
          <span className="text-xs text-white/50">
            {value.trim().length}/{MAX_TEAM_NAME_LENGTH}
          </span>
        </div>

        <input
          ref={inputRef}
          type="text"
          value={value}
          maxLength={MAX_TEAM_NAME_LENGTH}
          placeholder={defaultLabel}
          aria-label={`${defaultLabel} team name`}
          onChange={(event) => setValue(event.target.value)}
          className="w-full rounded-xl bg-neutral-800 border border-white/20 px-3.5 py-2.5 text-base font-semibold text-white placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-white/60 select-text"
        />

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-white/80 hover:bg-white/10 transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className={`px-4 py-2 rounded-xl text-xs font-bold text-white transition cursor-pointer focus:outline-none focus:ring-2 ${accentClass}`}
          >
            Save
          </button>
        </div>
      </form>
    </div>
  );
}
