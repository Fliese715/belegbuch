// Umsatzsteuer-Jahreserklärung (Spickzettel) in „Zahlen & Auswertung“: 19 %, § 13b, Vorsteuer aus Belegen, Zahllast; Soll/Ist.
const APP = 'file://' + require('path').resolve(__dirname, '../index.html');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 400, height: 860 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('**/*', r => /^(file|blob):/.test(r.request().url()) ? r.continue() : r.abort());
  const assert = (ok, msg) => { console.log((ok ? 'ok   ' : 'FALSCH ') + msg); if (!ok) process.exitCode = 1; };
  await page.goto(APP); await page.waitForSelector('.mtile');
  await page.evaluate(() => {
    const R = (id, o) => Object.assign({ id, name: 'K', ckind: 'firma', vat: 0, rc: false, discount: 0, _t: 1 }, o);
    localStorage.setItem('belegbuch:rechnungen', JSON.stringify([
      R('a', { nr: '03. 2026', ckind: 'privat', vat: 19, status: 'Bezahlt', date: '2026-04-27', issuedAt: '2026-04-27', paidAt: '2026-05-10', positions: [{ qty: 1, price: 3010 }] }),
      R('b', { nr: '02. 2026', rc: true, status: 'Bezahlt', date: '2026-03-20', issuedAt: '2026-03-20', paidAt: '2026-04-03', positions: [{ qty: 1, price: 800 }] }),
      R('c', { nr: '16-2. 2026', rc: true, type: 'abschlag', status: 'Gestellt', date: '2026-12-02', issuedAt: '2026-12-02', positions: [{ qty: 1, price: 800 }] }),
      R('d', { nr: '19. 2026', rc: true, type: 'schluss', status: 'Gestellt', date: '2026-12-20', issuedAt: '2026-12-20', positions: [{ qty: 1, price: 2450 }], deduct: [{ net: 800, gross: 800 }] }),
      R('e', { nr: '20. 2026', status: 'Entwurf', vat: 19, date: '2026-12-01', positions: [{ qty: 1, price: 999 }] }),
      R('f', { nr: '01. 2025', vat: 19, status: 'Bezahlt', date: '2025-12-01', issuedAt: '2025-12-01', paidAt: '2026-01-05', positions: [{ qty: 1, price: 100 }] })]));
    localStorage.setItem('belegbuch:belege', JSON.stringify([{ id: 'x', date: '2026-11-30', vendor: 'STARK', gross: 119, vat: 19, cat: 'Material', _t: 1 }, { id: 'y', date: '2026-11-30', vendor: 'Bäcker', gross: 10.7, vat: 7, _t: 1 }, { id: 'z', date: '2025-05-01', vendor: 'alt', gross: 119, vat: 19, _t: 1 }]));
  });
  await page.goto(APP + '#uebersicht'); await page.reload(); await page.waitForSelector('#ustBox table');
  if ((await page.inputValue('#jahrSel')) !== '2026') { await page.selectOption('#jahrSel', '2026'); await page.waitForTimeout(200); }
  const t = () => page.textContent('#ustBox').then(x => x.replace(/\s+/g, ' '));
  let s = await t();
  assert(/19 % \(netto\).*?3\.010,00/.test(s) && /Umsatzsteuer darauf: 571,90/.test(s), 'Soll: 19 % = 3.010,00 €, USt 571,90 €');
  assert(/§ 13b, netto\).*?3\.250,00/.test(s), '§ 13b = 800 + 800 + (2.450 − 800 Abschlag) = 3.250,00 € (Entwurf nicht dabei)');
  assert(/Vorsteuer aus deinen Belegen.*?19,70/.test(s) && /Zahllast \(an das Finanzamt\)\s?552,20/.test(s), 'Vorsteuer 19,00 + 0,70 = 19,70 €, Zahllast 552,20 €');
  await page.selectOption('#ust-ist', '1'); await page.waitForTimeout(300); s = await t();
  assert(/19 % \(netto\).*?3\.110,00/.test(s) && /§ 13b, netto\).*?800,00/.test(s), 'Ist: nur bezahlte nach Zahldatum (inkl. Vorjahresrechnung bezahlt 2026)');
  console.log('Fehler:', errs.join('|') || 'keine'); await b.close();
})();
