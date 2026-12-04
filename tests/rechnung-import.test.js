// „Rechnungs-Datei von Claude laden“: frühere Rechnungen mit Original-PDF übernehmen, Nummernkreis „NN. JJJJ“ fortführen, kein Doppel.
const APP = 'file://' + require('path').resolve(__dirname, '../index.html');
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os');
(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 400, height: 860 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('**/*', r => /^(file|blob):/.test(r.request().url()) ? r.continue() : r.abort());
  const assert = (ok, msg) => { console.log((ok ? 'ok   ' : 'FALSCH ') + msg); if (!ok) process.exitCode = 1; };
  const tmp = fs.mkdtempSync(os.tmpdir() + '/ri'); const y = new Date().getFullYear();
  const R = (id, nr, st) => ({ id, auftragId: 'a1', nr, date: y + '-03-20', due: y + '-04-03', name: 'Siccum Trocknungs GmbH', address: 'Hundehäger Weg 2, 18236 Kröpelin', ckind: 'firma', rc: true, vat: 0, discount: 0,
    positions: [{ art: 'lohn', text: 'Fliesenarbeiten laut Bestellung', unit: 'psch', qty: 1, price: 800 }], status: st, issuedAt: y + '-03-20', origPdf: 'o1', type: 'rechnung' });
  fs.writeFileSync(tmp + '/re.json', JSON.stringify({ app: 'belegbuch', v: 1, data: {
    kunden: [{ id: 'k1', name: 'Siccum Trocknungs GmbH', address: 'Hundehäger Weg 2, 18236 Kröpelin', ckind: 'firma' }],
    auftraege: [{ id: 'a1', kind: 'kunde', title: 'Weltzin Mesekenhagen', party: 'Siccum Trocknungs GmbH', status: 'Bezahlt' }],
    rechnungen: [R('r1', '02. ' + y, 'Bezahlt'), R('r2', '15. ' + y, 'Gestellt')], belege: [{ id: 'x', vendor: 'nicht übernehmen' }] },
    files: { o1: { type: 'application/pdf', name: 'Rechnung 02.pdf', b64: Buffer.from('%PDF-1.4 Test').toString('base64') } } }));
  await page.goto(APP + '#rechnungen'); await page.waitForSelector('#reImport', { state: 'attached' });
  await page.setInputFiles('#reImport', tmp + '/re.json'); await page.waitForFunction(() => /übernommen/.test(document.querySelector('#reImportMsg').textContent));
  const m = await page.textContent('#reImportMsg');
  assert(/^2 Rechnungen übernommen, 1 Baustelle angelegt, 1 Kunde angelegt\. Nächste Rechnungsnummer: 16\. \d{4}\.$/.test(m), 'Meldung mit nächster Nummer im eigenen Format: ' + m);
  assert(await page.$$eval('#rechnungenList article', e => e.length) === 2 && await page.evaluate(() => !localStorage.getItem('belegbuch:belege') || !/nicht übernehmen/.test(localStorage.getItem('belegbuch:belege'))), 'nur Rechnungen, Baustellen, Kunden – keine Belege');
  await page.setInputFiles('#reImport', tmp + '/re.json'); await page.waitForFunction(() => /schon da/.test(document.querySelector('#reImportMsg').textContent));
  assert(await page.$$eval('#rechnungenList article', e => e.length) === 2, 'zweimal laden: keine Doppel');
  await page.click('#rechnungenList article >> nth=1', { position: { x: 30, y: 14 } }); await page.waitForSelector('#sheet:not([hidden])');
  assert(/aus dem Original übernommen/.test(await page.textContent('#sheet')), 'Rechnung zeigt Hinweis aufs Original');
  await page.click('[data-act="cancel"]').catch(() => {});
  // erneut laden mit geändertem Zahlungsstand: 02 doch nicht bezahlt → wird aktualisiert
  const o = JSON.parse(fs.readFileSync(tmp + '/re.json')); o.data.rechnungen.forEach(r => { r.importiert = 'x'; }); fs.writeFileSync(tmp + '/re2.json', JSON.stringify(o));
  await page.evaluate(() => { const r = JSON.parse(localStorage.getItem('belegbuch:rechnungen')); r.forEach(x => x.importiert = 'x'); r[0].paidAt = '2026-04-03'; localStorage.setItem('belegbuch:rechnungen', JSON.stringify(r)); });
  await page.reload(); o.data.rechnungen[0].status = 'Gestellt'; fs.writeFileSync(tmp + '/re2.json', JSON.stringify(o));
  await page.setInputFiles('#reImport', tmp + '/re2.json'); await page.waitForFunction(() => /aktualisiert/.test(document.querySelector('#reImportMsg').textContent));
  assert(await page.evaluate(() => JSON.parse(localStorage.getItem('belegbuch:rechnungen')).find(x => x.id === 'r1').status) === 'Gestellt', 'neuer Zahlungsstand einer übernommenen Rechnung wird aktualisiert');
  await page.click('#rechnungenList article:has-text("02. ")', { position: { x: 30, y: 14 } }); await page.waitForSelector('[data-act="re-paid"]'); await page.click('[data-act="re-paid"]'); await page.waitForSelector('[data-act="re-unpaid"]');
  await page.click('[data-act="re-unpaid"]'); await page.waitForTimeout(300);
  assert(await page.evaluate(() => { const x = JSON.parse(localStorage.getItem('belegbuch:rechnungen')).find(x => x.id === 'r1'); return x.status === 'Gestellt' && !x.paidAt; }), '„Doch nicht bezahlt“ nimmt die Zahlung zurück');
  console.log('Fehler:', errs.join('|') || 'keine'); await b.close();
})();
