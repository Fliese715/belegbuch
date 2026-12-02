const APP = 'file://' + require('path').resolve(__dirname, '../index.html');
const TMP = require('os').tmpdir();
const { chromium } = require('playwright'); const fs=require('fs');
// Navigation über das Startmenü: erst zurück ins Menü, dann die Kachel antippen.
async function nav(p, t) {
  if (await p.isVisible('#backBtn')) { await p.click('#backBtn'); }
  await p.click(t === 'settings' ? '.mtile[data-act="settings"]' : '.mtile[data-tab="' + t + '"]');
}
const F=APP;
async function dev(b,seed){ const ctx=await b.newContext({viewport:{width:400,height:800},acceptDownloads:true}); const page=await ctx.newPage(); page.errs=[]; page.on('pageerror',e=>page.errs.push(e.message));
 await page.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
 if(seed) await page.addInitScript(s=>{ if(!localStorage.getItem('seeded')){localStorage.setItem('seeded','1'); for(const k in s) localStorage.setItem('belegbuch:'+k,JSON.stringify(s[k]));}},seed);
 await page.goto(F); await page.waitForSelector('#syncInfo', { state: 'attached' }); return page; }
const save=async(page,name)=>{ await nav(page, 'sicherung'); const [d]=await Promise.all([page.waitForEvent('download'),page.click('[data-act="sync-save"]')]); await d.saveAs(name); return d.suggestedFilename(); };
const load=async(page,name,keep)=>{ await nav(page, 'sicherung'); await page.evaluate(()=>{document.querySelector('#syncMsg').textContent='';}); await page.setInputFiles('#syncFile',name); await page.waitForFunction(()=>/Abgleich:|keine|nicht/.test(document.querySelector('#syncMsg').textContent)||!document.querySelector('#syncAsk').hidden); if(!(await page.isHidden('#syncAsk'))){ page.asked=(await page.textContent('#syncAsk')); await page.click(keep?'#syncKeep':'#syncDel'); await page.waitForFunction(()=>/Abgleich:/.test(document.querySelector('#syncMsg').textContent)); } return page.textContent('#syncMsg'); };
const ids=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('belegbuch:belege')).map(b=>b.id+'='+b.vendor).sort().join(', '));
const newBeleg=async(p,v)=>{ await nav(p, 'belege'); await p.click('#fab'); await p.fill('#f-vendor',v); await p.fill('#f-gross','12,50'); await p.click('[data-act="save"]'); await p.waitForTimeout(300); await nav(p, 'uebersicht'); };
(async()=>{ const b=await chromium.launch(); let bad=0; const assert=(ok,msg)=>{ console.log((ok?'ok   ':'FALSCH ')+msg); if(!ok) process.exitCode=1; };
 // Abgleich fragt vor dem Löschen: „Behalten“ bringt den Eintrag zurück, „Entfernen“ löscht ihn.
 const A=await dev(b,{belege:[{id:'x1',date:'2026-11-10',vendor:'Würth',gross:10,vat:19,cat:'Material',pay:'Bar',_t:1},{id:'x2',date:'2026-11-11',vendor:'Famila',gross:3,vat:19,cat:'Material',pay:'Bar',_t:1}]});
 const B=await dev(b,null); const f1=TMP+'/al1.json', f2=TMP+'/al2.json', f3=TMP+'/al3.json', f4=TMP+'/al4.json';
 await save(A,f1); await load(B,f1);
 const delOn=async(p,v)=>{ await nav(p,'belege'); await p.click(`#belegeList article:has-text("${v}")`); await p.click('#sheet [data-act="delete"]'); await p.click('#sheet [data-act="delete"]'); await p.waitForTimeout(300); };
 await delOn(B,'Famila'); await save(B,f2);
 const m1=await load(A,f2,true);
 assert(/Beleg: Famila · 11\.11\.2026/.test(A.asked||'') && /1 Eintrag wurde auf dem anderen Gerät gelöscht/.test(A.asked||''), 'Rückfrage nennt den Beleg: '+(A.asked||'').slice(0,90));
 assert(/0 entfernt, 1 behalten/.test(m1) && /x2=Famila/.test(await ids(A)), '„Behalten“: Beleg bleibt');
 await save(A,f3); await load(B,f3);
 assert(/x2=Famila/.test(await ids(B)), 'behaltener Beleg kommt aufs andere Gerät zurück');
 await delOn(B,'Famila'); await save(B,f4); A.asked=null;
 const m2=await load(A,f4,false);
 assert(/1 entfernt/.test(m2) && !/x2=/.test(await ids(A)), '„Entfernen“: Beleg gelöscht');
 console.log('Fehler:', (A.errs.concat(B.errs)).join('|')||'keine'); await b.close(); })();
