// Notizen: eigene Kachel, Zuordnung zu Baustelle/Angebot/Rechnung, Anzeige dort, Übernahme in den Schlusstext (PDF).
const APP = 'file://' + require('path').resolve(__dirname, '../index.html');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 400, height: 860 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('**/*', r => /^(file|blob):/.test(r.request().url()) ? r.continue() : r.abort());
  const assert = (ok, msg) => { console.log((ok ? 'ok   ' : 'FALSCH ') + msg); if (!ok) process.exitCode = 1; };
  await page.goto(APP); await page.waitForSelector('.mtile');
  await page.evaluate(() => {
    localStorage.setItem('belegbuch:auftraege', JSON.stringify([{ id: 'b1', kind: 'kunde', title: 'Bad Meier', party: 'Meier', ckind: 'privat', status: 'Beauftragt', _t: 1 }]));
    localStorage.setItem('belegbuch:angebote', JSON.stringify([{ id: 'g1', auftragId: 'b1', nr: 'A-2026-005', name: 'Meier', title: 'Bad', date: '2026-11-20', status: 'Entwurf', ckind: 'privat', vat: 19, outro: 'Mit freundlichen Grüßen', positions: [{ art: 'lohn', katId: '', text: 'Fliesen verlegen', unit: 'm²', qty: 5, price: 50 }], _t: 1 }]));
  });
  await page.reload(); await page.waitForSelector('.mtile');
  await page.click('.mtile[data-tab="notizen"]');
  assert(await page.textContent('#pageTitle') === 'Notizen' && await page.textContent('#fab') === '+ Notiz', 'Kachel „Notizen“ mit „+ Notiz“');
  await page.click('#fab'); await page.waitForSelector('#n-text');
  await page.fill('#n-text', 'Fugenfarbe anthrazit\nSilikon passend bestellen'); await page.selectOption('#n-link', 'a:b1'); await page.click('[data-act="save"]'); await page.waitForTimeout(300);
  assert(/Fugenfarbe anthrazit/.test(await page.textContent('#notizenList')) && /Baustelle Bad Meier/.test(await page.textContent('#notizenList')), 'Notiz in der Liste mit Zuordnung');
  await page.fill('#n-q', 'xyz'); assert(/Keine Notiz gefunden/.test(await page.textContent('#notizenList')), 'Suche filtert'); await page.fill('#n-q', 'anthra');
  assert(/Fugenfarbe/.test(await page.textContent('#notizenList')), 'Suche findet');
  // Baustelle zeigt die Notiz
  await page.goto(APP + '#auftraege'); await page.click('#auftraegeList article', { position: { x: 30, y: 14 } }); await page.waitForSelector('#noteBox', { state: 'attached' });
  assert(/Fugenfarbe anthrazit/.test(await page.textContent('#noteBox')), 'Baustelle zeigt die Notiz');
  await page.click('[data-act="cancel"]');
  // Angebot: Notiz hinzufügen und in den Schlusstext übernehmen
  await page.goto(APP + '#angebote'); await page.click('#angeboteList article .vendor'); await page.waitForSelector('#angBody');
  await page.click('[data-act="ang-step"][data-step="3"]'); await page.waitForSelector('#noteBox', { state: 'attached' });
  assert(/Fugenfarbe/.test(await page.textContent('#noteBox')), 'Angebot zeigt die Notiz der Baustelle');
  await page.fill('#noteNew', 'Ausführung ab KW 2 möglich'); await page.click('[data-act="note-add"]'); await page.waitForFunction(() => /KW 2/.test(document.querySelector('#noteBox').textContent));
  const btns = await page.$$('#noteBox [data-act="note-pdf"]'); assert(btns.length === 2, 'beide Notizen mit „In Schlusstext (PDF) übernehmen“');
  await page.click('#noteBox .noteitem:has-text("KW 2") [data-act="note-pdf"]');
  assert(/^Ausführung ab KW 2 möglich\n\nMit freundlichen Grüßen$/.test(await page.inputValue('#a-outro')), 'Notiz steht vorn im Schlusstext: ' + JSON.stringify(await page.inputValue('#a-outro')));
  await page.click('[data-act="ang-save"]'); await page.waitForTimeout(300);
  const g = await page.evaluate(() => JSON.parse(localStorage.getItem('belegbuch:angebote'))[0].outro);
  assert(/^Ausführung ab KW 2/.test(g), 'nach Speichern im Angebot');
  await page.goto(APP + '#notizen'); await page.fill('#n-q', '');
  assert(/Angebot A-2026-005/.test(await page.textContent('#notizenList')), 'Notiz aus dem Angebot steht in der Liste mit Zuordnung zum Angebot');
  console.log('Fehler:', errs.join('|') || 'keine'); await b.close();
})();
