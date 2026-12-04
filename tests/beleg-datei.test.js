// „Beleg-Datei von Claude laden“ in Kosten & Fahrten: nur Belege + Foto übernehmen, farbig markiert „bitte prüfen“, nach Speichern geprüft; kein Doppel.
const APP = 'file://' + require('path').resolve(__dirname, '../index.html');
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os');
(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 400, height: 860 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('**/*', r => /^(file|blob):/.test(r.request().url()) ? r.continue() : r.abort());
  const assert = (ok, msg) => { console.log((ok ? 'ok   ' : 'FALSCH ') + msg); if (!ok) process.exitCode = 1; };
  const tmp = fs.mkdtempSync(os.tmpdir() + '/bd');
  const jpg = Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AN//Z', 'base64');
  fs.writeFileSync(tmp + '/ffh-beleg.json', JSON.stringify({ app: 'belegbuch', v: 1, data: { belege: [{ id: 'stark1', date: '2026-11-30', vendor: 'STARK Deutschland', gross: 7.52, vat: 19, cat: 'Material', pay: 'Karte', note: 'Barrechnung 7201063380', photoId: 'f1', photoKind: 'img', _t: 1 }],
    auftraege: [{ id: 'x', kind: 'kunde', title: 'Darf nicht kommen', _t: 1 }] }, files: { f1: { type: 'image/jpeg', name: 'stark.jpg', b64: jpg.toString('base64') } } }));
  await page.goto(APP + '#belege'); await page.waitForSelector('#belegImport', { state: 'attached' });
  assert(await page.$('#belegImport'), 'Ladefeld für Belege vorhanden (Knopf „Datei von Claude laden“ in Datensicherung/Start)');
  await page.setInputFiles('#belegImport', tmp + '/ffh-beleg.json'); await page.waitForFunction(() => /Geladen/.test(document.querySelector('#belegImportMsg').textContent));
  assert(/Geladen: STARK Deutschland vom 30\.11\.2026 über 7,52/.test(await page.textContent('#belegImportMsg')), 'Meldung nennt den Beleg: ' + await page.textContent('#belegImportMsg'));
  assert(await page.isVisible('#belegeList .row.geladen .badge.info') && /prüfen/.test(await page.textContent('#belegeList .row.geladen')), 'Beleg farbig markiert „Geladen am … · bitte prüfen“');
  assert(await page.isVisible('#belegeList .row.geladen img.thumb'), 'Foto hängt am Beleg');
  assert(await page.evaluate(() => !(JSON.parse(localStorage.getItem('belegbuch:auftraege') || '[]')).some(a => a.id === 'x')), 'andere Daten der Datei werden nicht übernommen');
  await page.setInputFiles('#belegImport', tmp + '/ffh-beleg.json'); await page.waitForFunction(() => /Schon vorhanden/.test(document.querySelector('#belegImportMsg').textContent));
  assert(await page.$$eval('#belegeList .row', r => r.length) === 1, 'zweimal laden: kein doppelter Beleg');
  await page.goto(APP + '#erledigen'); await page.waitForTimeout(300);
  assert(/Geladener Beleg .* mit Foto vergleichen/.test(await page.textContent('#v-erledigen')) && await page.$('#todo [data-act="beleg-ok"]'), '„Termine & Erledigen“ erinnert ans Prüfen, mit Haken „geprüft“');
  await page.goto(APP + '#belege'); await page.click('#belegeList .row .main'); await page.waitForSelector('.geladen-note');
  await page.click('[data-act="ok-save"]'); await page.waitForTimeout(300);
  assert(!(await page.$('#belegeList .row.geladen')), 'nach dem Speichern ist der Beleg geprüft (keine Markierung)');
  // besseres Foto nachreichen: ersetzt nur das alte Foto aus dem Chat
  const F = JSON.parse(fs.readFileSync(tmp + '/ffh-beleg.json', 'utf8')); const r0 = F.data.belege[0], old = r0.photoId;
  r0.altFoto = old; r0.photoId = old + 'b'; F.files[old + 'b'] = F.files[old]; delete F.files[old]; fs.writeFileSync(tmp + '/ffh-beleg2.json', JSON.stringify(F));
  await page.setInputFiles('#belegImport', tmp + '/ffh-beleg2.json'); await page.waitForFunction(() => /Geändert/.test(document.querySelector('#belegImportMsg').textContent));
  assert(await page.evaluate(id => JSON.parse(localStorage.getItem('belegbuch:belege'))[0].photoId === id, old + 'b') && await page.$$eval('#belegeList .row', r => r.length) === 1, 'neues Foto am selben Beleg, nichts doppelt');
  // Zahlungsdatum nachtragen (nur wenn noch leer)
  const Z = { app: 'belegbuch', v: 1, data: { belege: [{ id: r0.id, aendern: { paidAt: '2026-10-11' }, wenn: { paidAt: '' } }] }, files: {} }; fs.writeFileSync(tmp + '/z.json', JSON.stringify(Z));
  await page.setInputFiles('#belegImport', tmp + '/z.json'); await page.waitForTimeout(500);
  assert(await page.evaluate(() => JSON.parse(localStorage.getItem('belegbuch:belege'))[0].paidAt === '2026-10-11'), 'Zahlungsdatum per Datei nachgetragen');
  console.log('Fehler:', errs.join('|') || 'keine'); await b.close();
})();
