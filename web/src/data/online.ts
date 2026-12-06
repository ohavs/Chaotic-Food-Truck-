// Online services. Both values are public (they end up in the browser anyway); secrets live in GitHub Actions.

/** Co-op room relay (server/, Cloudflare Workers). Set once the worker is deployed. */
export const SERVER_URL = 'wss://cft-server.REPLACE.workers.dev';

/** Firebase web config (Google login + cloud save). null = login hidden, saves stay in this browser only. */
export const FIREBASE: Record<string, string> | null = {
  apiKey: 'AIzaSyA7ElZEYSGGYADDiQQGgobjlpnYrS5e3EY',
  authDomain: 'chaotic-food-truck.firebaseapp.com',
  projectId: 'chaotic-food-truck',
  storageBucket: 'chaotic-food-truck.firebasestorage.app',
  messagingSenderId: '381149470312',
  appId: '1:381149470312:web:6d2b588297776e332025dd',
};
