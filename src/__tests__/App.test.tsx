import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { STORAGE_KEYS } from '../utils/storage';

function mockMatchMedia(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches,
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

describe('Badminton Scorer', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders HOME and GUEST divisions starting at 0 in landscape mode with Right Serve', () => {
    mockMatchMedia(false);
    render(<App />);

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
    render(<App />);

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
    render(<App />);

    const bluePanel = screen.getByTestId('score-panel-blue');
    swipe(bluePanel, { x: 300, y: 120 }, { x: 300, y: 220 });

    expect(screen.getByTestId('score-value-blue')).toHaveTextContent('0');
    expect(screen.queryByText('-1')).not.toBeInTheDocument();
  });

  it('rotates 90deg on portrait smartphone and maps visual swipe up (+X) to +1', () => {
    mockMatchMedia(true);
    render(<App />);

    const root = screen.getByTestId('scoreboard-root');
    expect(root).toHaveAttribute('data-rotated', 'true');
    expect(root.className).toContain('scoreboard-rotated-portrait');

    const bluePanel = screen.getByTestId('score-panel-blue');
    // When rotated 90deg clockwise, visual UP is rightward (+X)
    swipe(bluePanel, { x: 100, y: 200 }, { x: 180, y: 200 });
    expect(screen.getByTestId('score-value-blue')).toHaveTextContent('1');
    expect(screen.getByText('+1')).toBeInTheDocument();

    // Visual DOWN is leftward (-X)
    swipe(bluePanel, { x: 180, y: 200 }, { x: 100, y: 200 });
    expect(screen.getByTestId('score-value-blue')).toHaveTextContent('0');
    expect(screen.getByText('-1')).toBeInTheDocument();
  });

  it('persists team names, scores, and swap state across reloads, and clears only scores on Reset', () => {
    mockMatchMedia(false);
    const { unmount } = render(<App />);

    // Edit HOME team name
    fireEvent.click(screen.getByTestId('team-name-red'));
    const input = screen.getByRole('textbox', { name: /home team name/i });

    // Typing 'w' while modal is open must NOT increment Red score
    fireEvent.keyDown(window, { key: 'w' });
    expect(screen.getByTestId('score-value-red')).toHaveTextContent('0');

    fireEvent.change(input, { target: { value: 'Team Alpha' } });
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    expect(screen.getByTestId('team-name-red')).toHaveTextContent('Team Alpha');

    // Score points & swap sides
    const redPanel = screen.getByTestId('score-panel-red');
    swipe(redPanel, { x: 100, y: 200 }, { x: 100, y: 120 });
    swipe(redPanel, { x: 100, y: 200 }, { x: 100, y: 120 });
    expect(screen.getByTestId('score-value-red')).toHaveTextContent('2');

    fireEvent.click(screen.getByRole('button', { name: /swap sides/i }));

    // Simulate page reload
    unmount();
    render(<App />);

    expect(screen.getByTestId('team-name-red')).toHaveTextContent('Team Alpha');
    expect(screen.getByTestId('score-value-red')).toHaveTextContent('2');
    const sections = screen.getByTestId('scoreboard-root').querySelectorAll('section');
    expect(sections[0]).toHaveAttribute('data-testid', 'score-panel-blue');
    expect(sections[1]).toHaveAttribute('data-testid', 'score-panel-red');

    // Reset requires confirmation and clears ONLY scores (team name persists)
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
    render(<App />);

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

    render(<App />);

    expect(screen.getByTestId('score-value-red')).toHaveTextContent('0');
    expect(screen.getByTestId('score-value-blue')).toHaveTextContent('0');
    expect(screen.getByTestId('team-name-red')).toHaveTextContent('HOME');
    expect(screen.getByTestId('team-name-blue')).toHaveTextContent('GUEST');
  });

  it('supports 3-digit scores up to 999 and does not exceed 999', () => {
    mockMatchMedia(false);
    render(<App initialScores={{ red: 998, blue: 100 }} />);

    const redPanel = screen.getByTestId('score-panel-red');
    expect(screen.getByTestId('score-value-red')).toHaveTextContent('998');
    expect(redPanel.querySelector('[data-digits="3"]')).toBeInTheDocument();

    // 998 -> 999 (odd = Left Serve)
    swipe(redPanel, { x: 100, y: 200 }, { x: 100, y: 120 });
    expect(screen.getByTestId('score-value-red')).toHaveTextContent('999');
    expect(screen.getByTestId('serve-side-red')).toHaveTextContent(/left serve/i);

    // Stays clamped at 999
    swipe(redPanel, { x: 100, y: 200 }, { x: 100, y: 120 });
    expect(screen.getByTestId('score-value-red')).toHaveTextContent('999');
  });
});
