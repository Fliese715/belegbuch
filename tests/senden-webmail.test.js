// Senden am Laptop über Webmail (GMX): Einstellung je Gerät; „Senden“ speichert das PDF, öffnet GMX im neuen Tab
// und zeigt Empfänger, Betreff und Text zum Kopieren.
const APP = 'file://' + require('path').resolve(__dirname, '../index.html');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1000, height: 900 }, acceptDownloads: true }); const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('**/*', r => /^(file|blob):/.test(r.request().url()) ? r.continue() : r.abort());
  await page.addInitScript(() => {
    window.jspdf = { jsPDF: function () { let pages = 1; const self = new Proxy({}, { get: (t, k) => {
      if (k === 'splitTextToSize') return (s) => String(s).split('\n'); if (k === 'getNumberOfPages') return () => pages;
      if (k === 'addPage') return () => { pages++; return self; }; if (k === 'output') return () => new Blob(['%PDF-attrappe'], { type: 'application/pdf' });
      return () => self; } }); return self; } };
    window.__opened = []; window.open = (u) => { window.__opened.push(u); return {}; }; navigator.canShare = undefined;
  });
  const assert = (ok, msg) => { console.log((ok ? 'ok   ' : 'FALSCH ') + msg); if (!ok) process.exitCode = 1; };
  await page.goto(APP); await page.waitForSelector('.mtile');
  await page.evaluate(() => {
    localStorage.setItem('belegbuch:auftraege', JSON.stringify([{ id: 'b1', kind: 'kunde', title: 'Bad', party: 'Siccum Trocknungs GmbH', ckind: 'firma', status: 'Anfrage', _t: 1 }]));
    localStorage.setItem('belegbuch:angebote', JSON.stringify([{ id: 'g1', auftragId: 'b1', nr: 'A-7', name: 'Siccum Trocknungs GmbH', email: 'rechnung.info@siccum.com', title: 'Fliesen', date: '2026-11-20', status: 'Entwurf', ckind: 'firma', rc: true, vat: 0, positions: [{ text: 'Fliesen', qty: 1, unit: 'psch', price: 100 }], _t: 1 }]));
  });
  await page.reload(); await page.waitForSelector('.mtile');
  await page.click('.mtile[data-act="settings"]'); await page.selectOption('#s-mailweb', 'gmx'); await page.click('[data-act="set-save"]'); await page.waitForTimeout(300);
  assert(await page.evaluate(() => localStorage.getItem('belegbuch:ui-mail')) === 'gmx', 'Einstellung „GMX im Browser“ für dieses Gerät gespeichert');
  await page.goto(APP + '#angebote'); await page.click('#angeboteList [data-act="ang-view"]'); await page.waitForSelector('#viewer:not([hidden])');
  assert(/öffnet GMX/.test(await page.textContent('#viewerMsg')), 'Hinweis: „Senden“ öffnet GMX');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#viewerSend')]); await page.waitForTimeout(300);
  assert(dl.suggestedFilename() === 'Angebot-A-7.pdf' && (await page.evaluate(() => window.__opened)).includes('https://navigator.gmx.net/'), 'PDF gespeichert, GMX im neuen Tab geöffnet');
  const t = await page.textContent('#viewerMail');
  assert(await page.isVisible('#viewerMail') && /So sendest du über GMX/.test(t) && /rechnung\.info@siccum\.com/.test(t) && /Angebot-A-7\.pdf/.test(t) && (await page.$$('#viewerMail [data-act="mail-copy"]')).length === 3, 'Kasten mit Schritten, Empfänger, Betreff, Text zum Kopieren');
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await page.click('#viewerMail [data-act="mail-copy"][data-k="to"]'); await page.waitForTimeout(200);
  assert(await page.evaluate(() => navigator.clipboard.readText()).catch(() => 'x') === 'rechnung.info@siccum.com', 'Empfänger kopiert');
  console.log('Fehler:', errs.join('|') || 'keine'); await b.close();
})();
