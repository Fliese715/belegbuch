// Logik-Prüfung: Baustelle erst „Bezahlt“, wenn alle Rechnungen bezahlt sind; Zahlungsdatum wählbar;
// Auftragswert = alle Rechnungen; Lieferantenrechnungen mit „Bezahlt am“ (Abflussprinzip) und Erinnerungen.
const APP = 'file://' + require('path').resolve(__dirname, '../index.html');
const { chromium } = require('playwright');
const assert = (ok, msg) => { console.log((ok ? 'ok   ' : 'FALSCH ') + msg); if (!ok) process.exitCode = 1; };
const days = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 420, height: 900 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('**/*', r => /^(file|blob):/.test(r.request().url()) ? r.continue() : r.abort());
  await page.goto(APP); await page.waitForSelector('#backupInfo', { state: 'attached' });
  const P = n => [{ art: 'lohn', qty: 1, price: n, unit: 'psch', text: 'Fliesen' }];
  await page.evaluate(([d5, d3, P1, P2]) => {
    localStorage.setItem('belegbuch:settings', JSON.stringify([{ id: 'firma', name: 'Test Fliesen', owner: 'Max Test', street: 'Musterweg 1', city: '18439 Stralsund', taxid: '123/456/78901', iban: 'DE00 0000 0000 0000 0000 00', kleinunt: false }]));
    localStorage.setItem('belegbuch:auftraege', JSON.stringify([
      { id: 's1', kind: 'kunde', title: 'Sellin', party: 'Siccum', status: 'Berechnet', amount: 760, date: d5 },
      { id: 'l1', kind: 'lieferant', title: 'Fliesenkleber', party: 'Würth', status: 'Geliefert', amount: 762.48, date: d5, due: d3 }]));
    localStorage.setItem('belegbuch:rechnungen', JSON.stringify([
      { id: 'r1', nr: '08. 2026', status: 'Gestellt', auftragId: 's1', name: 'Siccum', title: 'T', date: d5, due: d3, positions: P1, vat: 0, rc: true },
      { id: 'r2', nr: '09. 2026', status: 'Gestellt', auftragId: 's1', name: 'Siccum', title: 'T', date: d5, due: d3, positions: P2, vat: 0, rc: true }]));
    localStorage.setItem('belegbuch:belege', JSON.stringify([{ id: 'w1', date: d5, vendor: 'Würth', gross: 73.29, vat: 19, cat: 'Material', pay: 'Überweisung', photoId: 'x', photoKind: 'pdf' }]));
  }, [days(-5), days(3), P(760), P(400)]);
  await page.reload(); await page.waitForSelector('#backupInfo', { state: 'attached' });
  // Erinnerungen
  const todo = await page.textContent('#todo');
  assert(/Rechnung Würth · 73,29\s€ vom .* Überweisung bezahlt\?/.test(todo), 'Erledigen: Überweisung ohne Zahlungsdatum, je Beleg eine Zeile');
  assert(/Zahlung an Würth \(Fliesenkleber, 762,48\s€\) fällig am/.test(todo), 'Erledigen: Zahlung an Lieferant bald fällig');
  // Rechnung 08 bezahlt (mit Datum), 09 noch offen -> Baustelle bleibt „Berechnet“
  const openRe = async nr => { await page.goto(APP + '#rechnungen'); await page.reload(); await page.click('#rechnungenList article:has-text("' + nr + '")'); await page.waitForSelector('[data-act="re-paid"]'); };
  await openRe('08. 2026');
  await page.fill('#re-paidat', days(-1)); await page.click('[data-act="re-paid"]'); await page.waitForTimeout(400);
  let st = await page.evaluate(() => [JSON.parse(localStorage.getItem('belegbuch:rechnungen')).find(r => r.id === 'r1').paidAt, JSON.parse(localStorage.getItem('belegbuch:auftraege')).find(a => a.id === 's1').status]);
  assert(st[0] === days(-1) && st[1] === 'Berechnet', 'gewähltes Zahlungsdatum gespeichert, Baustelle bleibt offen solange 09 offen: ' + st);
  await openRe('09. 2026'); await page.click('[data-act="re-paid"]'); await page.waitForTimeout(400);
  st = await page.evaluate(() => JSON.parse(localStorage.getItem('belegbuch:auftraege')).find(a => a.id === 's1').status);
  assert(st === 'Bezahlt', 'alle Rechnungen bezahlt → Baustelle „Bezahlt“');
  // neue Rechnung zur Baustelle stellen: Auftragswert = Summe aller Rechnungen (760 + 400 + 300)
  await page.evaluate(P3 => { const A = JSON.parse(localStorage.getItem('belegbuch:auftraege')); A[0].status = 'In Arbeit'; localStorage.setItem('belegbuch:auftraege', JSON.stringify(A));
    const R = JSON.parse(localStorage.getItem('belegbuch:rechnungen')); R.push({ id: 'r3', nr: '', status: 'Entwurf', type: 'rechnung', auftragId: 's1', name: 'Siccum', address: 'Hundehäger Weg 2, 18236 Kröpelin', ckind: 'firma', title: 'Folgeauftrag', date: new Date().toISOString().slice(0, 10), servFrom: new Date().toISOString().slice(0, 10), servTo: new Date().toISOString().slice(0, 10), terms: 14, due: '2099-01-01', positions: P3, vat: 0, rc: true }); localStorage.setItem('belegbuch:rechnungen', JSON.stringify(R)); }, P(300));
  await page.goto(APP + '#rechnungen'); await page.reload(); await page.click('#rechnungenList article:has-text("Folgeauftrag")'); await page.waitForSelector('[data-act="re-issue"]');
  await page.click('[data-act="re-issue"]'); await page.click('[data-act="re-issue"]'); await page.waitForTimeout(600);
  const am = await page.evaluate(() => JSON.parse(localStorage.getItem('belegbuch:auftraege')).find(a => a.id === 's1').amount);
  assert(am === 1460, 'Auftragswert = alle Rechnungen (1460), nicht nur die letzte: ' + am);
  // Beleg: „Bezahlt am“ nur bei Überweisung/Lastschrift
  await page.goto(APP); await page.reload(); await page.waitForSelector('.mtile'); await page.click('.mtile[data-tab="belege"]');
  assert(/Zahlung offen\?/.test(await page.textContent('#belegeList')), 'Liste markiert „Zahlung offen?“');
  await page.click('#belegeList article .vendor'); await page.waitForSelector('#f-paidat');
  assert(await page.isVisible('#f-paidat'), 'Feld „Bezahlt am“ bei Überweisung sichtbar');
  await page.fill('#f-paidat', days(-1)); await page.click('[data-act="save"]'); await page.waitForTimeout(300);
  const w = await page.evaluate(() => JSON.parse(localStorage.getItem('belegbuch:belege'))[0]);
  assert(w.paidAt === days(-1) && !/Zahlung offen/.test(await page.textContent('#belegeList')), 'Zahlungsdatum gespeichert, Markierung weg');
  await page.click('#belegeList article .vendor'); await page.waitForSelector('#f-pay'); await page.selectOption('#f-pay', 'Karte');
  assert(await page.isHidden('#paidAtWrap'), 'bei Kartenzahlung kein „Bezahlt am“');
  // Haken in Erledigen: geladener Beleg „geprüft“, Überweisung „bezahlt“ – Hinweis verschwindet ohne Formular
  await page.evaluate(() => { const B = JSON.parse(localStorage.getItem('belegbuch:belege')); B.push({ id: 'g1', date: '2026-12-01', vendor: 'STARK', gross: 66.22, vat: 19, cat: 'Material', pay: 'Karte', photoId: 'y', geladen: '2026-12-04' }, { id: 'u1', date: '2026-06-01', vendor: 'nordikat', gross: 293.34, vat: 19, cat: 'Fahrzeug', pay: 'Überweisung', photoId: 'z' }, { id: 'l1', date: '2026-12-02', vendor: 'GMX', gross: 23.94, vat: 19, cat: 'Telefon', pay: 'Lastschrift', photoId: 'q' }); localStorage.setItem('belegbuch:belege', JSON.stringify(B)); });
  await page.goto(APP); await page.reload(); await page.waitForSelector('.mtile'); await page.click('.mtile[data-tab="erledigen"]');
  const t2 = await page.textContent('#todo');
  assert(!/GMX/.test(t2), 'Lastschrift gilt als bezahlt – kein Hinweis');
  await page.click('#todo [data-act="beleg-ok"][data-id="g1"]'); await page.click('#todo [data-act="beleg-paid"][data-id="u1"]'); await page.waitForTimeout(300);
  const t3 = await page.textContent('#todo'), B3 = await page.evaluate(() => JSON.parse(localStorage.getItem('belegbuch:belege')));
  assert(!/STARK/.test(t3) && !/nordikat/.test(t3) && !B3.find(x => x.id === 'g1').geladen && B3.find(x => x.id === 'u1').paidAt === new Date().toISOString().slice(0, 10), 'Haken „geprüft“ und „bezahlt“ lassen die Hinweise verschwinden');
  console.log('Fehler:', errs.join('|') || 'keine'); await b.close();
})();
