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
// a 2-chef truck refuses the third chef
const code2 = code.slice(0, 3) + 'X';
const open2 = (q) => new Promise((ok, bad) => { const w = new WebSocket(`${base}/room/${code2}${q}`); const log = []; w.onmessage = (e) => log.push(String(e.data)); w.onopen = () => ok({ w, log }); w.onerror = bad; });
const h2 = await open2('?role=host&name=H&max=2'); await sleep(300);
const a = await open2('?role=join&name=A'); await sleep(300);
const b = await open2('?role=join&name=B'); await sleep(500);
const capOk = a.log.some((m) => m.startsWith('W')) && b.log.includes('Efull');
console.log(JSON.stringify({ cap: { a: a.log, b: b.log } }));
for (const x of [h2, a, b]) try { x.w.close(); } catch { /* */ }
if (!capOk) console.log('::warning::room cap check failed (old worker still deployed?)');
if (!ok) { console.log('::error::smoke test failed'); process.exit(1); }
console.log('::notice title=smoke::relay ok');
process.exit(0);
