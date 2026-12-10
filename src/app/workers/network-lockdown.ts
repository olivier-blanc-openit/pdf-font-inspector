/**
 * Defense in depth for the "nothing leaves the browser" promise.
 *
 * The page's Content-Security-Policy (a <meta> tag, since GitHub Pages cannot
 * send headers) does not apply to a dedicated worker loaded from its own URL:
 * a worker takes its policy from its own HTTP response. So the worker removes
 * the network APIs from its global scope before any library code runs (see
 * lock-network.ts, the worker's first import).
 */
const NETWORK_APIS = ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'WebTransport', 'importScripts'];

export function lockDownNetwork(scope: object = globalThis): string[] {
  const removed: string[] = [];
  for (const name of NETWORK_APIS) {
    try {
      Object.defineProperty(scope, name, { value: undefined, writable: false, configurable: false });
      removed.push(name);
    } catch {
      // Non-configurable in this environment: nothing more can be done.
    }
  }
  return removed;
}
