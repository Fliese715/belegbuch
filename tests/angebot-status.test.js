// Baustelle auf „Beauftragt“ (oder weiter) gesetzt → einzelnes offenes Angebot gilt als angenommen; Angebot angenommen → Baustelle beauftragt.
const APP = 'file://' + require('path').resolve(__dirname, '../index.html');
const { chromium } = require('playwright');
const assert = (ok, msg) => { console.log((ok ? 'ok   ' : 'FALSCH ') + msg); if (!ok) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 420, height: 900 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('**/*', r => /^(file|blob):/.test(r.request().url()) ? r.continue() : r.abort());
  await page.goto(APP); await page.waitForSelector('#backupInfo', { state: 'attached' });
  await page.evaluate(() => {
    localStorage.setItem('belegbuch:auftraege', JSON.stringify([{ id: 'w', kind: 'kunde', title: 'Weidenring 12', party: 'Simone Jung', status: 'Angebot', amount: 906.32, date: '2026-11-13' },
      { id: 'z', kind: 'kunde', title: 'Zwei Angebote', party: 'X', status: 'Angebot', amount: 0, date: '2026-11-13' }]));
    localStorage.setItem('belegbuch:angebote', JSON.stringify([{ id: 'g1', auftragId: 'w', nr: 'A-1', status: 'Entwurf', title: 'Fliesen', name: 'Simone Jung', date: '2026-11-21', positions: [] },
      { id: 'g2', auftragId: 'z', nr: 'A-2', status: 'Versendet', title: 'a', name: 'X', date: '2026-11-21', positions: [] }, { id: 'g3', auftragId: 'z', nr: 'A-3', status: 'Versendet', title: 'b', name: 'X', date: '2026-11-21', positions: [] }]));
  });
  await page.reload(); await page.waitForSelector('.mtile'); await page.click('.mtile[data-tab="auftraege"]');
  await page.selectOption('#auftraegeList select[data-status="w"]', 'Beauftragt'); await page.waitForTimeout(300);
  await page.selectOption('#auftraegeList select[data-status="z"]', 'In Arbeit'); await page.waitForTimeout(300);
  const g = await page.evaluate(() => JSON.parse(localStorage.getItem('belegbuch:angebote')).map(x => x.id + ':' + x.status).join(','));
  assert(/g1:Angenommen/.test(g), 'Baustelle beauftragt → einziges Angebot angenommen: ' + g);
  assert(/g2:Versendet/.test(g) && /g3:Versendet/.test(g), 'bei zwei offenen Angeboten wird nicht geraten');
  console.log('Fehler:', errs.join('|') || 'keine'); await b.close();
})();
