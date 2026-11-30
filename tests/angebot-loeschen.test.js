// Angebot direkt in der Liste löschen (zweimal tippen); Test-Baustelle („Anfrage“, sonst leer) und Kunde gehen mit, echte bleiben.
const APP = 'file://' + require('path').resolve(__dirname, '../index.html');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 400, height: 860 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('**/*', r => /^(file|blob):/.test(r.request().url()) ? r.continue() : r.abort());
  const assert = (ok, msg) => { console.log((ok ? 'ok   ' : 'FALSCH ') + msg); if (!ok) process.exitCode = 1; };
  await page.goto(APP); await page.waitForSelector('.mtile');
  await page.evaluate(() => {
    localStorage.setItem('belegbuch:auftraege', JSON.stringify([{ id: 't1', kind: 'kunde', title: 'Testbad', party: 'Test Kunde', status: 'Anfrage', _t: 1 },
      { id: 'b2', kind: 'kunde', title: 'Bad Meier', party: 'Meier', status: 'Beauftragt', _t: 1 }]));
    localStorage.setItem('belegbuch:kunden', JSON.stringify([{ id: 'k1', name: 'Test Kunde', _t: 1 }, { id: 'k2', name: 'Meier', _t: 1 }]));
    localStorage.setItem('belegbuch:angebote', JSON.stringify([
      { id: 'g1', auftragId: 't1', nr: 'A-2026-001', name: 'Test Kunde', title: 'Test', date: '2026-11-20', status: 'Entwurf', ckind: 'privat', vat: 19, positions: [], _t: 1 },
      { id: 'g2', auftragId: 'b2', nr: 'A-2026-002', name: 'Meier', title: 'Bad', date: '2026-11-21', status: 'Versendet', ckind: 'privat', vat: 19, positions: [], _t: 1 }]));
  });
  await page.goto(APP + '#angebote'); await page.reload(); await page.waitForSelector('[data-act="ang-listdel"]');
  assert(/^2 Angebote: 1 Entwurf 0,00\s€ · 1 wartet auf Antwort 0,00\s€$/.test((await page.textContent('#angeboteSum')).trim()), 'Kopfzeile nach Status: ' + await page.textContent('#angeboteSum'));
  const btn = '[data-act="ang-listdel"][data-id="g1"]';
  await page.click(btn);
  assert(/Wirklich löschen\? Auch Baustelle „Testbad“ und Kunde „Test Kunde“/.test(await page.textContent(btn)) && await page.isHidden('#sheet'), 'erster Tipp fragt nach und nennt, was mitgeht (öffnet nicht das Angebot)');
  await page.click(btn); await page.waitForTimeout(300);
  const d = await page.evaluate(() => ['angebote', 'auftraege', 'kunden'].map(c => JSON.parse(localStorage.getItem('belegbuch:' + c)).map(x => x.id).join(',')));
  assert(d[0] === 'g2' && d[1] === 'b2' && d[2] === 'k2', 'Test-Angebot, Test-Baustelle und Test-Kunde weg, Meier bleibt: ' + d.join(' | '));
  await page.click('[data-act="ang-listdel"][data-id="g2"]');
  assert(await page.textContent('[data-act="ang-listdel"][data-id="g2"]') === 'Wirklich löschen?', 'bei echter Baustelle (beauftragt) geht nur das Angebot');
  console.log('Fehler:', errs.join('|') || 'keine'); await b.close();
})();
