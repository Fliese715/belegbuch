// Freistellungsbescheinigung § 48b: in den Einstellungen hinterlegen; geht beim Senden an neue Geschäftskunden mit,
// nicht an Privatkunden und nicht an Kunden mit gestellter Rechnung; danach gilt der Kunde als versorgt; Ablauf-Hinweis.
const APP = 'file://' + require('path').resolve(__dirname, '../index.html');
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 400, height: 860 } }); const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('**/*', r => /^(file|blob):/.test(r.request().url()) ? r.continue() : r.abort());
  await page.addInitScript(() => {
    window.jspdf = { jsPDF: function () { let pages = 1; const self = new Proxy({}, { get: (t, k) => {
      if (k === 'splitTextToSize') return (s) => String(s).split('\n'); if (k === 'getNumberOfPages') return () => pages;
      if (k === 'addPage') return () => { pages++; return self; }; if (k === 'output') return () => new Blob(['%PDF-attrappe'], { type: 'application/pdf' });
      return () => self; } }); return self; } };
    window.open = () => ({});
    window.__shared = null; navigator.canShare = () => true; navigator.share = async (d) => { window.__shared = d.files.map(f => f.name); };
  });
  const assert = (ok, msg) => { console.log((ok ? 'ok   ' : 'FALSCH ') + msg); if (!ok) process.exitCode = 1; };
  const Y = new Date().getFullYear();
  await page.goto(APP); await page.waitForSelector('.mtile');
  await page.evaluate((Y) => {
    localStorage.setItem('belegbuch:auftraege', JSON.stringify([{ id: 'b1', kind: 'kunde', title: 'Neubau', party: 'Neu Bau GmbH', ckind: 'firma', status: 'Anfrage', _t: 1 }]));
    const G = (id, nr, name, ck) => ({ id, auftragId: 'b1', nr, name, email: 'x@test.de', title: 'Fliesen', date: Y + '-11-20', status: 'Entwurf', ckind: ck, vat: 0, rc: ck === 'firma', positions: [{ text: 'Fliesen', qty: 1, unit: 'psch', price: 100 }], _t: 1 });
    localStorage.setItem('belegbuch:angebote', JSON.stringify([G('g1', 'A-1', 'Neu Bau GmbH', 'firma'), G('g2', 'A-2', 'Siccum Trocknungs GmbH', 'firma'), G('g3', 'A-3', 'Petra Meier', 'privat')]));
    localStorage.setItem('belegbuch:rechnungen', JSON.stringify([{ id: 'r1', auftragId: 'b1', nr: '02. ' + Y, name: 'Siccum Trocknungs GmbH', ckind: 'firma', status: 'Bezahlt', date: Y + '-03-20', positions: [], _t: 1 }]));
  }, Y);
  await page.reload(); await page.waitForSelector('.mtile');
  // Einstellungen: Bescheinigung hinterlegen
  const tmp = fs.mkdtempSync(os.tmpdir() + '/fb'); fs.writeFileSync(tmp + '/fb.jpg', Buffer.from('/9j/4AAQSkZJRgABAQ', 'base64'));
  await page.click('.mtile[data-act="settings"]'); await page.waitForSelector('#s-fb48');
  await page.fill('#s-fb48until', (Y + 1) + '-08-11'); await page.setInputFiles('#s-fb48', tmp + '/fb.jpg');
  await page.waitForFunction(() => /Hinterlegt, gültig bis/.test(document.querySelector('#fb48Box').textContent));
  assert(await page.isVisible('[data-act="fb48-view"]'), 'Bescheinigung hinterlegt, gültig bis, „ansehen“');
  await page.click('[data-act="cancel"]');
  const view = async nr => { await page.goto(APP + '#angebote'); await page.click(`#angeboteList article:has-text("${nr}") [data-act="ang-view"]`); await page.waitForSelector('#viewer:not([hidden])'); };
  await view('A-2'); assert(await page.isHidden('#viewerFb'), 'Kunde mit gestellter Rechnung: keine Bescheinigung'); await page.click('[data-act="viewer-close"]');
  await view('A-3'); assert(await page.isHidden('#viewerFb'), 'Privatkunde: keine Bescheinigung'); await page.click('[data-act="viewer-close"]');
  await view('A-1'); await page.waitForSelector('#viewerFb:not([hidden])', { timeout: 5000 }).catch(() => {}); assert(await page.isVisible('#viewerFb') && await page.isChecked('#fbWith'), 'neuer Geschäftskunde: „Freistellungsbescheinigung mitschicken“ angehakt');
  await page.click('#viewerSend'); await page.waitForTimeout(400);
  const sh = await page.evaluate(() => window.__shared);
  assert(sh && sh.length === 2 && /^Freistellungsbescheinigung-48b\.jpg$/.test(sh[1]), 'Senden: Angebot + Bescheinigung: ' + JSON.stringify(sh));
  await page.evaluate(() => { const a = JSON.parse(localStorage.getItem('belegbuch:angebote')); a.push(Object.assign({}, a[0], { id: 'g4', nr: 'A-4', status: 'Entwurf' })); localStorage.setItem('belegbuch:angebote', JSON.stringify(a)); });
  await page.reload(); await view('A-4');
  assert(await page.isHidden('#viewerFb'), 'danach hat der Kunde sie: beim nächsten Mal nicht mehr');
  await page.evaluate((Y) => { const s = JSON.parse(localStorage.getItem('belegbuch:settings')); s.find(x => x.id === 'freistellung').until = Y + '-' + String(new Date().getMonth() + 1).padStart(2, '0') + '-28'; localStorage.setItem('belegbuch:settings', JSON.stringify(s)); }, Y);
  await page.goto(APP + '#erledigen'); await page.reload(); await page.waitForTimeout(300);
  assert(/ÄUSSERST WICHTIG:.*Freistellungsbescheinigung § 48b (läuft ab|abgelaufen)/.test(await page.textContent('#todo')), 'kurz vor Ablauf: Hinweis in „Termine & Erledigen“');
  console.log('Fehler:', errs.join('|') || 'keine'); await b.close();
})();
