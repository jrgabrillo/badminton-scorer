import type { TeamId } from '../types/score';

export interface ParsedVoiceCommand {
  team: TeamId;
  delta: 1 | -1;
}

function normalizePhrase(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasWord(haystack: string, word: string): boolean {
  if (!word) return false;
  return new RegExp(`\\b${escapeRegExp(word)}\\b`, 'i').test(haystack);
}

/**
 * Parses a spoken transcript into a scoring command (+1 or -1 for red/blue).
 * Supports default aliases ("red", "home", "blue", "guest") and custom team names.
 * Reset is intentionally excluded from voice commands to prevent accidental wipes.
 */
export function parseVoiceCommand(
  transcript: string,
  teamNames: Record<TeamId, string>
): ParsedVoiceCommand | null {
  const phrase = normalizePhrase(transcript);
  if (!phrase) return null;

  const isUndo = /\b(undo|minus|subtract|down|remove)\b/.test(phrase);
  const isScore = /\b(scored|score|point|points|plus|up|add)\b/.test(phrase);

  if (!isUndo && !isScore) {
    return null;
  }

  const redCustom = normalizePhrase(teamNames.red);
  const blueCustom = normalizePhrase(teamNames.blue);

  const matchesRed =
    hasWord(phrase, 'red') ||
    hasWord(phrase, 'home') ||
    (redCustom.length >= 2 && hasWord(phrase, redCustom));

  const matchesBlue =
    hasWord(phrase, 'blue') ||
    hasWord(phrase, 'guest') ||
    (blueCustom.length >= 2 && hasWord(phrase, blueCustom));

  // Ambiguous if both or neither team is mentioned
  if (matchesRed === matchesBlue) {
    return null;
  }

  return {
    team: matchesRed ? 'red' : 'blue',
    delta: isUndo ? -1 : 1,
  };
}

export function speakScoreConfirmation(
  teamNames: Record<TeamId, string>,
  scores: Record<TeamId, number>,
  scoringTeam: TeamId
): void {
  if (
    typeof window === 'undefined' ||
    typeof window.speechSynthesis === 'undefined' ||
    typeof SpeechSynthesisUtterance === 'undefined'
  ) {
    return;
  }

  try {
    window.speechSynthesis.cancel();
    const servingName = teamNames[scoringTeam];
    const otherTeam: TeamId = scoringTeam === 'red' ? 'blue' : 'red';
    const otherName = teamNames[otherTeam];
    const text = `${servingName} ${scores[scoringTeam]}, ${otherName} ${scores[otherTeam]}`;
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.08;
    utterance.volume = 0.9;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore speech synthesis errors on restricted browsers
  }
}
