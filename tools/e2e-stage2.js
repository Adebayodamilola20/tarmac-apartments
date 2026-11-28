// Stage 2 front-desk journey against `next dev`/`next start` + the Convex dev deployment. Starts from an empty database.
// Run: cd tools && node e2e-stage2.js   (reads ../.env.test.local for the manager login)
const puppeteer = require('puppeteer'); const fs = require('fs'); const path = require('path');
const env = Object.fromEntries(fs.readFileSync(path.join(__dirname, '../.env.test.local'), 'utf8').split('\n').filter(l => l.includes('=') && !l.startsWith('#')).map(l => l.split('=')));
const A = process.env.APP || 'http://localhost:3000';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const lagos = n => new Date(Date.now() + 3600e3 + n * 864e5).toISOString().slice(0, 10);
(async () => {
  const b = await puppeteer.launch({ headless: 'new' }); const p = await b.newPage(); await p.setViewport({ width: 1440, height: 900 });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const txt = s => p.evaluate(s => document.querySelector(s)?.innerText ?? '', s);
  const waitText = async (s, re, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (re.test(await txt(s))) return true; await sleep(150); } return false; };
  const go = async u => { for (let i = 0; i < 2; i++) { try { await p.goto(A + u, { waitUntil: 'networkidle0', timeout: 60000 }); await p.waitForSelector('main h1', { timeout: 30000 }); await sleep(700); return; } catch (e) { if (i) throw e; } } };
  const click = async s => { await p.waitForSelector(s, { timeout: 15000 }); await p.click(s); await sleep(500); };
  const setVal = (sel, v) => p.evaluate((sel, v) => { const el = document.querySelector(sel); const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set; set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, sel, v);
  const btn = async (label) => { const x = `xpath/.//*[self::button or self::a][normalize-space()="${label}"]`; await p.waitForSelector(x, { timeout: 20000 }); await (await p.$$(x))[0].click(); await sleep(500); };
  const closed = async () => { await p.waitForFunction(() => !document.querySelector('.scrim'), { timeout: 8000 }).catch(() => {}); await sleep(300); };
  const book = async (name, from, to, dep) => {
    await click('.pagehead .btn.go'); await p.waitForSelector('#rname'); await p.waitForFunction(() => document.querySelectorAll('#rapt option').length >= 1);
    await p.type('#rname', name); await p.type('#rphone', '0903 295 0785'); await setVal('#rfrom', from); await setVal('#rto', to);
    if (dep) await p.type('#rdep', String(dep));
    await waitText('#rcheck', /is free/); await click('#rsave'); const t = await waitText('#toast', new RegExp('Booked .* for ' + name)); await closed(); return t;
  };

  await p.goto(A + '/login', { waitUntil: 'networkidle0' }); await p.type('input[type=email]', env.MANAGER_EMAIL); await p.type('input[type=password]', env.MANAGER_PASS); await p.click('button.btn.go');
  await p.waitForFunction(() => location.pathname === '/today', { timeout: 20000 }); ok(true, 'manager lands on Today');
  const nav = await txt('.nav'); ok(/Today/.test(nav) && /Guests/.test(nav) && /Payments/.test(nav), 'menu: ' + nav.replace(/\n/g, ', '));

  // set up: apartment + housekeeper
  await go('/apartments'); await click('.empty-start .btn.go'); await p.waitForSelector('#aname');
  await p.type('#aname', 'Test Flat'); await p.type('#atype', 'Studio'); await p.type('#arate', '50000'); await p.type('#awknd', '60000'); await click('#asave');
  ok(await waitText('#toast', /Test Flat added/), 'apartment added'); await closed();
  await go('/settings'); await click('.pagehead .btn.go'); await p.waitForSelector('#sname');
  await p.type('#sname', 'Test Housekeeper'); await p.select('#srole', '0'); await p.type('#semail', 'hk@onboard.test'); await p.type('#spass', 'hkpass123'); await click('#ssave');
  ok(await waitText('#toast', /can now sign in/), 'housekeeper added'); await closed();

  // book for today with a ₦10,000 deposit
  await go('/today'); ok(await book('Ada Guest', lagos(0), lagos(2), 10000), 'booked Ada for today with a deposit');
  ok(await waitText('main', /Ada Guest/), 'Ada shows under Arrivals');

  // check in: ID required, full payment rule enforced
  await click('[data-checkin]'); await p.waitForSelector('#cidn');
  ok(/clean and ready/.test(await txt('.sheet')), 'check-in says the apartment is ready');
  await click('#docheckin'); ok(await waitText('.sheet .msg.bad', /ID number/), 'ID number is required');
  await p.type('#cidn', 'A1234567'); await setVal('#camt', '5000'); await click('#docheckin');
  ok(await waitText('.sheet .msg.bad', /still owed.*full payment/), 'full-payment-first rule blocks a part payment: ' + (await txt('.sheet .msg.bad')));
  const bal = (await txt('.sheet')).match(/Balance\s*₦([\d,]+)/)[1].replace(/,/g, '');
  await setVal('#camt', bal); await click('#docheckin');
  ok(await waitText('#toast', /checked in to Test Flat/), 'checked in: ' + (await txt('#toast')).replace(/\n/g, ' · ')); await closed();

  // check out: extras come out of the caution deposit, cleaning job goes to the housekeeper
  await go('/reservations'); await p.click('.tabs button:nth-child(2)'); await sleep(800);
  ok(await waitText('main', /In house/), 'Ada is In house');
  await go('/apartments'); ok(await waitText('main', /Occupied/), 'Test Flat shows Occupied');
  await go('/reservations'); await p.click('.tabs button:nth-child(2)'); await sleep(800);
  await btn('Check out'); await p.waitForSelector('#oext');
  ok(await p.$eval('#obtn', e => e.disabled), 'Check out is locked until the inspection is ticked');
  for (const el of await p.$$('[data-cocheck]')) { await el.click(); await sleep(100); }
  await p.type('#oext', '5000'); await p.type('#oextw', 'laundry'); await sleep(300);
  const sum = (await txt('#osum')).replace(/\n/g, ' | '); const stay = +sum.match(/Stay total \| ₦([\d,]+)/)[1].replace(/,/g, ''); ok(/Taken from caution \| ₦5,000/.test(sum) && /Refund to guest \| ₦45,000/.test(sum), 'extras taken from caution, refund ₦45,000: ' + sum);
  await click('#obtn'); ok(await waitText('#toast', /checked out\. Cleaning job sent to Test/), 'checked out: ' + (await txt('#toast')).replace(/\n/g, ' · ')); await closed();
  await go('/apartments'); ok(await waitText('main', /Being cleaned/), 'Test Flat shows Being cleaned');
  await go('/today'); ok(await waitText('main', /Test Flat · Checkout clean/), 'cleaning job shows on Today');

  // receipt
  await go('/reservations'); await p.click('.tabs button:nth-child(3)'); await sleep(800);
  await click('a[href^="/receipt/"]'); await p.waitForSelector('.receipt-card', { timeout: 15000 }); await sleep(800);
  const rc = await txt('.receipt-card'); const want = '₦' + (stay + 5000).toLocaleString('en-NG'); ok(new RegExp('Total\\s*' + want).test(rc) && /From caution/.test(rc) && /Balance\s*₦0/.test(rc), `receipt shows total ${want} (stay + ₦5,000 laundry), caution and ₦0 balance`);
  await p.screenshot({ path: path.join(__dirname, 'shots/s2-receipt.png'), fullPage: true });

  // record a payment on a booking due tomorrow
  await p.evaluate(() => document.querySelector('.scrim')?.remove());
  await go('/apartments'); await click('.pagehead .btn.go');
  await p.waitForSelector('#rname'); await p.waitForFunction(() => document.querySelectorAll('#rapt option').length >= 1);
  await p.type('#rname', 'Bola Guest'); await p.type('#rphone', '0803 111 2222'); await setVal('#rfrom', lagos(1)); await setVal('#rto', lagos(2)); await waitText('#rcheck', /is free/); await click('#rsave'); await waitText('#toast', /Booked/); await closed();
  await go('/payments'); ok(await waitText('main', /Bola Guest/), 'Bola shows under Owed');
  await btn('Record'); await p.waitForSelector('#pamt');
  await setVal('#pamt', '20000'); await click('#dopay'); ok(await waitText('#toast', /₦20,000 recorded for Bola Guest/), 'payment recorded: ' + (await txt('#toast')).replace(/\n/g, ' · ')); await closed();

  // cancel a booking more than 72h away → full refund by policy
  await go('/today'); ok(await book('Chi Guest', lagos(10), lagos(12), 30000), 'booked Chi 10 days out with ₦30,000');
  await go('/reservations'); await waitText('main', /Chi Guest/);
  const rows = await p.$$('tbody tr'); for (const r of rows) { if (/Chi Guest/.test(await r.evaluate(e => e.innerText))) { const c = await r.$('xpath/.//button[normalize-space()="Cancel"]'); await c.click(); break; } }
  await p.waitForSelector('#xamt'); ok(/full refund/.test(await txt('.sheet')) && (await p.$eval('#xamt', e => e.value)) === '30000', 'cancel policy: >72h = full refund ₦30,000');
  await click('#docancel'); ok(await waitText('#toast', /cancelled\. Test Flat is free again/), 'cancelled: ' + (await txt('#toast')).replace(/\n/g, ' · ')); await closed();

  // guests + book again
  await go('/guests'); ok(await waitText('main', /Ada Guest/) && /3 guests/.test(await txt('.pagehead')), 'Guests lists 3 guests');
  await p.waitForSelector('tbody tr', { timeout: 20000 }); const rowsG = await p.$$('tbody tr'); for (const r of rowsG) if (/Ada Guest/.test(await r.evaluate(e => e.innerText))) { await r.click(); break; }
  ok(await waitText('.sheet', /NIN A1234567/), 'guest card shows the ID recorded at check-in');
  await btn('Book again');
  await p.waitForSelector('#rname'); await sleep(600); ok((await p.$eval('#rname', e => e.value)) === 'Ada Guest', 'Book again fills in the guest');
  await p.keyboard.press('Escape'); await closed();

  // rules + messages
  await go('/settings'); ok(await waitText('main', /Thanks for staying with us, Ada/), 'messages outbox has the check-out receipt message');
  await p.waitForSelector('.toggle'); await p.click('.toggle'); await sleep(200); await btn('Save');
  ok(await waitText('#toast', /Rules saved/), 'rules saved');
  await p.click('.toggle'); await sleep(200); await btn('Save'); await sleep(800);

  // overflow sweep
  for (const w of [320, 390, 768, 1024, 1440, 1920]) for (const u of ['/today', '/reservations', '/apartments', '/guests', '/payments', '/settings']) {
    await p.setViewport({ width: w, height: 900 }); try { await go(u); } catch { ok(false, `page did not load: ${u} at ${w}px`); continue; }
    const sw = await p.evaluate(() => document.documentElement.scrollWidth); if (sw > w) ok(false, `overflow ${w}px ${u} (${sw})`);
  }
  console.log('DONE overflow sweep (6 widths × 6 screens)');
  for (const [n, u, w] of [['s2-today-1440', '/today', 1440], ['s2-today-390', '/today', 390], ['s2-payments-1440', '/payments', 1440], ['s2-guests-390', '/guests', 390], ['s2-res-1440', '/reservations', 1440], ['s2-settings-1440', '/settings', 1440]]) {
    await p.setViewport({ width: w, height: 900 }); await go(u); await sleep(600); await p.screenshot({ path: path.join(__dirname, 'shots', n + '.png'), fullPage: true });
  }
  ok(errs.length === 0, 'no browser errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
