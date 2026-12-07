export const SESSION_CODE_LENGTH = 8;
// Excludes visually ambiguous characters: 0, O, 1, I, L
const SESSION_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const SESSION_CODE_REGEX = /^[A-Z0-9]{8}$/;

export function generateSessionCode(): string {
  const chars: string[] = [];
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(SESSION_CODE_LENGTH);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < SESSION_CODE_LENGTH; i++) {
      chars.push(SESSION_CODE_ALPHABET[bytes[i] % SESSION_CODE_ALPHABET.length]);
    }
  } else {
    for (let i = 0; i < SESSION_CODE_LENGTH; i++) {
      const idx = Math.floor(Math.random() * SESSION_CODE_ALPHABET.length);
      chars.push(SESSION_CODE_ALPHABET[idx]);
    }
  }
  return chars.join('');
}

export function normalizeSessionCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, SESSION_CODE_LENGTH);
}

export function isValidSessionCode(code: string): boolean {
  return SESSION_CODE_REGEX.test(code);
}

export function formatSessionCode(code: string): string {
  if (code.length !== SESSION_CODE_LENGTH) return code;
  return `${code.slice(0, 4)} ${code.slice(4)}`;
}

export function buildJoinUrl(code: string): string {
  if (typeof window === 'undefined') return `?join=${code}`;
  const url = new URL(window.location.href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('join', code);
  return url.toString();
}

export function getJoinCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('join');
  if (!raw) return null;
  const normalized = normalizeSessionCode(raw);
  return isValidSessionCode(normalized) ? normalized : null;
}

export function clearJoinCodeFromUrl(): void {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (!url.searchParams.has('join')) return;
  url.searchParams.delete('join');
  window.history.replaceState({}, '', url.toString());
}
