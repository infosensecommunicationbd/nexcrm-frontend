import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { summarizeEntity } from '../services/aiService';

const AssistantContext = createContext(null);

export function AssistantProvider({ children }) {
  const [isOpen, setIsOpen] = useState(false);
  const [seedMessages, setSeedMessages] = useState(null);

  const openAssistant = useCallback((options = {}) => {
    if (options.messages) {
      setSeedMessages(options.messages);
    } else {
      setSeedMessages(null);
    }
    setIsOpen(true);
  }, []);

  const closeAssistant = useCallback(() => {
    setIsOpen(false);
  }, []);

  /**
   * Open the panel pre-seeded with a loading bubble, then ask the backend to
   * summarize the given entity. Replaces the loading bubble with the result.
   */
  const summarizeAndOpen = useCallback(async (entity, id) => {
    const loadingMsg = {
      role: 'assistant',
      content: `Generating a summary of this ${entity}…`,
      loading: true,
    };
    setSeedMessages([loadingMsg]);
    setIsOpen(true);

    try {
      const data = await summarizeEntity(entity, id);
      const summary = (data && data.summary) || 'No summary returned.';
      setSeedMessages([{ role: 'assistant', content: summary }]);
    } catch (e) {
      const message = e?.message || 'Could not generate a summary.';
      setSeedMessages([{ role: 'assistant', content: `⚠️ ${message}`, error: true }]);
    }
  }, []);

  const value = useMemo(
    () => ({ isOpen, seedMessages, openAssistant, closeAssistant, summarizeAndOpen }),
    [isOpen, seedMessages, openAssistant, closeAssistant, summarizeAndOpen]
  );

  return <AssistantContext.Provider value={value}>{children}</AssistantContext.Provider>;
}

const NOOP_CONTEXT = {
  isOpen: false,
  seedMessages: null,
  openAssistant: () => {},
  closeAssistant: () => {},
  summarizeAndOpen: () => {},
};

export function useAssistant() {
  const ctx = useContext(AssistantContext);
  return ctx || NOOP_CONTEXT;
}
