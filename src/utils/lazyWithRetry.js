import { lazy } from 'react';

// React.lazy wrapper that survives a stale deploy.
//
// After a redeploy, an already-open tab (or a browser holding a cached index.html)
// still references the PREVIOUS build's hashed chunk filenames. Requesting them 404s
// and the dynamic import rejects with "Failed to fetch dynamically imported module".
// Unwrapped, that rejection bubbles to an error boundary — the "Couldn't render the
// workflow diagram." / "Something Went Wrong" screens. Here we instead reload ONCE to
// pull the fresh index.html + current chunks, which transparently recovers the user.
//
// A per-module sessionStorage flag prevents a reload loop: if the failure is a real
// error (not a stale chunk), or persists after one reload, we rethrow so the boundary
// still shows rather than reloading forever. The flag is cleared on a successful load.

const isChunkLoadError = (err) => {
  const msg = String(err?.message || '');
  return err?.name === 'ChunkLoadError'
    || /dynamically imported module|importing a module script failed|failed to fetch|loading chunk|loading css chunk/i.test(msg);
};

export default function lazyWithRetry(factory, key) {
  const flag = `lazyReload:${key}`;
  return lazy(async () => {
    try {
      const mod = await factory();
      try { sessionStorage.removeItem(flag); } catch { /* private mode — ignore */ }
      return mod;
    } catch (err) {
      if (isChunkLoadError(err)) {
        let alreadyReloaded = false;
        try { alreadyReloaded = !!sessionStorage.getItem(flag); } catch { /* ignore */ }
        if (!alreadyReloaded) {
          try { sessionStorage.setItem(flag, '1'); } catch { /* ignore */ }
          window.location.reload();
          // Stall so React keeps the Suspense fallback up during the reload instead of
          // flashing the error boundary for the split second before navigation.
          return new Promise(() => {});
        }
      }
      throw err;
    }
  });
}
