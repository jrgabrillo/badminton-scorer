import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import * as firebaseLib from '../lib/firebase';
import * as remoteSync from '../services/remoteSync';
import {
  formatSessionCode,
  generateSessionCode,
  isValidSessionCode,
  normalizeSessionCode,
} from '../utils/sessionCode';
import { STORAGE_KEYS } from '../utils/storage';
import { parseVoiceCommand } from '../utils/voiceCommands';

vi.mock('qrcode', () => ({
  default: {
    toDataURL: () => Promise.resolve('data:image/png;base64,MOCK_QR'),
  },
}));

function mockMatchMedia(portraitPhone: boolean, watchViewport = false) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('340px') ? watchViewport : portraitPhone,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

function swipe(
  element: HTMLElement,
  from: { x: number; y: number },
  to: { x: number; y: number }
) {
  fireEvent.pointerDown(element, { pointerId: 1, clientX: from.x, clientY: from.y });
  fireEvent.pointerUp(element, { pointerId: 1, clientX: to.x, clientY: to.y });
}

describe('Session code utilities', () => {
  it('generates valid 8-character uppercase alphanumeric codes without ambiguous chars', () => {
    for (let i = 0; i < 20; i++) {
      const code = generateSessionCode();
      expect(code).toHaveLength(8);
      expect(isValidSessionCode(code)).toBe(true);
      expect(code).not.toMatch(/[0O1IL]/);
    }
  });

  it('normalizes and formats 8-character codes cleanly', () => {
    expect(normalizeSessionCode('k7m3-p9x2!!')).toBe('K7M3P9X2');
    expect(formatSessionCode('K7M3P9X2')).toBe('K7M3 P9X2');
  });
});

describe('Voice command parser', () => {
  const names = { red: 'Alpha', blue: 'Bravo' };

  it('recognizes Red/Blue, Home/Guest, and custom team name score phrases', () => {
    expect(parseVoiceCommand('Red scored', names)).toEqual({ team: 'red', delta: 1 });
    expect(parseVoiceCommand('Blue scored', names)).toEqual({ team: 'blue', delta: 1 });
    expect(parseVoiceCommand('Home point', names)).toEqual({ team: 'red', delta: 1 });
    expect(parseVoiceCommand('Guest scored', names)).toEqual({ team: 'blue', delta: 1 });
    expect(parseVoiceCommand('Alpha scored', names)).toEqual({ team: 'red', delta: 1 });
    expect(parseVoiceCommand('Point Bravo', names)).toEqual({ team: 'blue', delta: 1 });
  });

  it('recognizes undo/minus phrases and ignores unrelated speech or reset', () => {
    expect(parseVoiceCommand('Undo red', names)).toEqual({ team: 'red', delta: -1 });
    expect(parseVoiceCommand('Blue minus', names)).toEqual({ team: 'blue', delta: -1 });
    expect(parseVoiceCommand('nice rally good shot', names)).toBeNull();
    expect(parseVoiceCommand('reset scores', names)).toBeNull();
    expect(parseVoiceCommand('red and blue scored', names)).toBeNull();
  });
});

