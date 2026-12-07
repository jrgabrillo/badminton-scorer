import { useCallback, useEffect, useRef, useState } from 'react';
import type { TeamId } from '../types/score';
import { parseVoiceCommand, type ParsedVoiceCommand } from '../utils/voiceCommands';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

interface UseVoiceScoringOptions {
  enabled: boolean;
  paused: boolean;
  teamNames: Record<TeamId, string>;
  onCommand: (command: ParsedVoiceCommand) => void;
  onDisabledByError?: (message: string) => void;
}

const COMMAND_COOLDOWN_MS = 1200;

export function useVoiceScoring({
  enabled,
  paused,
  teamNames,
  onCommand,
  onDisabledByError,
}: UseVoiceScoringOptions) {
  const [isSupported] = useState<boolean>(() => getSpeechRecognitionCtor() !== null);
  const [lastHeard, setLastHeard] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const teamNamesRef = useRef(teamNames);
  teamNamesRef.current = teamNames;
  const onCommandRef = useRef(onCommand);
  onCommandRef.current = onCommand;
  const onDisabledByErrorRef = useRef(onDisabledByError);
  onDisabledByErrorRef.current = onDisabledByError;

  const lastCommandRef = useRef<{ key: string; at: number }>({ key: '', at: 0 });
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const stopRecognition = useCallback(() => {
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (!rec) return;
    rec.onresult = null;
    rec.onerror = null;
    rec.onend = null;
    try {
      rec.stop();
    } catch {
      // Ignore stop errors if already ended
    }
  }, []);

  useEffect(() => {
    if (!enabled || paused || !isSupported) {
      stopRecognition();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    let active = true;
    setVoiceError(null);

    const startInstance = () => {
      if (!active) return;
      const recognition = new Ctor();
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.lang = 'en-US';

      recognition.onresult = (event) => {
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          if (!result || !result.isFinal) continue;
          const transcript = result[0]?.transcript?.trim();
          if (!transcript) continue;

          setLastHeard(transcript);
          const parsed = parseVoiceCommand(transcript, teamNamesRef.current);
          if (!parsed) continue;

          const now = Date.now();
          const key = `${parsed.team}:${parsed.delta}`;
          if (
            lastCommandRef.current.key === key &&
            now - lastCommandRef.current.at < COMMAND_COOLDOWN_MS
          ) {
            continue;
          }
          lastCommandRef.current = { key, at: now };
          onCommandRef.current(parsed);
        }
      };

      recognition.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          const msg = 'Microphone permission denied.';
          setVoiceError(msg);
          active = false;
          onDisabledByErrorRef.current?.(msg);
        } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
          setVoiceError(`Voice error: ${event.error}`);
        }
      };

      recognition.onend = () => {
        if (!active) return;
        // Auto-restart continuous listening if browser paused due to silence
        window.setTimeout(() => {
          if (active) startInstance();
        }, 250);
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
      } catch {
        // Ignore duplicate start calls
      }
    };

    startInstance();

    return () => {
      active = false;
      stopRecognition();
    };
  }, [enabled, paused, isSupported, stopRecognition]);

  return {
    isSupported,
    isListening: enabled && !paused && isSupported && !voiceError,
    lastHeard,
    voiceError,
  };
}
