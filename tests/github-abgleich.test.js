// Automatischer Abgleich über ein privates GitHub-Repo: zwei Geräte, GitHub-API im Test nachgebaut.
// Verbinden legt das Repo an; Änderungen kommen auf dem anderen Gerät an; Dateien wandern mit;
// von Claude in „eingang/“ abgelegte Rechnungen/Belege werden übernommen und dort gelöscht.
const APP = 'file://' + require('path').resolve(__dirname, '../index.html');
const { chromium } = require('playwright');
const crypto = require('crypto');
const repo = new Map(); let created = false;
const sha = t => crypto.createHash('sha1').update(t).digest('hex');
const put = (p, t) => repo.set(p, { text: t, sha: sha(t + Math.random()) });
async function gh(route) {
  const req = route.request(), u = new URL(req.url()), m = req.method(), path = decodeURIComponent(u.pathname);
  const json = (s, o) => route.fulfill({ status: s, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(o) });
  if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' } });
  if (path === '/user') return json(200, { login: 'Fliese715' });
  if (path === '/repos/Fliese715/ffh-daten') return created ? json(200, { private: true }) : json(404, {});
  if (path === '/user/repos' && m === 'POST') { created = true; put('README.md', '# ffh-daten'); return json(201, {}); }
  const mm = /^\/repos\/Fliese715\/ffh-daten\/contents\/?(.*)$/.exec(path); if (!mm) return json(404, {});
  const p = mm[1];
  if (m === 'GET') {
    if (repo.has(p)) { const f = repo.get(p); return /raw/.test(req.headers()['accept'] || '') ? route.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: f.text }) : json(200, { sha: f.sha, content: Buffer.from(f.text).toString('base64') }); }
    const pre = p ? p + '/' : '', items = [...repo.keys()].filter(k => k.startsWith(pre) && !k.slice(pre.length).includes('/')).map(k => ({ name: k.slice(pre.length), path: k, sha: repo.get(k).sha, type: 'file' }));
    const dirs = new Set([...repo.keys()].filter(k => k.startsWith(pre) && k.slice(pre.length).includes('/')).map(k => k.slice(pre.length).split('/')[0]));
    if (!items.length && !dirs.size) return json(404, {});
    return json(200, items.concat([...dirs].map(d => ({ name: d, path: pre + d, type: 'dir' }))));
  }
  const body = JSON.parse(req.postData() || '{}');
  if (m === 'PUT') { const ex = repo.get(p); if (ex && body.sha !== ex.sha) return json(409, {}); if (!ex && body.sha) return json(422, {}); put(p, Buffer.from(body.content, 'base64').toString()); return json(200, { content: { sha: repo.get(p).sha } }); }
  if (m === 'DELETE') { repo.delete(p); return json(200, {}); }
  return json(400, {});
}
async function dev(b, seed) {
  const ctx = await b.newContext({ viewport: { width: 400, height: 860 } }); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.route('**/*', r => { const u = r.request().url(); if (u.startsWith('https://api.github.com/')) return gh(r); return /^(file|blob):/.test(u) ? r.continue() : r.abort(); });
  if (seed) await p.addInitScript(s => { if (!localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1'); for (const k in s) localStorage.setItem('belegbuch:' + k, JSON.stringify(s[k])); } }, seed);
  await p.goto(APP + '#sicherung'); await p.waitForSelector('#ghToken', { state: 'attached' }); return p;
}
const ven = p => p.evaluate(() => (JSON.parse(localStorage.getItem('belegbuch:belege') || '[]')).map(b => b.vendor).sort().join(','));
const synced = p => p.waitForFunction(() => /Letzter Abgleich: \d/.test(document.querySelector('#ghInfo').textContent) && !/Gleicht/.test(document.querySelector('#mode').textContent), null, { timeout: 15000 });
(async () => {
  const b = await chromium.launch(); const assert = (ok, msg) => { console.log((ok ? 'ok   ' : 'FALSCH ') + msg); if (!ok) process.exitCode = 1; };
  const A = await dev(b, { belege: [{ id: 'x1', date: '2026-11-10', vendor: 'Würth', gross: 10, vat: 19, cat: 'Material', pay: 'Bar', _t: 1 }] });
  await A.fill('#ghToken', 'ghp_test'); await A.click('[data-act="gh-connect"]'); await synced(A);
  assert(created && repo.has('daten.json') && /Verbunden mit Fliese715\/ffh-daten/.test(await A.textContent('#ghInfo')), 'Gerät A: verbunden, privates Repo angelegt, daten.json geschrieben');
  assert(/Automatischer Abgleich über GitHub/.test(await A.textContent('#mode')), 'Kopfzeile zeigt automatischen Abgleich');
  const B = await dev(b, null);
  await B.fill('#ghToken', 'ghp_test'); await B.click('[data-act="gh-connect"]'); await synced(B);
  assert(await ven(B) === 'Würth', 'Gerät B bekommt den Beleg von A');
  // B legt Beleg an → automatischer Abgleich nach kurzer Pause
  await B.click('#backBtn'); await B.click('.mtile[data-tab="belege"]'); await B.click('#fab'); await B.fill('#f-vendor', 'Hornbach'); await B.fill('#f-gross', '12,50'); await B.click('[data-act="save"]');
  await B.waitForFunction(() => true); await new Promise(r => setTimeout(r, 6500));
  await A.click('[data-act="gh-sync"]'); await A.waitForTimeout(500); await synced(A);
  assert(await ven(A) === 'Hornbach,Würth', 'neuer Beleg von B kommt automatisch auf A an');
  // Claude legt Rechnung + Beleg mit Foto in eingang/ ab
  const jpg = '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AN//Z';
  put('eingang/ffh-rechnung-16-2-2026.json', JSON.stringify({ app: 'belegbuch', v: 1, data: { rechnungen: [{ id: 'r162', nr: '16-2. 2026', name: 'Siccum Trocknungs GmbH', ckind: 'firma', rc: true, vat: 0, status: 'Gestellt', date: '2026-12-02', positions: [{ text: 'Abschlag', qty: 1, unit: 'psch', price: 800 }] }] }, files: {} }));
  put('eingang/ffh-beleg-stark.json', JSON.stringify({ app: 'belegbuch', v: 1, data: { belege: [{ id: 'st1', date: '2026-11-30', vendor: 'STARK', gross: 7.52, vat: 19, cat: 'Material', pay: 'Karte', photoId: 'fstark', photoKind: 'img' }] }, files: { fstark: { type: 'image/jpeg', name: 'stark.jpg', b64: jpg } } }));
  await A.click('[data-act="gh-sync"]'); await A.waitForTimeout(800); await synced(A);
  const re = await A.evaluate(() => (JSON.parse(localStorage.getItem('belegbuch:rechnungen') || '[]')).map(r => r.nr).join(','));
  assert(re === '16-2. 2026' && /STARK/.test(await ven(A)) && ![...repo.keys()].some(k => k.startsWith('eingang/')), 'Eingang: Rechnung 16-2 und Beleg übernommen, Eingang geleert');
  assert(repo.has('dateien/fstark.json'), 'Foto des Belegs liegt jetzt auch im Repo');
  await B.goto(APP + '#sicherung'); await B.click('[data-act="gh-sync"]'); await B.waitForTimeout(800); await synced(B);
  await B.goto(APP + '#belege'); await B.waitForTimeout(500);
  assert(/STARK/.test(await ven(B)) && await B.isVisible('#belegeList .row:has-text("STARK") img.thumb'), 'Gerät B: Beleg mit Foto angekommen');
  assert(await B.evaluate(() => (JSON.parse(localStorage.getItem('belegbuch:rechnungen') || '[]')).length) === 1, 'Gerät B: Rechnung 16-2 angekommen');
  console.log('Fehler:', A.errs.concat(B.errs).join('|') || 'keine'); await b.close();
})();