describe('Badminton Scorer', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState({}, '', '/');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders HOME and GUEST divisions starting at 0 in landscape mode with Right Serve', () => {
    mockMatchMedia(false);
    render(<App enableRemoteSync={false} />);

    expect(screen.getByTestId('scoreboard-root')).toHaveAttribute('data-rotated', 'false');
    expect(screen.getByTestId('team-name-red')).toHaveTextContent('HOME');
    expect(screen.getByTestId('team-name-blue')).toHaveTextContent('GUEST');
    expect(screen.getByTestId('score-value-red')).toHaveTextContent('0');
    expect(screen.getByTestId('score-value-blue')).toHaveTextContent('0');
    expect(screen.getByTestId('serve-side-red')).toHaveTextContent(/right serve/i);
    expect(screen.getByTestId('serve-side-blue')).toHaveTextContent(/right serve/i);
  });

  it('increments score and shows +1 on swipe up, decrements and shows -1 on swipe down', () => {
    mockMatchMedia(false);
    render(<App enableRemoteSync={false} />);

    const redPanel = screen.getByTestId('score-panel-red');

    // Swipe up (+1) -> 1 (odd = Left Serve)
    swipe(redPanel, { x: 100, y: 200 }, { x: 100, y: 120 });
    expect(screen.getByTestId('score-value-red')).toHaveTextContent('1');
    expect(screen.getByText('+1')).toBeInTheDocument();
    expect(screen.getByTestId('serve-side-red')).toHaveTextContent(/left serve/i);

    // Swipe up again (+1) -> 2 (even = Right Serve)
    swipe(redPanel, { x: 100, y: 200 }, { x: 100, y: 120 });
    expect(screen.getByTestId('score-value-red')).toHaveTextContent('2');
    expect(screen.getByTestId('serve-side-red')).toHaveTextContent(/right serve/i);

    // Swipe down (-1) -> 1 (odd = Left Serve)
    swipe(redPanel, { x: 100, y: 120 }, { x: 100, y: 200 });
    expect(screen.getByTestId('score-value-red')).toHaveTextContent('1');
    expect(screen.getByText('-1')).toBeInTheDocument();
    expect(screen.getByTestId('serve-side-red')).toHaveTextContent(/left serve/i);
  });

  it('does not go below 0 when swiping down at 0', () => {
    mockMatchMedia(false);
    render(<App enableRemoteSync={false} />);

    const bluePanel = screen.getByTestId('score-panel-blue');
    swipe(bluePanel, { x: 300, y: 120 }, { x: 300, y: 220 });

    expect(screen.getByTestId('score-value-blue')).toHaveTextContent('0');
    expect(screen.queryByText('-1')).not.toBeInTheDocument();
  });

  it('rotates 90deg on portrait smartphone and maps visual swipe up (+X) to +1', () => {
    mockMatchMedia(true);
    render(<App enableRemoteSync={false} />);

    const root = screen.getByTestId('scoreboard-root');
    expect(root).toHaveAttribute('data-rotated', 'true');
    expect(root.className).toContain('scoreboard-rotated-portrait');

    const bluePanel = screen.getByTestId('score-panel-blue');
    swipe(bluePanel, { x: 100, y: 200 }, { x: 180, y: 200 });
    expect(screen.getByTestId('score-value-blue')).toHaveTextContent('1');
    expect(screen.getByText('+1')).toBeInTheDocument();

    swipe(bluePanel, { x: 180, y: 200 }, { x: 100, y: 200 });
    expect(screen.getByTestId('score-value-blue')).toHaveTextContent('0');
    expect(screen.getByText('-1')).toBeInTheDocument();
  });

  it('persists team names, scores, and swap state across reloads, and clears only scores on Reset', () => {
    mockMatchMedia(false);
    const { unmount } = render(<App enableRemoteSync={false} />);

    fireEvent.click(screen.getByTestId('team-name-red'));
    const input = screen.getByRole('textbox', { name: /home team name/i });

    // Typing 'w' while modal is open must NOT increment Red score
    fireEvent.keyDown(window, { key: 'w' });
    expect(screen.getByTestId('score-value-red')).toHaveTextContent('0');

    fireEvent.change(input, { target: { value: 'Team Alpha' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    expect(screen.getByTestId('team-name-red')).toHaveTextContent('Team Alpha');

    const redPanel = screen.getByTestId('score-panel-red');
    swipe(redPanel, { x: 100, y: 200 }, { x: 100, y: 120 });
    swipe(redPanel, { x: 100, y: 200 }, { x: 100, y: 120 });
    expect(screen.getByTestId('score-value-red')).toHaveTextContent('2');

    fireEvent.click(screen.getByRole('button', { name: /swap sides/i }));

    unmount();
    render(<App enableRemoteSync={false} />);

    expect(screen.getByTestId('team-name-red')).toHaveTextContent('Team Alpha');
    expect(screen.getByTestId('score-value-red')).toHaveTextContent('2');
    const sections = screen.getByTestId('scoreboard-root').querySelectorAll('section');
    expect(sections[0]).toHaveAttribute('data-testid', 'score-panel-blue');
    expect(sections[1]).toHaveAttribute('data-testid', 'score-panel-red');

    fireEvent.click(screen.getByRole('button', { name: /reset scores/i }));
    expect(screen.getByText(/reset scores\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^yes$/i }));

    expect(screen.getByTestId('score-value-red')).toHaveTextContent('0');
    expect(screen.getByTestId('score-value-blue')).toHaveTextContent('0');
    expect(screen.getByTestId('team-name-red')).toHaveTextContent('Team Alpha');
    expect(window.localStorage.getItem(STORAGE_KEYS.scores)).toBeNull();
  });

  it('reverts to default team name when empty whitespace is submitted', () => {
    mockMatchMedia(false);
    render(<App enableRemoteSync={false} />);

    fireEvent.click(screen.getByTestId('team-name-blue'));
    const input = screen.getByRole('textbox', { name: /guest team name/i });
    fireEvent.change(input, { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));

    expect(screen.getByTestId('team-name-blue')).toHaveTextContent('GUEST');
  });

  it('gracefully falls back to defaults when localStorage contains corrupted JSON', () => {
    mockMatchMedia(false);
    window.localStorage.setItem(STORAGE_KEYS.scores, '{broken-json');
    window.localStorage.setItem(STORAGE_KEYS.teamNames, 'not-json');
    window.localStorage.setItem(STORAGE_KEYS.swapped, 'invalid');

    render(<App enableRemoteSync={false} />);

    expect(screen.getByTestId('score-value-red')).toHaveTextContent('0');
    expect(screen.getByTestId('score-value-blue')).toHaveTextContent('0');
    expect(screen.getByTestId('team-name-red')).toHaveTextContent('HOME');
    expect(screen.getByTestId('team-name-blue')).toHaveTextContent('GUEST');
  });

  it('supports 3-digit scores up to 999 and does not exceed 999', () => {
    mockMatchMedia(false);
    render(<App enableRemoteSync={false} initialScores={{ red: 998, blue: 100 }} />);

    const redPanel = screen.getByTestId('score-panel-red');
    expect(screen.getByTestId('score-value-red')).toHaveTextContent('998');
    expect(redPanel.querySelector('[data-digits="3"]')).toBeInTheDocument();

    swipe(redPanel, { x: 100, y: 200 }, { x: 100, y: 120 });
    expect(screen.getByTestId('score-value-red')).toHaveTextContent('999');
    expect(screen.getByTestId('serve-side-red')).toHaveTextContent(/left serve/i);

    swipe(redPanel, { x: 100, y: 200 }, { x: 100, y: 120 });
    expect(screen.getByTestId('score-value-red')).toHaveTextContent('999');
  });

  it('toggles QR modal with 8-character code, suppresses scoring while open, and regenerates code', async () => {
    mockMatchMedia(false);
    render(<App enableRemoteSync={false} />);

    fireEvent.click(screen.getByTestId('toggle-remote-button'));
    const codeEl = screen.getByTestId('host-session-code');
    const initialCode = codeEl.textContent?.replace(/\s+/g, '') ?? '';
    expect(isValidSessionCode(initialCode)).toBe(true);

    await waitFor(() => {
      expect(screen.getByTestId('host-qr-image')).toHaveAttribute(
        'src',
        'data:image/png;base64,MOCK_QR'
      );
    });

    // Keyboard shortcut must not alter score while QR modal is open
    fireEvent.keyDown(window, { key: 'w' });
    expect(screen.getByTestId('score-value-red')).toHaveTextContent('0');

    // Regenerate code produces a fresh valid 8-char code
    fireEvent.click(screen.getByRole('button', { name: /new code/i }));
    const nextCode = screen.getByTestId('host-session-code').textContent?.replace(/\s+/g, '') ?? '';
    expect(isValidSessionCode(nextCode)).toBe(true);
    expect(window.localStorage.getItem(STORAGE_KEYS.hostSessionCode)).toBe(nextCode);
  });

  it('syncs incoming remote score updates on host and allows joining a host as remote', async () => {
    mockMatchMedia(false);
    vi.spyOn(firebaseLib, 'isFirebaseConfigured').mockReturnValue(true);

    let capturedHostCallbacks:
      | Parameters<typeof remoteSync.startHostSession>[2]
      | undefined;

    vi.spyOn(remoteSync, 'startHostSession').mockImplementation(
      async (_code, _initial, callbacks) => {
        capturedHostCallbacks = callbacks;
        callbacks.onConnectionStatus('connected');
        return {
          uid: 'host-uid-1',
          pushState: vi.fn().mockResolvedValue(undefined),
          kickRemote: vi.fn().mockResolvedValue(undefined),
          destroySession: vi.fn().mockResolvedValue(undefined),
          cleanup: vi.fn(),
        };
      }
    );

    vi.spyOn(remoteSync, 'joinRemoteSession').mockImplementation(async (code) => {
      if (code === 'FULL9999') {
        throw new Error('Another remote device is already connected to this scoreboard.');
      }
      return {
        uid: 'remote-uid-2',
        code,
        initialState: {
          scores: { red: 15, blue: 12 },
          teamNames: { red: 'PROS', blue: 'CHALLENGERS' },
          swapped: false,
          servingTeam: 'red',
        },
        pushState: vi.fn().mockResolvedValue(undefined),
        leave: vi.fn().mockResolvedValue(undefined),
      };
    });

    render(<App enableRemoteSync={true} />);

    await waitFor(() => {
      expect(capturedHostCallbacks).toBeDefined();
    });

    // Simulate remote connecting and incrementing Red score to 1
    act(() => {
      capturedHostCallbacks!.onRemotePresenceChange(true);
      capturedHostCallbacks!.onExternalUpdate(
        {
          scores: { red: 1, blue: 0 },
          teamNames: { red: 'HOME', blue: 'GUEST' },
          swapped: false,
          servingTeam: 'red',
        },
        {
          id: 'act-1',
          actorUid: 'remote-uid-1',
          type: 'score',
          team: 'red',
          delta: 1,
        }
      );
    });

    expect(screen.getByTestId('remote-connected-dot')).toBeInTheDocument();
    expect(screen.getByTestId('score-value-red')).toHaveTextContent('1');
    expect(screen.getByText('+1')).toBeInTheDocument();
    expect(screen.getByTestId('serve-side-red')).toHaveTextContent(/left serve/i);

    // Open QR modal -> Join tab -> test single-remote rejection first
    fireEvent.click(screen.getByTestId('toggle-remote-button'));
    fireEvent.click(screen.getByRole('button', { name: /join a host/i }));

    const joinInput = screen.getByRole('textbox', { name: /8-character host code/i });
    fireEvent.change(joinInput, { target: { value: 'FULL9999' } });
    fireEvent.click(screen.getByRole('button', { name: /^connect$/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /another remote device is already connected/i
      );
    });

    // Now join an available host session
    fireEvent.change(joinInput, { target: { value: 'K7M3P9X2' } });
    fireEvent.click(screen.getByRole('button', { name: /^connect$/i }));

    await waitFor(() => {
      expect(screen.getByTestId('scoreboard-root')).toHaveAttribute('data-mode', 'remote');
    });
    expect(screen.getByTestId('score-value-red')).toHaveTextContent('15');
    expect(screen.getByTestId('score-value-blue')).toHaveTextContent('12');
    expect(screen.getByTestId('team-name-red')).toHaveTextContent('PROS');
    expect(screen.getByTestId('team-name-blue')).toHaveTextContent('CHALLENGERS');
  });

  it('shows pulsating white serve circle on the team that scored and clears it on Reset', () => {
    mockMatchMedia(false);
    render(<App enableRemoteSync={false} />);

    // Initially neither team has scored
    expect(screen.queryByTestId('serve-circle-red')).not.toBeInTheDocument();
    expect(screen.queryByTestId('serve-circle-blue')).not.toBeInTheDocument();

    // Red scores -> pulsating circle on Red
    swipe(screen.getByTestId('score-panel-red'), { x: 100, y: 200 }, { x: 100, y: 120 });
    expect(screen.getByTestId('serve-circle-red')).toBeInTheDocument();
    expect(screen.queryByTestId('serve-circle-blue')).not.toBeInTheDocument();

    // Blue scores -> pulsating circle moves to Blue
    swipe(screen.getByTestId('score-panel-blue'), { x: 300, y: 200 }, { x: 300, y: 120 });
    expect(screen.queryByTestId('serve-circle-red')).not.toBeInTheDocument();
    expect(screen.getByTestId('serve-circle-blue')).toBeInTheDocument();

    // Reset clears the serving circle
    fireEvent.click(screen.getByRole('button', { name: /reset scores/i }));
    fireEvent.click(screen.getByRole('button', { name: /^yes$/i }));
    expect(screen.queryByTestId('serve-circle-red')).not.toBeInTheDocument();
    expect(screen.queryByTestId('serve-circle-blue')).not.toBeInTheDocument();
  });

  it('renders smartwatch compact UI when ?mode=watch is set and supports 1-tap scoring', () => {
    mockMatchMedia(false);
    window.history.replaceState({}, '', '/?mode=watch');

    render(<App enableRemoteSync={false} />);

    expect(screen.getByTestId('watch-scoreboard-root')).toBeInTheDocument();
    expect(screen.queryByTestId('scoreboard-root')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('watch-score-btn-red'));
    expect(screen.getByTestId('score-value-red')).toHaveTextContent('1');
    expect(screen.getByTestId('serve-circle-red')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('watch-minus-btn-red'));
    expect(screen.getByTestId('score-value-red')).toHaveTextContent('0');
  });

  it('supports hands-free voice scoring via Web Speech API when toggled on', () => {
    mockMatchMedia(false);

    const instanceBox: {
      current: {
        onresult: ((e: unknown) => void) | null;
        start: ReturnType<typeof vi.fn>;
        stop: ReturnType<typeof vi.fn>;
      } | null;
    } = { current: null };

    class MockSpeechRecognition {
      continuous = false;
      interimResults = false;
      lang = '';
      onresult: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      start = vi.fn();
      stop = vi.fn();
      abort = vi.fn();
      constructor() {
        instanceBox.current = this;
      }
    }

    Object.defineProperty(window, 'SpeechRecognition', {
      configurable: true,
      writable: true,
      value: MockSpeechRecognition,
    });

    render(<App enableRemoteSync={false} />);

    fireEvent.click(screen.getByTestId('toggle-voice-button'));
    expect(instanceBox.current?.start).toHaveBeenCalled();

    act(() => {
      instanceBox.current?.onresult?.({
        resultIndex: 0,
        results: {
          length: 1,
          0: { isFinal: true, length: 1, 0: { transcript: 'Blue scored' } },
        },
      });
    });

    expect(screen.getByTestId('score-value-blue')).toHaveTextContent('1');
    expect(screen.getByTestId('serve-circle-blue')).toBeInTheDocument();

    delete (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition;
  });

  it('acquires Screen Wake Lock by default and toggles release/re-acquire via ☀ button', async () => {
    mockMatchMedia(false);

    const releaseMock = vi.fn().mockResolvedValue(undefined);
    const requestMock = vi.fn().mockImplementation(async () => ({
      released: false,
      release: releaseMock,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));

    Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      writable: true,
      value: { request: requestMock },
    });

    render(<App enableRemoteSync={false} />);

    await waitFor(() => {
      expect(requestMock).toHaveBeenCalledWith('screen');
    });

    const awakeBtn = screen.getByTestId('toggle-awake-button');
    expect(awakeBtn).toHaveAttribute('aria-pressed', 'true');

    // Toggle OFF -> releases wake lock
    fireEvent.click(awakeBtn);
    await waitFor(() => {
      expect(releaseMock).toHaveBeenCalled();
    });
    expect(awakeBtn).toHaveAttribute('aria-pressed', 'false');

    // Toggle back ON -> re-acquires wake lock
    fireEvent.click(awakeBtn);
    await waitFor(() => {
      expect(requestMock).toHaveBeenCalledTimes(2);
    });
    expect(awakeBtn).toHaveAttribute('aria-pressed', 'true');

    delete (navigator as unknown as { wakeLock?: unknown }).wakeLock;
  });
});
