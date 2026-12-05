import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * `?tab=` URL state for record detail pages. Returns `[activeTab, setTab]`;
 * setTab updates both local state and the URL (replace, so tab switches don't
 * spam history). Deep-links work because the initial value reads the URL.
 */
export default function useTabParam(defaultKey = 'overview') {
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || defaultKey);

  const setTab = (key) => {
    setActiveTab(key);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('tab', key);
      return next;
    }, { replace: true });
  };

  return [activeTab, setTab];
}
