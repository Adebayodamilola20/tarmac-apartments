// Headless test of the real app (Stage 1). Runs against a local `npm run dev` and the Convex dev deployment.
// Run: cd tools && npm i puppeteer && mkdir -p shots
//      APP=http://localhost:3123 NEXT_PUBLIC_CONVEX_URL=… MANAGER_EMAIL=… MANAGER_PASS=… node e2e-app.js
const path = require('path');
const puppeteer = require('puppeteer');
const { ConvexHttpClient } = require('../node_modules/convex/dist/cjs/browser/index.js');

const APP = process.env.APP || 'http://localhost:3123';
const CONVEX = process.env.NEXT_PUBLIC_CONVEX_URL;
const { MANAGER_EMAIL, MANAGER_PASS } = process.env;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = n => path.join(__dirname, 'shots', 'app-' + n + '.png');
const lagos = n => new Date(Date.now() + 3600e3 + n * 864e5).toISOString().slice(0, 10);
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };

(async () => {
  const b = await puppeteer.launch({ headless: 'new' });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.setViewport({ width: 1440, height: 900 });
  const txt = s => p.evaluate(s => document.querySelector(s)?.innerText ?? '', s);
  const waitText = async (s, re, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (re.test(await txt(s))) return true; await sleep(150); } return false; };
  const setDate = (sel, v) => p.evaluate((sel, v) => { const el = document.querySelector(sel); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); }, sel, v);
  const login = async (email, pass) => {
    await p.goto(APP + '/login', { waitUntil: 'networkidle0' });
    await p.type('input[type=email]', email); await p.type('input[type=password]', pass);
    await p.click('button.btn.go');
  };
  const openSheet = async (sel) => { await p.waitForSelector('.pagehead .btn.go', { timeout: 15000 }); for (let i = 0; i < 5; i++) { await p.click('.pagehead .btn.go'); try { await p.waitForSelector(sel, { timeout: 2000 }); await sleep(300); return; } catch {} } throw new Error('sheet did not open'); };
  const signOut = async () => { await p.evaluate(() => localStorage.clear()); };

  // Signed out → sign-in page
  await p.goto(APP + '/apartments', { waitUntil: 'networkidle0' }); await sleep(800);
  ok(p.url().endsWith('/login'), 'signed-out visitor is sent to sign in');

  // Manager signs in, lands on Apartments
  await login(MANAGER_EMAIL, MANAGER_PASS);
  ok(await waitText('main', /Right now/, 20000), 'manager lands on Apartments');
  const token = await p.evaluate(() => localStorage.getItem('tla-session'));
  ok(await waitText('.cal', /Apartment 1/), 'calendar shows the 8 sample apartments');
  await p.screenshot({ path: shot('apartments-1440'), fullPage: true });

  // New reservation: free dates
  const conv = new ConvexHttpClient(CONVEX);
  await p.waitForFunction(() => document.querySelectorAll('.calrow').length >= 9, { timeout: 15000 });
  const apt3 = await conv.query('apartments:list', { token }).then(l => l.find(a => a.name === 'Apartment 3')._id);
  // Find two free nights for Apartment 3 (earlier test runs leave bookings behind), with a free night after for the clash test.
  let off = 1;
  while ((await conv.query('reservations:check', { token, aptId: apt3, from: lagos(off), to: lagos(off + 4), today: lagos(0) })).kind !== 'free') off++;
  const before = (await conv.query('reservations:list', { token, tab: 'all' })).rows;
  const from = lagos(off), to = lagos(off + 2), guest = 'Test Guest ' + Date.now().toString().slice(-4);
  await openSheet('#rname');
  await p.waitForFunction(() => document.querySelectorAll('#rapt option').length >= 8, { timeout: 10000 });
  await p.type('#rname', guest); await p.type('#rphone', '0903 295 0785');
  await p.select('#rapt', apt3); await setDate('#rfrom', from); await setDate('#rto', to);
  ok(await waitText('#rcheck', /is free/), 'live check says Apartment 3 is free');
  console.log('  price:', (await txt('#rcheck')).replace(/\n/g, ' | '));
  await p.screenshot({ path: shot('newres-free') });
  await p.click('#rsave');
  ok(await waitText('#toast', /Booked Apartment 3/), 'booking saved: ' + (await txt('#toast')).replace(/\n/g, ' · '));
  await sleep(600);

  const after = (await conv.query('reservations:list', { token, tab: 'all' })).rows;
  ok(before.every(r => after.find(a => a.ref === r.ref).guest === r.guest), 'earlier guests keep their names (same phone, different name = new guest)');

  // Same apartment, overlapping dates → blocked, with free alternatives
  await openSheet('#rname');
  await p.waitForFunction(() => document.querySelectorAll('#rapt option').length >= 8, { timeout: 10000 });
  await p.type('#rname', 'Clash Test');
  await p.select('#rapt', apt3); await setDate('#rfrom', lagos(off + 1)); await setDate('#rto', lagos(off + 3));
  ok(await waitText('#rcheck', /already booked/), 'overlap is blocked: ' + (await txt('#rcheck')).split('\n')[0]);
  ok(await p.$eval('#rsave', e => e.disabled), 'Save is disabled while it clashes');
  ok((await p.$$('.alts button')).length > 0, 'free alternatives are offered');
  await p.screenshot({ path: shot('newres-clash') });
  await p.click('.alts button');
  ok(await waitText('#rcheck', /is free/), 'tapping an alternative makes it free');
  await p.click('.sheet .x'); await sleep(400);

  // Back-to-back stay (check-out day = next check-in) is allowed
  const chk = await conv.query('reservations:check', { token, aptId: apt3, from: to, to: lagos(off + 4), today: lagos(0) });
  ok(chk.kind === 'free', 'check-out day can be the next guest\'s check-in day');

  // Server refuses a double booking even if the screen is bypassed
  let blocked = false;
  try { await conv.mutation('reservations:create', { token, guestName: 'Bypass', phone: '', aptId: apt3, from, to, source: 'Phone', deposit: 0, depositMethod: 'Transfer' }); }
  catch (e) { blocked = /already booked/.test(e.data || e.message); }
  ok(blocked, 'server rejects a double booking sent directly');

  // Reservations list
  await p.goto(APP + '/reservations', { waitUntil: 'networkidle0' });
  ok(await waitText('main', new RegExp(guest)), 'new booking is in Reservations (after a full page reload, still signed in)');
  await p.screenshot({ path: shot('reservations-1440'), fullPage: true });

  // Settings: add a security guard
  const secEmail = `guard${Date.now().toString().slice(-5)}@test.tarmac`, secPass = 'guard-test-' + Math.random().toString(36).slice(2, 8);
  await p.goto(APP + '/settings', { waitUntil: 'networkidle0' }); await sleep(600);
  await openSheet('#sname');
  await p.type('#sname', 'Test Guard'); await p.select('#srole', '1'); await p.type('#semail', secEmail); await p.type('#spass', secPass);
  await p.click('#ssave');
  ok(await waitText('#toast', /can now sign in/), 'manager added a security guard');
  await p.screenshot({ path: shot('settings-1440'), fullPage: true });

  // Overflow sweep
  const views = ['/apartments', '/reservations', '/settings', '/today'];
  for (const w of [320, 375, 414, 600, 768, 900, 1024, 1280, 1440, 1920]) for (const v of views) {
    await p.setViewport({ width: w, height: 900 }); await p.goto(APP + v, { waitUntil: 'networkidle0' }); await sleep(500);
    const sw = await p.evaluate(() => document.documentElement.scrollWidth);
    if (sw > w) ok(false, `overflow at ${w}px on ${v} (${sw})`);
  }
  console.log('DONE overflow sweep (10 widths)');
  for (const [n, v, w] of [['apartments-390', '/apartments', 390], ['apartments-768', '/apartments', 768], ['reservations-390', '/reservations', 390]]) {
    await p.setViewport({ width: w, height: 900 }); await p.goto(APP + v, { waitUntil: 'networkidle0' });
    await p.waitForSelector('main h1', { timeout: 15000 }); await sleep(1200);
    await p.screenshot({ path: shot(n), fullPage: true });
  }
  await p.setViewport({ width: 390, height: 844 }); await p.goto(APP + '/apartments', { waitUntil: 'networkidle0' }); await sleep(700);
  await openSheet('#rname'); await sleep(400); await p.screenshot({ path: shot('newres-390') });
  await p.setViewport({ width: 1440, height: 900 });

  // Guard: own screens only, server refuses manager data
  await signOut();
  await login(secEmail, secPass);
  await p.waitForFunction(() => location.pathname === '/gate', { timeout: 20000 }).catch(() => {});
  ok(p.url().endsWith('/gate'), 'guard lands on Gate');
  await p.goto(APP + '/apartments', { waitUntil: 'networkidle0' }); await sleep(1200);
  ok(p.url().endsWith('/gate'), 'guard is turned away from Apartments');
  const secToken = await p.evaluate(() => localStorage.getItem('tla-session'));
  let denied = false;
  try { await conv.query('apartments:board', { token: secToken, from: lagos(0), days: 14 }); } catch (e) { denied = /access/.test(e.data || e.message); }
  ok(denied, 'server refuses manager data to the guard');
  denied = false;
  try { await conv.mutation('reservations:create', { token: secToken, guestName: 'X', phone: '', aptId: apt3, from: lagos(20), to: lagos(21), source: 'Phone', deposit: 0, depositMethod: 'Transfer' }); } catch (e) { denied = /access/.test(e.data || e.message); }
  ok(denied, 'server refuses a booking from the guard');

  // Lockout after 5 wrong passwords
  await signOut();
  let last = '';
  for (let i = 0; i < 6; i++) { await login(secEmail, 'wrong-password'); await waitText('.msg.bad', /./); last = await txt('.msg.bad'); }
  ok(/locked/.test(last), 'account locks after 5 wrong tries: ' + last);
  await login(secEmail, secPass); await waitText('.msg.bad', /./);
  ok(/locked/.test(await txt('.msg.bad')), 'right password is refused while locked');
  await p.screenshot({ path: shot('login-locked') });
  await p.setViewport({ width: 390, height: 844 }); await p.screenshot({ path: shot('login-390') });

  ok(errs.length === 0, 'no browser errors' + (errs.length ? ': ' + JSON.stringify(errs.slice(0, 5)) : ''));
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
