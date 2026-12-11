// Baustellen-Datei von Claude: legt Baustelle mit Notiz und Bestellungs-PDF an, nichts doppelt.
const APP = 'file://' + require('path').resolve(__dirname, '../index.html');
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os');
(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 400, height: 860 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('**/*', r => /^(file|blob):/.test(r.request().url()) ? r.continue() : r.abort());
  const assert = (ok, msg) => { console.log((ok ? 'ok   ' : 'FALSCH ') + msg); if (!ok) process.exitCode = 1; };
  const tmp = fs.mkdtempSync(os.tmpdir() + '/bd'); const y = new Date().getFullYear();
  fs.writeFileSync(tmp + '/b.json', JSON.stringify({ app: 'belegbuch', v: 1, data: {
    auftraege: [{ id: 'aM', kind: 'kunde', title: 'Meinke Richtenberg', party: 'Siccum', status: 'Beauftragt', amount: 2200, date: y + '-09-14', site: 'Bahnhofstr. 29, 18461 Richtenberg', siteKm: 18.8, visits: 6 }],
    notizen: [{ id: 'nM', text: 'Aufgaben laut Bestellung\n- 11 m² verlegen', date: y + '-12-03', auftragId: 'aM', refColl: '', refId: '' }],
    dokumente: [{ id: 'dM', name: 'Bestellung 26607729.pdf', date: y + '-09-14', note: '', fileId: 'fB', auftragId: 'aM' }] },
    files: { fB: { type: 'application/pdf', name: 'Bestellung.pdf', b64: Buffer.from('%PDF-1.4 Test').toString('base64') } } }));
  await page.goto(APP + '#rechnungen'); await page.waitForSelector('#reImport', { state: 'attached' });
  await page.setInputFiles('#reImport', tmp + '/b.json'); await page.waitForFunction(() => /angelegt/.test(document.querySelector('#reImportMsg').textContent));
  const m = await page.textContent('#reImportMsg');
  assert(/^Übernommen, 1 Baustelle angelegt, 1 PDF abgelegt, 1 Notiz angelegt\.$/.test(m), 'Meldung: ' + m);
  await page.setInputFiles('#reImport', tmp + '/b.json'); await page.waitForTimeout(500);
  const cnt = await page.evaluate(() => ['auftraege', 'notizen', 'dokumente'].map(c => JSON.parse(localStorage.getItem('belegbuch:' + c) || '[]').length).join(','));
  assert(cnt === '1,1,1', 'zweimal laden: nichts doppelt (' + cnt + ')');
  const has = await page.evaluate(() => new Promise(r => { const q = indexedDB.open('belegbuch-sicherung', 2); q.onsuccess = () => { try { const db = q.result, st = db.transaction('files').objectStore('files'); const g = st.get('fB'); g.onsuccess = () => r(!!g.result); g.onerror = () => r(false); } catch (e) { r('err ' + e.message); } }; q.onerror = () => r(false); }));
  assert(has === true, 'PDF der Bestellung gespeichert: ' + has);
  await page.goto(APP); await page.waitForSelector('#backupInfo', { state: 'attached' });
  await page.click('.mtile[data-tab="auftraege"]'); await page.click('#auftraegeList article:has-text("Meinke") .vendor'); await page.waitForSelector('#noteBox');
  assert(/11 m² verlegen/.test(await page.textContent('#noteBox')), 'Notiz erscheint in der Baustelle');
  // zweite Fassung: Materialliste nachtragen, unveränderte Notiz ersetzen
  const o = JSON.parse(fs.readFileSync(tmp + '/b.json')); o.data.auftraege[0].material = [{ t: 'Dichtband', q: '14,70', u: 'm', n: '', ok: false }];
  o.data.notizen[0].alterText = o.data.notizen[0].text; o.data.notizen[0].text = 'Aufgaben neu'; fs.writeFileSync(tmp + '/b2.json', JSON.stringify(o));
  await page.goto(APP + '#rechnungen'); await page.waitForSelector('#reImport', { state: 'attached' });
  await page.setInputFiles('#reImport', tmp + '/b2.json'); await page.waitForFunction(() => /Materialliste/.test(document.querySelector('#reImportMsg').textContent));
  const m2 = await page.textContent('#reImportMsg');
  assert(/Materialliste bei 1 Baustelle eingetragen, 1 Notiz aktualisiert/.test(m2), 'Meldung 2: ' + m2);
  assert(await page.evaluate(() => JSON.parse(localStorage.getItem('belegbuch:auftraege'))[0].material[0].t === 'Dichtband' && JSON.parse(localStorage.getItem('belegbuch:notizen'))[0].text === 'Aufgaben neu'), 'Material und Notiz übernommen');
  // dritte Fassung: Änderung (Wedi raus, Preis 1.900) nur wenn lokal noch alter Wert
  const o3 = JSON.parse(fs.readFileSync(tmp + '/b2.json')); const r3 = o3.data.auftraege[0];
  r3.aendern = { amount: 1900 }; r3.wenn = { amount: 2200 }; r3.materialOhne = ['Dichtband']; r3.materialDazu = [{ t: 'Fliesenkleber', q: '2', u: '×', n: '25 kg Sack', ok: false }];
  await page.evaluate(() => { const A = JSON.parse(localStorage.getItem('belegbuch:auftraege')); A[0].material[0].ok = true; A[0].material.push({ t: 'Silikon', q: '1', u: '×', n: '', ok: true }); localStorage.setItem('belegbuch:auftraege', JSON.stringify(A)); });
  fs.writeFileSync(tmp + '/b3.json', JSON.stringify(o3));
  await page.reload(); await page.waitForSelector('#reImport', { state: 'attached' });
  await page.setInputFiles('#reImport', tmp + '/b3.json'); await page.waitForFunction(() => /geändert/.test(document.querySelector('#reImportMsg').textContent));
  const a3 = await page.evaluate(() => JSON.parse(localStorage.getItem('belegbuch:auftraege'))[0]);
  assert(a3.amount === 1900 && a3.material.map(m => m.t + (m.ok ? '✓' : '')).join(',') === 'Silikon✓,Fliesenkleber' && !a3.aendern, 'Änderung: Preis, Material raus/dazu, Abgehaktes bleibt: ' + JSON.stringify(a3.material));
  await page.setInputFiles('#reImport', tmp + '/b3.json'); await page.waitForTimeout(400);
  assert((await page.evaluate(() => JSON.parse(localStorage.getItem('belegbuch:auftraege'))[0].material.length)) === 2, 'nochmal laden: nichts doppelt');
  // Baustellenfotos per Datei anhängen; Vorschau auf der Karte, nichts doppelt
  const JPG = '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=';
  const F4 = { app: 'belegbuch', v: 1, data: { auftraege: [{ id: 'aM', nurKm: true, fotosDazu: [{ id: 'fp1', kind: 'vorher', note: 'Bad vorher', date: '2026-12-11' }] }] }, files: { fp1: { type: 'image/jpeg', name: 'p1.jpg', b64: JPG } } };
  fs.writeFileSync(tmp + '/f4.json', JSON.stringify(F4));
  await page.setInputFiles('#reImport', tmp + '/f4.json'); await page.waitForFunction(() => /Baustellenfoto angehängt/.test(document.querySelector('#reImportMsg').textContent));
  await page.setInputFiles('#reImport', tmp + '/f4.json'); await page.waitForTimeout(500);
  assert((await page.evaluate(() => JSON.parse(localStorage.getItem('belegbuch:auftraege'))[0].photos.length)) === 1, 'Foto angehängt, zweimal laden: nicht doppelt');
  await page.goto(APP); await page.reload(); await page.waitForSelector('.mtile'); await page.click('.mtile[data-tab="auftraege"]');
  assert((await page.$$('#auftraegeList .pthumb')).length === 1, 'Vorschaubild auf der Karte der Baustelle');
  console.log('Fehler:', errs.join('|') || 'keine'); await b.close();
})();
