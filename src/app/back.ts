type BackHandler = () => boolean;

const handlers = new Set<BackHandler>();

/**
 * Register a handler for Android's hardware/gesture back action. Handlers are
 * tried most-recently-registered first, so whichever overlay opened last gets
 * the chance to close. Return true to mark the press as handled.
 */
export function registerBackHandler(handler: BackHandler): () => void {
  handlers.add(handler);
  return () => {
    handlers.delete(handler);
  };
}

export function runBackHandlers(): boolean {
  for (const handler of [...handlers].reverse()) {
    if (handler()) return true;
  }
  return false;
}
