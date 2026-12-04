// Fahrten-Datei: trägt geschätzte Strecke/Anzahl bei vorhandenen Baustellen ohne Fahrten ein, legt nichts Neues an, überschreibt nichts.
const APP = 'file://' + require('path').resolve(__dirname, '../index.html');
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os');
(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 400, height: 860 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('**/*', r => /^(file|blob):/.test(r.request().url()) ? r.continue() : r.abort());
  const assert = (ok, msg) => { console.log((ok ? 'ok   ' : 'FALSCH ') + msg); if (!ok) process.exitCode = 1; };
  const tmp = fs.mkdtempSync(os.tmpdir() + '/fk'); const y = new Date().getFullYear();
  await page.goto(APP); await page.waitForSelector('#backupInfo', { state: 'attached' });
  await page.evaluate(y => localStorage.setItem('belegbuch:auftraege', JSON.stringify([
    { id: 'a1', kind: 'kunde', title: 'Kaatz Varbelvitz', party: 'Siccum', amount: 2000, status: 'Offen', date: y + '-08-06' },
    { id: 'a2', kind: 'kunde', title: 'Weidenring', party: 'X', amount: 1, status: 'Offen', date: y + '-09-01', siteKm: 3.7, visits: 4 }])), y);
  await page.reload(); await page.waitForSelector('#backupInfo', { state: 'attached' });
  const row = (id, km, v) => ({ id, title: id, siteKm: km, visits: v, kmNote: 'Schätzung Test', nurKm: true });
  fs.writeFileSync(tmp + '/f.json', JSON.stringify({ app: 'belegbuch', v: 1, data: { auftraege: [row('a1', 45.6, 7), row('a2', 99, 9), row('a9', 10, 2)] }, files: {} }));
  await page.goto(APP + '#rechnungen'); await page.waitForSelector('#reImport', { state: 'attached' });
  await page.setInputFiles('#reImport', tmp + '/f.json'); await page.waitForFunction(() => /Fahrten/.test(document.querySelector('#reImportMsg').textContent));
  assert(/Fahrten bei 1 Baustelle eingetragen \(geschätzt\)/.test(await page.textContent('#reImportMsg')), 'Meldung: ' + await page.textContent('#reImportMsg'));
  const A = await page.evaluate(() => JSON.parse(localStorage.getItem('belegbuch:auftraege')));
  const a1 = A.find(a => a.id === 'a1'), a2 = A.find(a => a.id === 'a2');
  assert(a1.siteKm === 45.6 && a1.visits === 7 && a1.kmNote === 'Schätzung Test', 'leere Baustelle bekommt Strecke, Anzahl, Hinweis');
  assert(a2.siteKm === 3.7 && a2.visits === 4, 'vorhandene Fahrten bleiben');
  assert(A.length === 2, 'keine neue Baustelle aus der Fahrten-Datei');
  // Diesel in der Nachkalkulation: 638,4 km × 8 l/100 km = 51,07 l × 2,30 € = 117,46 €
  await page.goto(APP); await page.waitForSelector('#backupInfo', { state: 'attached' });
  await page.click('.mtile[data-tab="auftraege"]');
  await page.click('#auftraegeList article:has-text("Kaatz") .vendor'); await page.waitForSelector('#nkSprit');
  const sp = await page.textContent('#nkSprit');
  assert(/51,07 l ≈ 117,46/.test(sp) && /8 l\/100 km/.test(sp), 'Diesel bei der Baustelle: ' + sp);
  assert(/Geschätzt: Schätzung Test/.test(await page.textContent('#kmNote')), 'Formular zeigt „Geschätzt“');
  // zweite Datei: Dieselpreis je Baustelle nachtragen (Fahrten bleiben)
  fs.writeFileSync(tmp + '/d.json', JSON.stringify({ app: 'belegbuch', v: 1, data: { auftraege: [{ id: 'a1', nurKm: true, siteKm: 1, visits: 1, diesel: 2.16, dieselNote: 'ADAC Juli/August' }] }, files: {} }));
  await page.click('[data-act="cancel"]').catch(() => {});
  await page.goto(APP + '#rechnungen'); await page.waitForSelector('#reImport', { state: 'attached' });
  await page.setInputFiles('#reImport', tmp + '/d.json'); await page.waitForFunction(() => /Dieselpreis bei 1 Baustelle/.test(document.querySelector('#reImportMsg').textContent));
  const b1 = await page.evaluate(() => JSON.parse(localStorage.getItem('belegbuch:auftraege')).find(a => a.id === 'a1'));
  assert(b1.diesel === 2.16 && b1.siteKm === 45.6 && b1.visits === 7, 'Dieselpreis nachgetragen, Fahrten unverändert');
  await page.goto(APP); await page.waitForSelector('#backupInfo', { state: 'attached' });
  await page.click('.mtile[data-tab="auftraege"]'); await page.click('#auftraegeList article:has-text("Kaatz") .vendor'); await page.waitForSelector('#nkSprit');
  const sp2 = await page.textContent('#nkSprit');
  assert(/51,07 l ≈ 110,31/.test(sp2) && /2,16\s€ je l, Preis der Baustelle/.test(sp2) && await page.inputValue('#f-sdiesel') === '2,16', 'Diesel zum Preis der Baustelle: ' + sp2);
  console.log('Fehler:', errs.join('|') || 'keine'); await b.close();
})();
