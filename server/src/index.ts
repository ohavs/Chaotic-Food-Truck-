// Co-op room relay for Chaotic Food Truck. The game is host-authoritative: the host's browser runs the simulation,
// this server only passes messages between the host and up to 3 other players. One Durable Object per room code.
//
// Wire format: plain strings, the first character is the message type (so the relay never has to parse big JSON).
//   server → anyone : W{json pid,code}  welcome          E<reason>  error, then close (taken|nohost|full|hostleft|bad)
//   server → host   : J{json pid,name}  player joined    L<pid>     player left       C<pid>|<msg>  a player's message
//   host   → server : S...  snapshot → relayed as-is to every other player
//   player → server : anything else → relayed to the host as C<pid>|<msg>
//   "ping" → "pong" is answered by the runtime without waking the object.
// The host opens with ?max=N (its truck's crew size, 1-4): the room refuses players past that.

export interface Env { ROOM: DurableObjectNamespace }

const MAX_PLAYERS = 4;
const CODE_RE = /^[A-Z0-9]{4,6}$/;

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const m = url.pathname.match(/^\/room\/([A-Za-z0-9]+)$/);
    if (!m) return new Response('chaotic-food-truck server ok', { headers: { 'access-control-allow-origin': '*' } });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });
    const code = m[1].toUpperCase();
    if (!CODE_RE.test(code)) return new Response('bad code', { status: 400 });
    return env.ROOM.get(env.ROOM.idFromName(code)).fetch(req);
  },
};

interface Tag { pid: string; host: boolean; name: string; max?: number }

export class Room implements DurableObject {
  constructor(private ctx: DurableObjectState, private env: Env) {
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  private all() { return this.ctx.getWebSockets(); }
  private tag(ws: WebSocket) { return ws.deserializeAttachment() as Tag | null; }
  private host() { return this.all().find((w) => this.tag(w)?.host); }

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const code = url.pathname.split('/').pop()!.toUpperCase();
    const wantHost = url.searchParams.get('role') === 'host';
    const name = (url.searchParams.get('name') ?? '').slice(0, 20) || 'שף';
    const [client, server] = Object.values(new WebSocketPair());
    const refuse = (why: string) => {
      server.accept();
      server.send('E' + why);
      server.close(4000, why);
      return new Response(null, { status: 101, webSocket: client });
    };
    const host = this.host();
    if (wantHost && host) return refuse('taken');
    if (!wantHost && !host) return refuse('nohost');
    const used = new Set(this.all().map((w) => this.tag(w)?.pid).filter(Boolean));
    const cap = wantHost ? MAX_PLAYERS : Math.max(1, Math.min(MAX_PLAYERS, this.tag(host!)?.max ?? MAX_PLAYERS));
    if (used.size >= cap) return refuse('full');
    let pid = 'p1';
    for (let i = 1; i <= MAX_PLAYERS; i++) if (!used.has(`p${i}`)) { pid = `p${i}`; break; }
    this.ctx.acceptWebSocket(server);
    const max = Math.max(1, Math.min(MAX_PLAYERS, parseInt(url.searchParams.get('max') ?? '', 10) || MAX_PLAYERS));
    server.serializeAttachment({ pid, host: wantHost, name, ...(wantHost ? { max } : {}) } satisfies Tag);
    server.send('W' + JSON.stringify({ pid, code }));
    if (!wantHost) host!.send('J' + JSON.stringify({ pid, name }));
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, msg: string | ArrayBuffer) {
    if (typeof msg !== 'string') return;
    const me = this.tag(ws);
    if (!me) return;
    if (me.host) {
      if (msg[0] === 'S') for (const w of this.all()) if (w !== ws) try { w.send(msg); } catch { /* closing */ }
      return;
    }
    try { this.host()?.send('C' + me.pid + '|' + msg); } catch { /* host closing */ }
  }

  async webSocketClose(ws: WebSocket) { this.gone(ws); }
  async webSocketError(ws: WebSocket) { this.gone(ws); }

  private gone(ws: WebSocket) {
    const me = this.tag(ws);
    if (!me) return;
    ws.serializeAttachment(null);
    try { ws.close(1000, 'bye'); } catch { /* already closed */ }
    if (me.host) {
      for (const w of this.all()) if (w !== ws) { try { w.send('Ehostleft'); w.close(4001, 'hostleft'); } catch { /* */ } }
    } else {
      try { this.host()?.send('L' + me.pid); } catch { /* */ }
    }
  }
}
