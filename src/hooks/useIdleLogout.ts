import { useCallback, useEffect, useRef, useState } from 'react';

interface UseIdleLogoutOptions {
  enabled: boolean;
  warningAfterMs?: number; // Default: 9 minutes
  logoutAfterMs?: number; // Default: 10 minutes
  onStayLoggedIn?: () => void;
  onAutoLogout: () => void;
}

interface UseIdleLogoutResult {
  showWarning: boolean;
  secondsRemaining: number;
  stayLoggedIn: () => void;
}

const ACTIVITY_EVENTS: Array<keyof WindowEventMap> = [
  'mousemove',
  'keydown',
  'click',
  'scroll',
  'touchstart',
];

export function useIdleLogout({
  enabled,
  warningAfterMs = 9 * 60 * 1000,
  logoutAfterMs = 10 * 60 * 1000,
  onStayLoggedIn,
  onAutoLogout,
}: UseIdleLogoutOptions): UseIdleLogoutResult {
  const [showWarning, setShowWarning] = useState(false);
  const [secondsRemaining, setSecondsRemaining] = useState(
    Math.max(1, Math.round((logoutAfterMs - warningAfterMs) / 1000))
  );

  const lastActivityRef = useRef<number>(Date.now());
  const warningVisibleRef = useRef<boolean>(false);
  const logoutFiredRef = useRef<boolean>(false);
  const onAutoLogoutRef = useRef(onAutoLogout);
  const onStayLoggedInRef = useRef(onStayLoggedIn);

  onAutoLogoutRef.current = onAutoLogout;
  onStayLoggedInRef.current = onStayLoggedIn;

  const stayLoggedIn = useCallback(() => {
    lastActivityRef.current = Date.now();
    logoutFiredRef.current = false;
    warningVisibleRef.current = false;
    setShowWarning(false);
    setSecondsRemaining(Math.max(1, Math.round((logoutAfterMs - warningAfterMs) / 1000)));
    onStayLoggedInRef.current?.();
  }, [logoutAfterMs, warningAfterMs]);

  useEffect(() => {
    if (!enabled) {
      warningVisibleRef.current = false;
      logoutFiredRef.current = false;
      setShowWarning(false);
      return;
    }

    lastActivityRef.current = Date.now();
    logoutFiredRef.current = false;
    warningVisibleRef.current = false;
    setShowWarning(false);

    let lastThrottle = 0;
    const handleActivity = () => {
      // Once the 60-second warning modal is visible, require clicking "Stay Logged In"
      // so accidental mouse bump doesn't silently dismiss the security prompt.
      if (warningVisibleRef.current) return;
      const now = Date.now();
      if (now - lastThrottle < 1000) return;
      lastThrottle = now;
      lastActivityRef.current = now;
    };

    for (const evt of ACTIVITY_EVENTS) {
      window.addEventListener(evt, handleActivity, { passive: true });
    }

    const intervalId = window.setInterval(() => {
      const elapsed = Date.now() - lastActivityRef.current;

      if (elapsed >= logoutAfterMs) {
        if (!logoutFiredRef.current) {
          logoutFiredRef.current = true;
          warningVisibleRef.current = false;
          setShowWarning(false);
          onAutoLogoutRef.current();
        }
        return;
      }

      if (elapsed >= warningAfterMs) {
        const remainingSec = Math.max(0, Math.ceil((logoutAfterMs - elapsed) / 1000));
        warningVisibleRef.current = true;
        setShowWarning(true);
        setSecondsRemaining(remainingSec);
      }
    }, 500);

    return () => {
      window.clearInterval(intervalId);
      for (const evt of ACTIVITY_EVENTS) {
        window.removeEventListener(evt, handleActivity);
      }
    };
  }, [enabled, warningAfterMs, logoutAfterMs]);

  return {
    showWarning,
    secondsRemaining,
    stayLoggedIn,
  };
}
