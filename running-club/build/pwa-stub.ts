// Single-file build: no service worker (it cannot be inlined), so registration is a no-op.
export function registerSW(_opts?: unknown) {
  return () => Promise.resolve();
}
