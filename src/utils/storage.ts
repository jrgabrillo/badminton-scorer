import type { TeamId } from '../types/score';
import { generateSessionCode, isValidSessionCode } from './sessionCode';

export const MIN_SCORE = 0;
export const MAX_SCORE = 999;
export const MAX_TEAM_NAME_LENGTH = 20;

export const DEFAULT_TEAM_NAMES: Record<TeamId, string> = {
  red: 'HOME',
  blue: 'GUEST',
};

export const STORAGE_KEYS = {
  teamNames: 'badminton-scorer:team-names',
  scores: 'badminton-scorer:scores',
  swapped: 'badminton-scorer:swapped',
  servingTeam: 'badminton-scorer:serving-team',
  hostSessionCode: 'badminton-scorer:host-session-code',
} as const;

function safeGetItem(key: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function safeRemoveItem(key: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

export function normalizeTeamName(raw: string, team: TeamId): string {
  const trimmed = raw.trim().slice(0, MAX_TEAM_NAME_LENGTH);
  return trimmed.length > 0 ? trimmed : DEFAULT_TEAM_NAMES[team];
}

export function loadTeamNames(): Record<TeamId, string> {
  const raw = safeGetItem(STORAGE_KEYS.teamNames);
  if (!raw) return { ...DEFAULT_TEAM_NAMES };

  try {
    const parsed = JSON.parse(raw) as Partial<Record<TeamId, unknown>>;
    return {
      red:
        typeof parsed.red === 'string'
          ? normalizeTeamName(parsed.red, 'red')
          : DEFAULT_TEAM_NAMES.red,
      blue:
        typeof parsed.blue === 'string'
          ? normalizeTeamName(parsed.blue, 'blue')
          : DEFAULT_TEAM_NAMES.blue,
    };
  } catch {
    return { ...DEFAULT_TEAM_NAMES };
  }
}

export function saveTeamNames(names: Record<TeamId, string>): void {
  safeSetItem(STORAGE_KEYS.teamNames, JSON.stringify(names));
}

function isValidScore(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= MIN_SCORE &&
    value <= MAX_SCORE
  );
}

export function loadScores(): Record<TeamId, number> {
  const raw = safeGetItem(STORAGE_KEYS.scores);
  if (!raw) return { red: 0, blue: 0 };

  try {
    const parsed = JSON.parse(raw) as Partial<Record<TeamId, unknown>>;
    return {
      red: isValidScore(parsed.red) ? parsed.red : 0,
      blue: isValidScore(parsed.blue) ? parsed.blue : 0,
    };
  } catch {
    return { red: 0, blue: 0 };
  }
}

export function saveScores(scores: Record<TeamId, number>): void {
  safeSetItem(STORAGE_KEYS.scores, JSON.stringify(scores));
}

export function clearStoredScores(): void {
  safeRemoveItem(STORAGE_KEYS.scores);
}

export function loadSwapped(): boolean {
  const raw = safeGetItem(STORAGE_KEYS.swapped);
  if (!raw) return false;
  try {
    return JSON.parse(raw) === true;
  } catch {
    return false;
  }
}

export function saveSwapped(swapped: boolean): void {
  safeSetItem(STORAGE_KEYS.swapped, JSON.stringify(swapped));
}

export function loadOrCreateHostSessionCode(): string {
  const existing = safeGetItem(STORAGE_KEYS.hostSessionCode);
  if (existing && isValidSessionCode(existing)) {
    return existing;
  }
  const fresh = generateSessionCode();
  safeSetItem(STORAGE_KEYS.hostSessionCode, fresh);
  return fresh;
}

export function saveHostSessionCode(code: string): void {
  safeSetItem(STORAGE_KEYS.hostSessionCode, code);
}

export function loadServingTeam(): TeamId | null {
  const raw = safeGetItem(STORAGE_KEYS.servingTeam);
  return raw === 'red' || raw === 'blue' ? raw : null;
}

export function saveServingTeam(team: TeamId | null): void {
  if (team === null) {
    safeRemoveItem(STORAGE_KEYS.servingTeam);
  } else {
    safeSetItem(STORAGE_KEYS.servingTeam, team);
  }
}

export function clearStoredServingTeam(): void {
  safeRemoveItem(STORAGE_KEYS.servingTeam);
}
