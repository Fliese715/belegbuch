// E-Rechnung (XRechnung 3.0, CII): geht beim Senden einer gestellten Rechnung an Firmen als XML mit;
// § 13b → Kategorie AE; Summen stimmen; fehlende Pflichtangaben werden genannt; die App selbst liest die XML wieder ein.
const APP = 'file://' + require('path').resolve(__dirname, '../index.html');
const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), { execFileSync } = require('child_process');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 400, height: 860 } }); const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.route('**/*', r => /^(file|blob):/.test(r.request().url()) ? r.continue() : r.abort());
  await page.addInitScript(() => {
    window.jspdf = { jsPDF: function () { let pages = 1; const self = new Proxy({}, { get: (t, k) => {
      if (k === 'splitTextToSize') return (s) => String(s).split('\n'); if (k === 'getNumberOfPages') return () => pages;
      if (k === 'addPage') return () => { pages++; return self; }; if (k === 'output') return () => new Blob(['%PDF-attrappe'], { type: 'application/pdf' });
      return () => self; } }); return self; } };
    window.open = () => ({}); window.__files = null; navigator.canShare = () => true;
    navigator.share = async (d) => { window.__files = await Promise.all(d.files.map(async f => ({ name: f.name, type: f.type, text: f.type === 'application/xml' ? await f.text() : '' }))); };
  });
  const assert = (ok, msg) => { console.log((ok ? 'ok   ' : 'FALSCH ') + msg); if (!ok) process.exitCode = 1; };
  const firma = { id: 'firma', name: 'FFH Fliesenleger Fachbetrieb Hinz', owner: 'Sven Hinz', street: 'Kirchstraße 40', city: '18510 Zarrendorf', phone: '0172 1234567', email: 'info@ffh-test.de', taxid: '082/231/03082', iban: 'DE02 1203 0000 0000 2020 51', _t: 1 };
  const seed = (f, email) => page.evaluate(([f, email]) => {
    localStorage.setItem('belegbuch:settings', JSON.stringify([f]));
    localStorage.setItem('belegbuch:kunden', JSON.stringify([{ id: 'k1', name: 'Siccum Trocknungs GmbH', ckind: 'firma', vatid: email ? 'DE 811 223 344' : '' }]));
    localStorage.setItem('belegbuch:auftraege', JSON.stringify([{ id: 'b1', kind: 'kunde', title: 'Voigdehagen 2F', party: 'Siccum Trocknungs GmbH', ckind: 'firma', status: 'In Arbeit', _t: 1 }]));
    localStorage.setItem('belegbuch:rechnungen', JSON.stringify([
      { id: 'r1', auftragId: 'b1', type: 'abschlag', nr: '16-2. 2026', date: '2026-12-02', issuedAt: '2026-12-02', due: '2026-12-16', servFrom: '2026-09-07', servTo: '2026-09-18', name: 'Siccum Trocknungs GmbH', email, address: 'Hundehäger Weg 2, 18236 Kröpelin', site: 'Voigdehagen 2F, 18439 Stralsund',
        title: '2. Abschlagsrechnung', intro: 'Bestellung-Nr. 26607335 vom 01.09.2026', ckind: 'firma', rc: true, vat: 0, discount: 0, status: 'Gestellt', positions: [{ art: 'lohn', text: '2. Abschlag Fliesenarbeiten', unit: 'psch', qty: 1, price: 800 }, { art: 'lohn', text: 'Wandfliesen', unit: 'm²', qty: 2.5, price: 48.5 }], _t: 1 },
      { id: 'r2', auftragId: 'b1', nr: '18. 2026', date: '2026-12-02', issuedAt: '2026-12-02', due: '2026-12-16', name: 'Max Privat', email: 'm@p.de', address: 'Weg 1, 18510 Zarrendorf', ckind: 'privat', vat: 19, status: 'Gestellt', positions: [{ text: 'Fliesen', unit: 'm²', qty: 1, price: 100 }], _t: 1 }]));
  }, [f, email]);
  await page.goto(APP); await seed(firma, ''); await page.reload(); await page.waitForSelector('.mtile');
  const view = async nr => { await page.goto(APP + '#rechnungen'); await page.reload(); await page.click(`#rechnungenList article:has-text("${nr}")`, { position: { x: 30, y: 14 } }); await page.click('#sheet [data-act="re-view"]'); await page.waitForSelector('#viewer:not([hidden])'); await page.waitForTimeout(200); };
  await view('16-2. 2026');
  assert(await page.isHidden('#viewerE') && /es fehlt: USt-IdNr\. oder Handelsregister-Nr\. des Kunden.*E-Mail des Kunden/.test(await page.textContent('#viewerEMiss')), 'fehlende Kunden-E-Mail wird genannt, keine XML');
  
  await seed(firma, 'rechnung.info@siccum.com'); await page.reload(); await view('18. 2026');
  assert(await page.isHidden('#viewerE') && await page.isHidden('#viewerEMiss'), 'Privatkunde: keine E-Rechnung');
   await view('16-2. 2026');
  assert(await page.isVisible('#viewerE') && await page.isChecked('#eWith'), 'Firma: „E-Rechnung mitschicken“ angehakt');
  await page.click('#viewerSend'); await page.waitForFunction(() => window.__files);
  const f = await page.evaluate(() => window.__files), x = f.find(z => z.type === 'application/xml');
  assert(f.length === 2 && x && x.name === 'Abschlagsrechnung-16-2-2026-XRechnung.xml', 'PDF + XML geteilt: ' + f.map(z => z.name).join(', '));
  const tmp = fs.mkdtempSync(os.tmpdir() + '/xr'); fs.writeFileSync(tmp + '/r.xml', x.text);
  const chk = execFileSync('python3', ['-I', '-c', `
import sys
from lxml import etree
t=etree.parse(sys.argv[1]); ns={'rsm':'urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100','ram':'urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100'}
g=lambda p: t.xpath(p,namespaces=ns)
lines=[float(v) for v in g('//ram:SpecifiedTradeSettlementLineMonetarySummation/ram:LineTotalAmount/text()')]
s='//ram:SpecifiedTradeSettlementHeaderMonetarySummation/'
print(g('//rsm:ExchangedDocument/ram:TypeCode/text()')[0], g('//ram:ApplicableHeaderTradeSettlement/ram:ApplicableTradeTax/ram:CategoryCode/text()')[0],
  round(sum(lines),2)==float(g(s+'ram:LineTotalAmount/text()')[0]), g(s+'ram:DuePayableAmount/text()')[0], g('//ram:BuyerReference/text()')[0],
  g('//ram:SellerTradeParty/ram:SpecifiedTaxRegistration/ram:ID/@schemeID')[0], g('//ram:BuyerTradeParty/ram:URIUniversalCommunication/ram:URIID/text()')[0],
  g('//ram:IBANID/text()')[0], g('//ram:GuidelineSpecifiedDocumentContextParameter/ram:ID/text()')[0].endswith('xrechnung_3.0'), g('//ram:BuyerTradeParty/ram:SpecifiedTaxRegistration/ram:ID/text()')[0])
`, tmp + '/r.xml']).toString().trim();
  assert(chk === '326 AE True 921.25 26607335 FC rechnung.info@siccum.com DE02120300000000202051 True DE811223344', 'XML gültig aufgebaut (Abschlag 326, § 13b = AE, Summen, Bestellnr., Steuernr., IBAN, XRechnung 3.0): ' + chk);
  // Gegenprobe: die App liest die eigene E-Rechnung als Beleg ein
   await page.goto(APP + '#belege'); await page.reload(); await page.click('#fab'); await page.waitForSelector('#f-vendor');
  await page.setInputFiles('#photoFile', tmp + '/r.xml'); await page.waitForFunction(() => /E-Rechnung|Erkannt|eingetragen/.test(document.querySelector('#photoBox').textContent));
  assert(await page.inputValue('#f-vendor') === 'FFH Fliesenleger Fachbetrieb Hinz' && await page.inputValue('#f-gross') === '921,25', 'Gegenprobe: eigene XRechnung wird korrekt gelesen');
  console.log('Fehler:', errs.join('|') || 'keine'); await b.close();
})();
