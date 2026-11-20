const puppeteer = require('puppeteer');
// Run: cd tools && npm i puppeteer && mkdir -p shots && node e2e.js
const URL = 'file://' + require('path').resolve(__dirname, '../prototype/index.html');
const sleep = ms => new Promise(r=>setTimeout(r,ms));
(async () => {
  const b = await puppeteer.launch({headless:'new'});
  const p = await b.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  const open = async (hash,w=1440,h=900) => { await p.setViewport({width:w,height:h}); await p.goto(URL+'#'+hash); await p.reload(); await sleep(350); };
  const txt = s => p.evaluate(s=>document.querySelector(s)?.innerText, s);
  const click = async sel => { await p.click(sel); await sleep(350); };
  await p.goto(URL); await p.evaluate(()=>{localStorage.clear();sessionStorage.clear();});
  // overflow sweep
  const views = ['role=director','role=director&page=rep','role=director&page=approve','role=manager&page=today','role=manager&page=res','role=manager&page=apts','role=manager&page=guests','role=manager&page=hk','role=manager&page=pay','role=manager&page=exp','role=manager&page=rep','role=manager&page=staff','role=housekeeper','role=security','role=security&page=log','role=site'];
  for (const w of [320,375,414,600,768,900,1024,1280,1440,1920]) for (const h of views){ await open(h,w,900); const sw = await p.evaluate(()=>document.documentElement.scrollWidth); if (sw>w) console.log('OVERFLOW',w,h,sw); }
  // flows
  await open('role=manager&page=today');
  await click('[data-act=checkout][data-id="TLA-1044"]');
  for (const el of await p.$$('[data-act=cocheck]')) { await el.click(); await sleep(80); }
  console.log('KEMI SUM:', (await txt('#osum')).replace(/\n/g,' | '));
  await click('#obtn'); console.log('KEMI:', await txt('#toast'));
  await click('[data-act=checkin][data-id="TLA-1046"]'); await p.type('#cidn','A0001'); await click('[data-act=docheckin]'); console.log('FUNKE:', await txt('#toast'));
  await open('role=manager&page=res'); await click('[data-act=cancel][data-id="TLA-1049"]'); console.log('CANCEL SHEET:', (await txt('.sheet')).slice(0,200).replace(/\n/g,' | ')); await click('[data-act=docancel]'); console.log('CANCEL:', await txt('#toast'));
  await open('role=manager&page=exp'); await click('[data-act=newexp]'); await p.type('#ewhat','New generator battery'); await p.type('#eamt','150000'); await click('[data-act=saveexp]'); console.log('EXP:', await txt('#toast'));
  await open('role=director&page=approve'); await click('[data-act=approve]'); console.log('APPROVE:', await txt('#toast'));
  await open('role=security'); await click('[data-act=visitor]'); await p.type('#vname','Ali'); await p.type('#vplate','kja 555 aa'); await click('[data-act=savevisitor]'); console.log('VIS:', await txt('#toast'));
  await click('[data-act=incident]'); await p.type('#itext','Gate light off'); await click('[data-act=saveincident]'); console.log('INC:', await txt('#toast'));
  await open('role=director&page=rep'); console.log('REP:', (await txt('.kpis')).replace(/\n/g,' | '));
  await click('[data-act=reptab][data-id=month]'); console.log('REP M:', (await txt('.kpis')).replace(/\n/g,' | '));
  // screenshots
  for (const [n,h,w] of [['d-1440','role=director',1440],['d-390','role=director',390],['d-768','role=director',768],['hk-1440','role=housekeeper',1440],['hk-390','role=housekeeper',390],['sec-1440','role=security',1440],['rep-1440','role=manager&page=rep',1440],['staff-1440','role=manager&page=staff',1440]]) { await open(h,w,900); await p.screenshot({path:require('path').join(__dirname,'shots',n+'.png'),fullPage:true}); }
  console.log('ERRORS:', JSON.stringify(errs));
  await b.close();
})().catch(e=>{console.error('FAIL',e);process.exit(1)});
