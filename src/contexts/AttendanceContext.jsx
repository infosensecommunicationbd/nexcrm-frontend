import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import dashboardService from '../services/dashboardService';

const AttendanceContext = createContext({
  meToday: null,
  loading: false,
  refresh: () => {},
  setMeToday: () => {},
});

const POLL_INTERVAL_MS = 30000;

function ymd(d) {
  const x = new Date(d);
  const m = String(x.getMonth() + 1).padStart(2, '0');
  const day = String(x.getDate()).padStart(2, '0');
  return `${x.getFullYear()}-${m}-${day}`;
}

/**
 * Holds the current user's "me today" attendance snapshot so the global top-bar
 * pill (and anything else) can read a single, polled source of truth. Mirrors
 * ActiveTimerContext: a 30s poll keeps it fresh; check-in/out flows call
 * refresh()/setMeToday() to update it immediately.
 */
export function AttendanceProvider({ children }) {
  const [meToday, setMeToday] = useState(null);
  const [loading, setLoading] = useState(false);
  const mountedRef = useRef(true);

  const refresh = useCallback(async () => {
    try {
      setLoading(true);
      const today = ymd(new Date());
      const res = await dashboardService.getAdvanced({ from: today, to: today });
      if (!mountedRef.current) return;
      setMeToday(res?.data?.me_today ?? null);
    } catch {
      if (mountedRef.current) setMeToday(null);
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
    meToday,
    loading,
    refresh,
    setMeToday,
  }), [meToday, loading, refresh]);

  return (
    <AttendanceContext.Provider value={value}>
      {children}
    </AttendanceContext.Provider>
  );
}

export function useAttendance() {
  return useContext(AttendanceContext);
}

export default AttendanceContext;
