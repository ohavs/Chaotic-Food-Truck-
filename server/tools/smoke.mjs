// Live check of the deployed room relay: node tools/smoke.mjs wss://host
const base = process.argv[2];
const code = 'Z' + Math.random().toString(36).slice(2, 5).toUpperCase().replace(/[^A-Z0-9]/g, 'Q');
const open = (q) => new Promise((ok, bad) => { const w = new WebSocket(`${base}/room/${code}${q}`); const log = []; w.onmessage = (e) => log.push(String(e.data)); w.onopen = () => ok({ w, log }); w.onerror = bad; });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
const h = await open('?role=host&name=H'); await sleep(400);
const c = await open('?role=join&name=C'); await sleep(400);
c.w.send('P[1,2]'); h.w.send('S{"x":1}'); await sleep(600);
const ok = h.log.some((m) => m.startsWith('J')) && h.log.includes('Cp2|P[1,2]') && c.log.includes('S{"x":1}');
console.log(JSON.stringify({ host: h.log, client: c.log, ms: Date.now() - t0 }));
h.w.close(); c.w.close();
if (!ok) { console.log('::error::smoke test failed'); process.exit(1); }
console.log('::notice title=smoke::relay ok');
process.exit(0);
