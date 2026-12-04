// Neue Datensicherung: ein Knopf „Datei von Claude laden“ erkennt Belege, Rechnungen/Baustellen und vollständige Sicherungen;
// „Sicherung verschicken“ nutzt das Teilen-Menü (hier nachgebaut); Startseite hat denselben Knopf.
const APP = 'file://' + require('path').resolve(__dirname, '../index.html');
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os');
const assert = (ok, msg) => { console.log((ok ? 'ok   ' : 'FALSCH ') + msg); if (!ok) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 400, height: 860 } }); const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('**/*', r => /^(file|blob):/.test(r.request().url()) ? r.continue() : r.abort());
  await page.addInitScript(() => { window.__shared = []; navigator.canShare = () => true; navigator.share = async d => { window.__shared.push(d.files.map(f => f.name + ':' + f.size).join(',')); }; });
  const tmp = fs.mkdtempSync(os.tmpdir() + '/sk');
  await page.goto(APP); await page.waitForSelector('#backupInfo', { state: 'attached' });
  await page.evaluate(() => { localStorage.setItem('belegbuch:belege', '[]'); localStorage.setItem('belegbuch:auftraege', '[]'); });
  await page.reload(); await page.waitForSelector('.mtile');
  assert(!(await page.$('label.menuload')), 'Startseite ohne extra Lade-Knopf (dafür gibt es die Kachel Datensicherung)');
  // Beleg-Datei über den Start-Knopf
  fs.writeFileSync(tmp + '/b.json', JSON.stringify({ app: 'belegbuch', v: 1, data: { belege: [{ id: 'x1', date: '2026-12-04', vendor: 'STARK', gross: 10, vat: 19, cat: 'Material', pay: 'Karte' }] }, files: {} }));
  await page.setInputFiles('#anyFile', tmp + '/b.json'); await page.waitForFunction(() => /Geladen/.test(document.querySelector('#belegImportMsg').textContent));
  assert(await page.isVisible('#v-sicherung') && await page.isVisible('#belegImportMsg'), 'Beleg erkannt, Meldung in der Datensicherung sichtbar');
  // Baustellen-/Rechnungs-Datei
  fs.writeFileSync(tmp + '/r.json', JSON.stringify({ app: 'belegbuch', v: 1, data: { auftraege: [{ id: 'aM', kind: 'kunde', title: 'Meinke', party: 'Siccum', status: 'Beauftragt', amount: 1900, date: '2026-09-14' }] }, files: {} }));
  await page.setInputFiles('#anyFile', tmp + '/r.json'); await page.waitForFunction(() => /Baustelle angelegt/.test(document.querySelector('#reImportMsg').textContent));
  assert(!(await page.isVisible('#belegImportMsg')), 'Baustellen-Datei erkannt, alte Meldung weg');
  // Lösch-Vorschlag von Claude: erst nach „Entfernen“
  fs.writeFileSync(tmp + '/l.json', JSON.stringify({ app: 'belegbuch', v: 1, data: {}, files: {}, loeschen: [{ coll: 'auftraege', id: 'aM', grund: 'doppelt' }] }));
  await page.setInputFiles('#anyFile', tmp + '/l.json'); await page.waitForSelector('#syncDel');
  assert(/Claude schlägt vor, diesen Eintrag zu löschen \(doppelt\)/.test(await page.textContent('#syncAsk')), 'Lösch-Vorschlag wird angezeigt');
  await page.click('#syncKeep'); await page.waitForFunction(() => /Löschen abgelehnt/.test(document.querySelector('#reImportMsg').textContent));
  assert((await page.evaluate(() => JSON.parse(localStorage.getItem('belegbuch:auftraege')).length)) === 1, '„Behalten“: nichts gelöscht');
  // vollständige Sicherung -> Rückfrage
  fs.writeFileSync(tmp + '/s.json', JSON.stringify({ app: 'belegbuch', v: 1, exported: '2026-12-01T10:00:00Z', data: { settings: [{ id: 'firma', name: 'FFH' }], belege: [], auftraege: [] }, files: {} }));
  await page.setInputFiles('#anyFile', tmp + '/s.json'); await page.waitForSelector('#restoreAsk:not([hidden])');
  assert(/vollständige Sicherung/.test(await page.textContent('#anyMsg')) && await page.isVisible('[data-act="restore-yes"]'), 'Sicherung erkannt: erst nachfragen, nichts ersetzt');
  assert((await page.evaluate(() => JSON.parse(localStorage.getItem('belegbuch:auftraege')).length)) === 1, 'Daten noch unverändert');
  await page.click('[data-act="restore-no"]');
  // Verschicken
  await page.click('[data-act="backup-share"]'); await page.waitForFunction(() => window.__shared.length === 1);
  const sh = await page.evaluate(() => window.__shared[0]);
  assert(/^ffh-bau-buero-sicherung-\d{4}-\d\d-\d\d\.json:\d+/.test(sh) && /verschickt/.test(await page.textContent('#backupMsg')), 'Sicherung übers Teilen-Menü: ' + sh);
  assert(!/noch nie/.test(await page.textContent('#backupInfo')), 'gilt als gesichert');
  // Abgleichen ohne GitHub -> Einrichtung aufklappen
  await page.evaluate(() => { document.getElementById('backupMore').open = false; });
  await page.click('#bigSync'); await page.waitForTimeout(300);
  assert(await page.evaluate(() => document.getElementById('backupMore').open) && /Noch nicht verbunden/.test(await page.textContent('#bigSyncInfo')), '„Jetzt abgleichen“ ohne GitHub öffnet die Einrichtung');
  console.log('Fehler:', errs.join('|') || 'keine'); await b.close();
})();
