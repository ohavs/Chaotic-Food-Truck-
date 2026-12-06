// Online services. Both values are public (they end up in the browser anyway); secrets live in GitHub Actions.

/** Co-op room relay (server/, Cloudflare Workers). Set once the worker is deployed. */
export const SERVER_URL = 'wss://cft-server.REPLACE.workers.dev';

/** Firebase web config (Google login + cloud save). null = login hidden, saves stay in this browser only. */
export const FIREBASE: Record<string, string> | null = null;
