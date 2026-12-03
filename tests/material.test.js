// Material je Baustelle: im Formular eine Zeile je Position, auf der Karte sichtbar zum Abhaken.
const APP = 'file://' + require('path').resolve(__dirname, '../index.html');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 400, height: 860 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('**/*', r => /^(file|blob):/.test(r.request().url()) ? r.continue() : r.abort());
  const assert = (ok, msg) => { console.log((ok ? 'ok   ' : 'FALSCH ') + msg); if (!ok) process.exitCode = 1; };
  const y = new Date().getFullYear();
  await page.goto(APP); await page.waitForSelector('#backupInfo', { state: 'attached' });
  await page.evaluate(y => localStorage.setItem('belegbuch:auftraege', JSON.stringify([{ id: 'aM', kind: 'kunde', title: 'Meinke Richtenberg', party: 'Siccum', status: 'Beauftragt', amount: 2200, date: y + '-09-14',
    material: [{ t: 'Wand- und Bodenfliesen', q: '12,85', u: 'm²', n: 'bis 35 €/m²', ok: false }, { t: 'Dichtband', q: '14,70', u: 'm', n: '', ok: false }] }])), y);
  await page.reload(); await page.waitForSelector('#backupInfo', { state: 'attached' });
  await page.click('.mtile[data-tab="auftraege"]'); await page.waitForSelector('#auftraegeList .matcard');
  const c = await page.textContent('#auftraegeList .matcard');
  assert(/Material/.test(c) && /0 von 2 besorgt/.test(c) && /12,85 m²/.test(c) && /Wand- und Bodenfliesen/.test(c) && /bis 35 €\/m²/.test(c), 'Karte zeigt Material: ' + c.replace(/\s+/g, ' '));
  await page.click('#auftraegeList [data-act="mat-tick"][data-i="0"]'); await page.waitForFunction(() => /1 von 2 besorgt/.test(document.querySelector('#auftraegeList .matcard').textContent));
  assert(await page.evaluate(() => JSON.parse(localStorage.getItem('belegbuch:auftraege'))[0].material[0].ok === true) && !(await page.isVisible('#sheet:not([hidden])')), 'Abhaken auf der Karte speichert und öffnet nicht das Formular');
  await page.click('#auftraegeList article .vendor'); await page.waitForSelector('#f-material');
  const tv = await page.inputValue('#f-material');
  assert(tv === '12,85 m² Wand- und Bodenfliesen (bis 35 €/m²)\n14,70 m Dichtband', 'Formular zeigt die Liste: ' + JSON.stringify(tv));
  await page.fill('#f-material', tv + '\n4 Stck Eckelemente\nSilikon grau');
  await page.click('[data-act="save"]'); await page.waitForTimeout(400);
  const M = await page.evaluate(() => JSON.parse(localStorage.getItem('belegbuch:auftraege'))[0].material);
  assert(M.length === 4 && M[0].ok === true && M[2].q === '4' && /stck/i.test(M[2].u) && M[2].t === 'Eckelemente' && M[3].t === 'Silikon grau' && M[3].q === '', 'Zeilen werden Positionen, Abgehaktes bleibt: ' + JSON.stringify(M));
  console.log('Fehler:', errs.join('|') || 'keine'); await b.close();
})();
