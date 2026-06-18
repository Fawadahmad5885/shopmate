/**
 * Fired after a sale (or any action) that changes server-side stock so the
 * Stock tab can reload without relying only on tab focus + HTTP caches.
 */
type Listener = () => void;
const listeners = new Set<Listener>();

export const inventoryRefetchEvents = {
  emit() {
    for (const fn of listeners) {
      try {
        fn();
      } catch {
        /* ignore */
      }
    }
  },
  subscribe(fn: Listener): () => void {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
};
