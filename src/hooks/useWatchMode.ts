import { useEffect, useState } from 'react';

const WATCH_MEDIA_QUERY = '(max-width: 340px) and (max-height: 360px)';

function hasWatchUrlParam(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('mode') === 'watch';
}

function getIsWatchMode(): boolean {
  if (hasWatchUrlParam()) return true;
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia(WATCH_MEDIA_QUERY).matches;
}

/**
 * Detects smartwatch-sized viewports (Wear OS / Apple Watch link view) or `?mode=watch`
 * so the app renders a dedicated compact tap-friendly Watch UI without 90° phone rotation.
 */
export function useWatchMode(): boolean {
  const [isWatch, setIsWatch] = useState<boolean>(getIsWatchMode);

  useEffect(() => {
    if (hasWatchUrlParam()) {
      setIsWatch(true);
      return;
    }
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    const mediaQuery = window.matchMedia(WATCH_MEDIA_QUERY);
    const handleChange = (event: MediaQueryListEvent) => {
      setIsWatch(hasWatchUrlParam() || event.matches);
    };

    setIsWatch(mediaQuery.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);

  return isWatch;
}
