import { useEffect, useRef, useState, useCallback } from 'react';
import { getUiPreferences, updateUiPreference } from '../services/uiPreferencesService';

/**
 * Manage a draggable section/card order persisted to the user's
 * ui_preferences on the backend.
 *
 * @param {string} key - unique preference key, e.g. "contact_left".
 * @param {string[]} defaultOrder - the canonical order of section ids.
 * @returns {{
 *   order: string[],
 *   setOrder: (next: string[]) => void,
 *   resetOrder: () => void,
 *   isLoaded: boolean,
 * }}
 */
export default function useDraggableLayout(key, defaultOrder) {
  // Reconcile a saved order with the canonical default — drop unknown ids,
  // append any new defaults that were added since the prefs were saved.
  const reconcile = useCallback((saved) => {
    if (!Array.isArray(saved) || saved.length === 0) return defaultOrder;
    const valid = saved.filter((id) => defaultOrder.includes(id));
    const missing = defaultOrder.filter((id) => !valid.includes(id));
    return [...valid, ...missing];
    // defaultOrder is intentionally omitted — callers pass a stable array.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [order, setOrderState] = useState(defaultOrder);
  const [isLoaded, setIsLoaded] = useState(false);
  const saveTimer = useRef(null);

  // Initial load from backend.
  useEffect(() => {
    let cancelled = false;
    getUiPreferences().then((prefs) => {
      if (cancelled) return;
      const saved = prefs?.[key];
      setOrderState(reconcile(saved));
      setIsLoaded(true);
    });
    return () => { cancelled = true; };
  }, [key, reconcile]);

  // Debounced save on every order change (skip first hydration).
  const setOrder = useCallback((next) => {
    setOrderState(next);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      updateUiPreference(key, next);
    }, 500);
  }, [key]);

  const resetOrder = useCallback(() => {
    setOrderState(defaultOrder);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    updateUiPreference(key, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Track latest order in a ref so unmount cleanup has access to it.
  const orderRef = useRef(order);
  useEffect(() => { orderRef.current = order; }, [order]);

  // Flush pending save on unmount so the last reorder isn't lost.
  useEffect(() => () => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      updateUiPreference(key, orderRef.current);
    }
  }, [key]);

  return { order, setOrder, resetOrder, isLoaded };
}
