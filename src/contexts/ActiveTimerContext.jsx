import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import timeLogService from '../services/timeLogService';

const ActiveTimerContext = createContext({
  activeTimer: null,
  loading: false,
  refresh: () => {},
  setActiveTimer: () => {},
});

const POLL_INTERVAL_MS = 30000;

export function ActiveTimerProvider({ children }) {
  const [activeTimer, setActiveTimer] = useState(null);
  const [loading, setLoading] = useState(false);
  const mountedRef = useRef(true);

  const refresh = useCallback(async () => {
    try {
      setLoading(true);
      const res = await timeLogService.active();
      if (!mountedRef.current) return;
      setActiveTimer(res?.data ?? null);
    } catch {
      if (mountedRef.current) setActiveTimer(null);
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    refresh();
    const id = setInterval(refresh, POLL_INTERVAL_MS);
    return () => {
      mountedRef.current = false;
      clearInterval(id);
    };
  }, [refresh]);

  const value = useMemo(() => ({
    activeTimer,
    loading,
    refresh,
    setActiveTimer,
  }), [activeTimer, loading, refresh]);

  return (
    <ActiveTimerContext.Provider value={value}>
      {children}
    </ActiveTimerContext.Provider>
  );
}

export function useActiveTimer() {
  return useContext(ActiveTimerContext);
}

export default ActiveTimerContext;
