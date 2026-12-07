import { useCallback, useEffect, useRef, useState } from 'react';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener: (type: 'release', listener: () => void) => void;
  removeEventListener: (type: 'release', listener: () => void) => void;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

function isWakeLockSupported(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as NavigatorWithWakeLock;
  return Boolean(nav.wakeLock && typeof nav.wakeLock.request === 'function');
}

/**
 * Keeps the device display awake via the Screen Wake Lock API while `enabled` is true.
 * Automatically re-acquires after tab switches (`visibilitychange`) and retries on first
 * user gesture if the browser blocked the initial load-time request.
 */
export function useWakeLock(enabled: boolean) {
  const [isSupported] = useState<boolean>(isWakeLockSupported);
  const [isActive, setIsActive] = useState(false);

  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);
  const requestingRef = useRef(false);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const releaseLock = useCallback(async () => {
    const current = sentinelRef.current;
    sentinelRef.current = null;
    setIsActive(false);
    if (!current || current.released) return;
    try {
      await current.release();
    } catch {
      // Ignore release errors if already released by OS
    }
  }, []);

  const requestLock = useCallback(async () => {
    if (!enabledRef.current || !isSupported) return;
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    if (sentinelRef.current && !sentinelRef.current.released) return;
    if (requestingRef.current) return;

    const nav = navigator as NavigatorWithWakeLock;
    if (!nav.wakeLock) return;

    requestingRef.current = true;
    try {
      const sentinel = await nav.wakeLock.request('screen');
      if (!enabledRef.current) {
        await sentinel.release().catch(() => {});
        return;
      }

      const handleRelease = () => {
        if (sentinelRef.current === sentinel) {
          sentinelRef.current = null;
          setIsActive(false);
        }
      };

      sentinel.addEventListener('release', handleRelease);
      sentinelRef.current = sentinel;
      setIsActive(true);
    } catch {
      // Silently ignore NotAllowedError (e.g., Low Power Mode or pre-gesture block)
      setIsActive(false);
    } finally {
      requestingRef.current = false;
    }
  }, [isSupported]);

  useEffect(() => {
    if (!isSupported) return;

    if (!enabled) {
      void releaseLock();
      return;
    }

    void requestLock();

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && enabledRef.current) {
        void requestLock();
      }
    };

    const handleUserGesture = () => {
      if (enabledRef.current && (!sentinelRef.current || sentinelRef.current.released)) {
        void requestLock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pointerdown', handleUserGesture, { passive: true });
    window.addEventListener('keydown', handleUserGesture, { passive: true });

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pointerdown', handleUserGesture);
      window.removeEventListener('keydown', handleUserGesture);
      void releaseLock();
    };
  }, [enabled, isSupported, releaseLock, requestLock]);

  return {
    isSupported,
    isActive,
  };
}
