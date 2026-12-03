// Rechnungen: „Nur offene“ zeigt Entwürfe und gestellte, unbezahlte Rechnungen; bleibt gemerkt.
const APP = 'file://' + require('path').resolve(__dirname, '../index.html');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 400, height: 860 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('**/*', r => /^(file|blob):/.test(r.request().url()) ? r.continue() : r.abort());
  const assert = (ok, msg) => { console.log((ok ? 'ok   ' : 'FALSCH ') + msg); if (!ok) process.exitCode = 1; };
  await page.goto(APP); await page.waitForSelector('#backupInfo', { state: 'attached' });
  const R = (id, nr, st, x) => Object.assign({ id, nr, status: st, name: 'K ' + nr, title: 'T', date: '2026-10-0' + id.slice(1), positions: [{ art: 'lohn', qty: 1, price: 100, unit: 'psch', text: 'x' }], vat: 19 }, x || {});
  await page.evaluate(R => localStorage.setItem('belegbuch:rechnungen', JSON.stringify(R)), [R('r1', '1. 2026', 'Bezahlt'), R('r2', '2. 2026', 'Gestellt'), R('r3', '', 'Entwurf'), R('r4', '4. 2026', 'Storniert'), R('r5', 'S4. 2026', 'Gestellt', { type: 'storno' })]);
  await page.goto(APP + '#rechnungen'); await page.reload(); await page.waitForSelector('#rechnungenList article');
  const n = () => page.$$eval('#rechnungenList article', a => a.map(x => x.querySelector('.vendor').textContent.split(' · ')[0]).join(','));
  assert((await page.$$('#rechnungenList article')).length === 5 && !(await page.isChecked('#re-open')), 'ohne Haken: alle 5');
  await page.check('#re-open'); await page.waitForTimeout(100);
  assert(await n() === '2. 2026,Entwurf' || await n() === 'Entwurf,2. 2026', 'mit Haken nur offene: ' + await n());
  await page.reload(); await page.waitForSelector('#rechnungenList article');
  assert(await page.isChecked('#re-open') && (await page.$$('#rechnungenList article')).length === 2, 'Haken bleibt nach Neuladen');
  await page.uncheck('#re-open'); await page.waitForTimeout(100);
  assert((await page.$$('#rechnungenList article')).length === 5, 'Haken weg: wieder alle');
  console.log('Fehler:', errs.join('|') || 'keine'); await b.close();
})();
