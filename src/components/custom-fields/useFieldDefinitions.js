import { useCallback, useEffect, useState } from 'react';
import fieldDefinitionService from '../../services/fieldDefinitionService';
import i18n from '../../i18n';

/**
 * Module-level cache so every form doesn't refetch the same schema.
 * Key: entity type ('contact', 'company', 'deal', 'plan').
 * Value: { data, promise, error }.
 */
const cache = new Map();
const listeners = new Set();

function notify(entityType) {
  for (const listener of listeners) {
    listener(entityType);
  }
}

async function fetchDefinitions(entityType) {
  if (cache.has(entityType) && cache.get(entityType).data) {
    return cache.get(entityType).data;
  }

  const existing = cache.get(entityType);
  if (existing?.promise) {
    return existing.promise;
  }

  const promise = (async () => {
    try {
      const res = await fieldDefinitionService.getAll(entityType);
      const data = res.data || [];
      cache.set(entityType, { data, promise: null, error: null });
      notify(entityType);
      return data;
    } catch (err) {
      cache.set(entityType, { data: [], promise: null, error: err.message || i18n.t('settings:fields.loadFailed') });
      notify(entityType);
      throw err;
    }
  })();

  cache.set(entityType, { data: null, promise, error: null });
  return promise;
}

export function invalidateFieldDefinitions(entityType) {
  cache.delete(entityType);
  notify(entityType);
}

/**
 * Hook — returns { definitions, loading, error, reload }.
 */
export default function useFieldDefinitions(entityType) {
  const [, forceRender] = useState(0);

  useEffect(() => {
    if (!entityType) return undefined;
    const listener = (changed) => {
      if (changed === entityType) forceRender((n) => n + 1);
    };
    listeners.add(listener);

    // Fire the fetch (no-op if already cached).
    fetchDefinitions(entityType).catch(() => {});

    return () => {
      listeners.delete(listener);
    };
  }, [entityType]);

  const reload = useCallback(() => {
    if (!entityType) return;
    invalidateFieldDefinitions(entityType);
    fetchDefinitions(entityType).catch(() => {});
  }, [entityType]);

  const entry = cache.get(entityType) || { data: null, promise: null, error: null };
  const loading = entry.data === null && !!entry.promise;

  return {
    definitions: entry.data || [],
    loading,
    error: entry.error,
    reload,
  };
}
