// WebSocket link to the room relay (server/). Host-authoritative: the host runs the sim and sends snapshots,
// players send their position + actions. Message format: see server/src/index.ts.
import { SERVER_URL } from '../data/online';

export type NetError = 'taken' | 'nohost' | 'full' | 'hostleft' | 'bad' | 'offline';

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');

export class Net {
  pid = '';
  onJoin: (pid: string, name: string) => void = () => {};
  onLeave: (pid: string) => void = () => {};
  onClient: (pid: string, msg: string) => void = () => {};
  onSnap: (json: string) => void = () => {};
  onEnd: (why: NetError) => void = () => {};
  private ping = 0;

  private constructor(private ws: WebSocket, public code: string, public host: boolean) {}

  /** Opens a room as host (tries new codes if one is taken) or joins one. Resolves once welcomed. */
  static async open(host: boolean, name: string, code?: string, max = 4): Promise<Net> {
    for (let tries = 0; tries < 5; tries++) {
      const c = host ? newCode() : code!.toUpperCase();
      try { return await Net.connect(host, name, c, max); }
      catch (e) { if (!(host && e === 'taken')) throw e; }
    }
    throw 'taken';
  }

  private static connect(host: boolean, name: string, code: string, max: number): Promise<Net> {
    return new Promise((resolve, reject) => {
      const url = `${server()}/room/${code}?role=${host ? 'host' : 'join'}&name=${encodeURIComponent(name)}${host ? `&max=${max}` : ''}`;
      let ws: WebSocket;
      try { ws = new WebSocket(url); } catch { reject('offline'); return; }
      const net = new Net(ws, code, host);
      let welcomed = false;
      ws.onmessage = (e) => {
        const m = String(e.data), t = m[0];
        if (t === 'W') { welcomed = true; net.pid = JSON.parse(m.slice(1)).pid; net.start(); resolve(net); }
        else if (t === 'E') { const why = m.slice(1) as NetError; if (welcomed) net.end(why); else reject(why); }
        else if (t === 'S') net.onSnap(m.slice(1));
        else if (t === 'C') { const i = m.indexOf('|'); net.onClient(m.slice(1, i), m.slice(i + 1)); }
        else if (t === 'J') { const j = JSON.parse(m.slice(1)); net.onJoin(j.pid, j.name); }
        else if (t === 'L') net.onLeave(m.slice(1));
      };
      ws.onclose = () => { if (welcomed) net.end('offline'); else reject('offline'); };
      ws.onerror = () => { /* onclose follows */ };
    });
  }

  private ended = false;
  private end(why: NetError) {
    if (this.ended) return;
    this.ended = true;
    clearInterval(this.ping);
    try { this.ws.close(); } catch { /* */ }
    this.onEnd(why);
  }
  private start() { this.ping = window.setInterval(() => this.raw('ping'), 20000); }

  raw(s: string) { if (this.ws.readyState === WebSocket.OPEN) this.ws.send(s); }
  close() { this.ended = true; clearInterval(this.ping); this.ws.close(); }
}

function server() {
  const p = new URLSearchParams(location.search).get('server');
  if (p) return p;
  if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') return 'ws://localhost:8787';
  return SERVER_URL;
}
