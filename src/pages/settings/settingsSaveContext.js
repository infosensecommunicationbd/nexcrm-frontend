import { createContext, useContext, useEffect, useRef } from 'react';

/**
 * Lets a settings panel surface a single, consistent "Save Changes" button in
 * the Settings page header (top-right), instead of each panel rendering its own
 * differently-placed button. The Settings host provides `register`; a panel
 * calls useRegisterSettingsSave(handler, { saving }) to publish its save action
 * for as long as it's mounted, and it's cleared automatically on unmount.
 *
 * Panels that have no page-level save (modal-driven CRUD, auto-save, etc.)
 * simply don't call the hook, so no button shows for them.
 *
 * Optional (all additive — existing callers are unaffected):
 *   label      custom Save button text, e.g. 'Save Changes (3)'
 *   dirty      true/false when the panel tracks a draft; `false` disables Save,
 *              `true` enables it and (with onDiscard) shows a Cancel button.
 *              Leave undefined for panels that don't track dirtiness.
 *   onDiscard  resets the panel's draft; only rendered as Cancel while dirty.
 */
export const SettingsSaveContext = createContext(null);

export function useRegisterSettingsSave(onSave, { saving = false, label, dirty, onDiscard } = {}) {
  const ctx = useContext(SettingsSaveContext);
  // Keep the latest handlers in refs so the registered callbacks always call
  // the current closures without forcing a re-register on every render.
  const ref = useRef(onSave);
  ref.current = onSave;
  const discardRef = useRef(onDiscard);
  discardRef.current = onDiscard;
  const hasDiscard = typeof onDiscard === 'function';

  useEffect(() => {
    if (!ctx) return undefined;
    ctx.register({
      onSave: () => ref.current?.(),
      saving,
      label,
      dirty,
      onDiscard: hasDiscard ? () => discardRef.current?.() : undefined,
    });
    return () => ctx.register(null);
  }, [ctx, saving, label, dirty, hasDiscard]);
}
