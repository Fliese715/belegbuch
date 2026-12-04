const APP = 'file://' + require('path').resolve(__dirname, '../index.html');
const TMP = require('os').tmpdir();
const { chromium } = require('playwright'); const fs = require('fs');
// Navigation über das Startmenü: erst zurück ins Menü, dann die Kachel antippen.
async function nav(p, t) {
  if (await p.isVisible('#backBtn')) { await p.click('#backBtn'); }
  await p.click(t === 'settings' ? '.mtile[data-act="settings"]' : '.mtile[data-tab="' + t + '"]');
}
// Texterkennung beim Hinzufügen eines Belegs. Die Erkennungsbibliothek ist hier NACHGEBAUT
// (liefert festen Text); geprüft wird das Auslesen der Werte und das Füllen des Formulars,
// nicht die Qualität der echten Erkennung.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const BON = `famila Stralsund II
Grünhufer Bogen 13-17
18437 Stralsund
Tel. 03831/12345
Versandtasche B4            2,99 A
SUMME            EUR        2,99
Bar                         5,00
Rückgeld                    2,01
A 19,0%  Netto 2,51  MwSt 0,48  Brutto 2,99
11.11.2026 14:32  Bon 27/86`;
const RECHNUNG = `Adolf Würth GmbH & Co. KG
Niederlassung Stralsund · Werftstraße 10 · 18439 Stralsund
FFH Fliesenleger Fachbetrieb
Musterweg 1
18439 Stralsund
Rechnung Nr. 6089029440
Rechnungsdatum: 21.09.2026   Lieferdatum: 18.09.2026
59 Silikondichtstoff  4,69   276,91
Nettobetrag 276,91
MwSt 19 % 52,61
Rechnungsbetrag EUR 1.329,52
Zahlbar bis 11.10.2026`;
const VERSAND = `www.hypertrade24.de
Hypertrade 24
Hypertrade 24 e. K.
schnell • gut • günstig Stefan Bahrami
Baumschulweg 1
47877 Willich
info@hypertrade24.de
USt-IdNr.: DE326137956
Hypertrade 24 e. K. - Baumschulweg 1 - 47877 Willich Rechnungsdatum: 10.11.2026
Auslieferungsdatum: 10.11.2026
Sven Hinz Rechnung-Nr.: 42129
Musterweg 1 Auftrags-Nr.: 43348
18439 Stralsund / undefined Kunden-Nr.: 41726
Rechnung
1 Triton TRA147 Ersatzteil Zahnrad 1 Stück 29,99 € 19 % 29,99 €
Zwischensumme 29,99 €
DHL/Deutsche Post 5,90 €
Paypal
Transaktions-Nr.: 9UE69976SD1594814
Gesamtsumme zzgl. MwSt. 30,16 €
MwSt.: 19 % 5,73 €
Gesamtsumme 35,89 €
Betrag dankend erhalten !
Hypertrade 24 e. K. - Inh. Stefan Bahrami - Baumschulweg 1 - 47877 Willich -
Bankverbindung : Commerzbank Düsseldorf, IBAN: DE98 3004 0000 0101 4786 00`;
const assert = (ok, msg) => { console.log((ok ? 'ok   ' : 'FALSCH ') + msg); if (!ok) process.exitCode = 1; };
async function open(b, text, firma) {
  const page = await (await b.newContext({ viewport: { width: 400, height: 800 } })).newPage(); page.errs = []; page.on('pageerror', e => page.errs.push(e.message));
  await page.route('**/*', r => /^(file|blob):/.test(r.request().url()) ? r.continue() : r.abort());
  await page.addInitScript(text => { if (text != null) window.Tesseract = { createWorker: async (lang, oem, o) => ({ recognize: async () => { o.logger({ status: 'recognizing text', progress: 0.5 }); return { data: { text } }; } }) }; }, text);
  await page.goto(APP); await page.waitForSelector('#backupInfo', { state: 'attached' });
  await page.evaluate(firma => { localStorage.setItem('belegbuch:settings', JSON.stringify([firma || { id: 'firma', street: 'Musterweg 1', city: '18439 Stralsund' }])); localStorage.setItem('belegbuch:belege', JSON.stringify([{ id: 'x1', date: '2026-01-05', vendor: 'Würth', gross: 10, vat: 19, cat: 'Material', pay: 'Bar' }])); }, firma || null);
  await page.reload(); await page.waitForSelector('#backupInfo', { state: 'attached' });
  await nav(page, 'belege'); await page.click('#fab'); return page;
}
const fields = p => p.evaluate(() => ['f-vendor', 'f-gross', 'f-date', 'f-vat', 'f-vaddr', 'f-place'].map(i => document.getElementById(i).value).join(' | '));
(async () => {
  fs.writeFileSync(TMP + '/bon.png', PNG);
  const b = await chromium.launch();
  let p = await open(b, BON); await p.setInputFiles('#photoFile', TMP + '/bon.png'); await p.waitForFunction(() => /Erkannt|nicht/.test(document.querySelector('#photoBox').textContent));
  assert(await fields(p) === 'famila Stralsund II | 2,99 | 2026-11-11 | 19 | Grünhufer Bogen 13-17, 18437 Stralsund | Stralsund', 'Kassenbon: ' + await fields(p));
  assert(/Lieferant, Betrag, Datum, Adresse, Ort/.test(await p.textContent('#photoBox')), 'Meldung nennt die gefüllten Felder');
  assert(Number((await p.inputValue('#f-km')).replace(',', '.')) > 0, 'Fahrstrecke wird danach geschätzt: ' + await p.inputValue('#f-km') + ' km');
  await p.click('[data-act="save"]'); await p.waitForSelector('#belegeList img.thumb'); assert(true, 'Beleg mit Foto gespeichert');
  p = await open(b, RECHNUNG); await p.setInputFiles('#photoFile', TMP + '/bon.png'); await p.waitForFunction(() => /Erkannt|nicht/.test(document.querySelector('#photoBox').textContent));
  assert(await fields(p) === 'Würth | 1329,52 | 2026-09-21 | 19 | Werftstraße 10, 18439 Stralsund | Stralsund', 'Rechnung (bekannter Lieferant, eigene Adresse übergangen): ' + await fields(p));
  p = await open(b, VERSAND); await p.setInputFiles('#photoFile', TMP + '/bon.png'); await p.waitForFunction(() => /Erkannt|nicht/.test(document.querySelector('#photoBox').textContent));
  const fv = await fields(p), extra = await p.evaluate(() => [document.getElementById('f-pay').value, document.getElementById('f-note').value, document.getElementById('f-km').value].join(' | '));
  assert(fv === 'Hypertrade 24 | 35,89 | 2026-11-10 | 19 | Baumschulweg 1, 47877 Willich | ' && extra === 'PayPal | Rechnung 42129 | ', 'Versandrechnung (Hypertrade): ' + fv + ' || ' + extra);
  assert(/Versandrechnung: keine Fahrt/.test(await p.textContent('#photoBox')), 'Meldung: Versandrechnung, keine Fahrt');
  p = await open(b, BON); await p.fill('#f-vendor', 'Mein Eintrag'); await p.fill('#f-gross', '7'); await p.setInputFiles('#photoFile', TMP + '/bon.png'); await p.waitForFunction(() => /Erkannt|nicht/.test(document.querySelector('#photoBox').textContent));
  assert((await fields(p)).startsWith('Mein Eintrag | 7 |'), 'ausgefüllte Felder werden nicht überschrieben');
  p = await open(b, 'xx ~~ 1l| ..'); await p.setInputFiles('#photoFile', TMP + '/bon.png'); await p.waitForFunction(() => /Erkannt|nicht/.test(document.querySelector('#photoBox').textContent));
  assert(/nicht sicher lesen/.test(await p.textContent('#photoBox')) && (await fields(p)).startsWith(' |  |'), 'unlesbarer Text: nichts eingetragen');
  p = await open(b, null); await p.setInputFiles('#photoFile', TMP + '/bon.png'); await p.waitForFunction(() => /Internet|geklappt/.test(document.querySelector('#photoBox').textContent), null, { timeout: 40000 });
  assert(/Internet/.test(await p.textContent('#photoBox')) && await p.$('#photoBox img.thumb'), 'ohne Netz: Hinweis, Foto bleibt am Beleg');
  // PDF-Rechnung bei „+ Beleg“: Text aus dem PDF (pdf.js nachgebaut, liefert die Textzeilen der Würth-Rechnung)
  p = await open(b, null);
  await p.evaluate(t => { window.pdfjsLib = { GlobalWorkerOptions: {}, getDocument: () => ({ promise: Promise.resolve({ numPages: 1, getAttachments: async () => null,
    getPage: async () => ({ getTextContent: async () => ({ items: t.split('\n').map((l, i) => ({ str: l, transform: [1, 0, 0, 1, 0, 800 - i * 12] })) }) }) }) }) }; }, RECHNUNG);
  fs.writeFileSync(TMP + '/rechnung.pdf', '%PDF-1.4 Testdatei');
  assert(/Rechnung als PDF/.test(await p.textContent('#photoBox')), '„+ Beleg“ bietet „Rechnung als PDF … einlesen“ an');
  await p.setInputFiles('#photoFile', TMP + '/rechnung.pdf'); await p.waitForFunction(() => /Erkannt|nicht/.test(document.querySelector('#photoBox').textContent));
  const fr = await fields(p);
  assert(/^(Adolf )?Würth.* \| 1\.?329,52 \| 2026-09-21 \| 19 \| Werftstraße 10, 18439 Stralsund/.test(fr) && /PDF/.test(await p.textContent('#photoBox .thumb')), 'PDF-Rechnung eingelesen: ' + fr);
  // Echte Würth-Rechnung 6087408201 (Text von Seite 1–2), dann gespeicherten Beleg ändern und „Text aus dem Beleg lesen“
  const W = fs.readFileSync(__dirname + '/daten/wuerth-6087408201.txt', 'utf8');
  const mock = t => { window.pdfjsLib = { GlobalWorkerOptions: {}, getDocument: () => ({ promise: Promise.resolve({ numPages: 1, getAttachments: async () => null,
    getPage: async () => ({ getTextContent: async () => ({ items: t.split('\n').map((l, i) => ({ str: l, transform: [1, 0, 0, 1, 0, 800 - i * 12] })) }) }) }) }) }; };
  p = await open(b, null, { id: 'firma', name: 'FFH Fliesenleger Fachbetrieb Hinz', street: 'Kirchstraße 40', city: '18510 Zarrendorf' }); await p.evaluate(mock, W);
  await p.setInputFiles('#photoFile', TMP + '/rechnung.pdf'); await p.waitForFunction(() => /Erkannt|nicht/.test(document.querySelector('#photoBox').textContent));
  const fw = await fields(p);
  assert(/Würth.* \| 73,29 \| 2026-07-28 \| 19 \|/.test(fw), 'echte Würth-Rechnung 6087408201 gelesen: ' + fw);
  await p.click('[data-act="save"]'); await p.waitForTimeout(300);
  await p.click('#v-belege [data-act="edit"], #v-belege article'); await p.waitForSelector('#f-gross');
  await p.evaluate(mock, W); await p.fill('#f-gross', '1,00'); await p.fill('#f-date', '2026-01-01');
  await p.click('[data-act="ocr-again"]'); await p.waitForFunction(() => /geändert|überein|nicht/.test(document.querySelector('#photoBox').textContent));
  const fa = await fields(p);
  assert(/\| 73,29 \| 2026-07-28 \|/.test(fa) && /Neu gelesen und geändert: .*Betrag/.test(await p.textContent('#photoBox')), '„Text aus dem Beleg lesen“ überschreibt abweichende Werte: ' + fa);
  await p.click('[data-act="ocr-again"]'); await p.waitForFunction(() => /überein/.test(document.querySelector('#photoBox').textContent));
  assert(true, 'nochmal lesen: „stimmt mit den Feldern überein“');
  // STARK-Barrechnung: Datum steht unter „Rechnungs-Datum“, davor/danach „Auftrag … vom 22.10.“ und „Lieferdatum“
  const STARK = `RAAB KARCHER\nAuftrags-Nr.: 3009489140 vom 22.10.2026 / Lieferschein-Nr.: 4201310299 Lieferdatum: 23.09.2026\n0201 NL Raab Karcher Stralsund\nSTARK Deutschland GmbH, Rostocker Chaussee 3, 18437 Stralsund\nBARRECHNUNG 7201063416\nKunden-Nr. Rechnungs-Datum\n9451633 04.12.2026\nGesamtbetrag: 637,14`;
  p = await open(b, STARK); await p.setInputFiles('#photoFile', TMP + '/bon.png'); await p.waitForFunction(() => /Erkannt|nicht/.test(document.querySelector('#photoBox').textContent));
  assert(await p.inputValue('#f-date') === '2026-12-04', 'STARK: Rechnungsdatum statt Auftrags-/Lieferdatum: ' + await p.inputValue('#f-date'));
  console.log('Fehler: ' + (p.errs.join('|') || 'keine')); await b.close();
})();
