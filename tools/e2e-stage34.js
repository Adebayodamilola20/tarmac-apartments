// Stages 3–4: housekeeper, security and Director, run as each role. Starts from an empty database.
// Run: cd tools && node e2e-stage34.js   (reads ../.env.test.local)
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
  const go = async u => { for (let i = 0; i < 2; i++) { try { await p.goto(A + u, { waitUntil: 'networkidle0', timeout: 60000 }); await p.waitForSelector('main h1', { timeout: 30000 }); await sleep(800); return; } catch (e) { if (i) throw e; } } };
  const click = async s => { await p.waitForSelector(s, { timeout: 15000 }); await p.click(s); await sleep(500); };
  const btn = async (label) => { const x = `xpath/.//*[self::button or self::a][normalize-space()="${label}"]`; await p.waitForSelector(x, { timeout: 15000 }).catch(() => { throw new Error('no button ' + label); }); await (await p.$$(x))[0].click(); await sleep(500); };
  const setVal = (sel, v) => p.evaluate((sel, v) => { const el = document.querySelector(sel); const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set; set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, sel, v);
  const closed = async () => { await p.waitForFunction(() => !document.querySelector('.scrim'), { timeout: 8000 }).catch(() => {}); await sleep(300); };
  const login = async (email, pass, home) => {
    await p.evaluate(() => localStorage.clear()).catch(() => {}); await p.goto(A + '/login', { waitUntil: 'networkidle0' });
    await p.type('input[type=email]', email); await p.type('input[type=password]', pass); await p.click('button.btn.go');
    await p.waitForFunction(h => location.pathname === h, { timeout: 40000 }, home).catch(async e => { await p.screenshot({ path: path.join(__dirname, 'shots/login-fail.png') }); throw new Error('login as ' + email + ' did not reach ' + home + ': ' + (await txt('.msg.bad'))); }); await sleep(800);
  };
  const addStaff = async (name, roleIdx, email, pass) => {
    await go('/settings'); await click('.pagehead .btn.go'); await p.waitForSelector('#sname');
    await p.type('#sname', name); await p.select('#srole', String(roleIdx)); await p.type('#semail', email); await p.type('#spass', pass); await click('#ssave');
    const r = await waitText('#toast', /can now sign in/); await closed(); return r;
  };

  // --- manager sets up and checks a guest in
  await login(env.MANAGER_EMAIL, env.MANAGER_PASS, '/today');
  ok(/Housekeeping/.test(await txt('.nav')) && /Expenses/.test(await txt('.nav')) && /Reports/.test(await txt('.nav')), 'manager menu is the full prototype set: ' + (await txt('.nav')).replace(/\n/g, ', '));
  await go('/apartments'); await click('.empty-start .btn.go'); await p.waitForSelector('#aname');
  await p.type('#aname', 'Flat A'); await p.type('#atype', '1 bedroom'); await p.type('#arate', '80000'); await click('#asave'); await waitText('#toast', /added/); await closed();
  ok(await addStaff('Grace Housekeeper', 0, 'grace@onboard.test', 'gracepass1'), 'housekeeper added');
  ok(await addStaff('Musa Guard', 1, 'musa@onboard.test', 'musapass1'), 'day guard added');
  await go('/today'); await click('.pagehead .btn.go'); await p.waitForSelector('#rname'); await p.waitForFunction(() => document.querySelectorAll('#rapt option').length >= 1);
  await p.type('#rname', 'Kemi Guest'); await p.type('#rphone', '0809 773 6610'); await setVal('#rfrom', lagos(0)); await setVal('#rto', lagos(1)); await waitText('#rcheck', /is free/); await click('#rsave'); await waitText('#toast', /Booked/); await closed();
  await go('/housekeeping'); ok(await waitText('main', /Grace Housekeeper/), 'Housekeeping page lists Grace');

  // --- guard: arrived, visitor with car, problem, handover
  await login('musa@onboard.test', 'musapass1', '/gate');
  ok(await waitText('main', /Kemi Guest/), 'guard sees Kemi expected');
  await btn('Arrived'); ok(await waitText('#toast', /Kemi Guest arrived/), 'guard logs Kemi arrived');
  await click('#g-visitor'); await p.waitForSelector('#vname'); await p.type('#vname', 'Peter Ali'); await p.select('#vapt', 'Flat A'); await p.type('#vwhy', 'delivery'); await p.type('#vplate', 'abc 123 xy'); await click('#gsave');
  ok(await waitText('#toast', /Peter Ali logged in/) && /ABC 123 XY/.test(await txt('#toast')), 'visitor logged with car plate'); await closed();
  ok(await waitText('main', /Peter Ali visiting Flat A/), 'visitor shows as on site');
  await btn('Left'); ok(await waitText('#toast', /Peter Ali left/), 'visitor marked as left');
  await click('#g-incident'); await p.waitForSelector('#itext'); await p.type('#itext', 'Gate light not working'); await p.type('#iwhere', 'main gate'); await p.type('#iaction', 'told maintenance'); await click('#gsave');
  ok(await waitText('#toast', /Problem reported/), 'guard reported a problem'); await closed();
  await click('#g-handover'); await p.waitForSelector('#hnote'); await p.type('#hnote', 'Quiet day. Gate light still off.'); await click('#gsave');
  ok(await waitText('#toast', /Shift ended/), 'guard ended shift with a handover note'); await closed();
  await p.screenshot({ path: path.join(__dirname, 'shots/s3-gate-1440.png'), fullPage: true });
  await go('/log'); ok(await waitText('main', /Vehicle[\s\S]*Handover|Handover[\s\S]*Vehicle/), 'full log has the vehicle and handover');
  await go('/today').catch(() => {}); ok(p.url().endsWith('/gate'), 'guard can\'t open the manager\'s Today');

  // --- manager sees it at the gate, checks Kemi in and out
  await login(env.MANAGER_EMAIL, env.MANAGER_PASS, '/today');
  ok(await waitText('main', /At the gate/), 'manager sees Kemi "At the gate"');
  ok(/Gate light not working/.test(await txt('main')), 'manager sees the guard\'s problem');
  await click('[data-checkin]'); await p.waitForSelector('#cidn'); await p.type('#cidn', 'NIN998877'); await click('#docheckin'); ok(await waitText('#toast', /checked in/), 'manager checked Kemi in: ' + ((await txt('#toast')) || (await txt('.sheet .msg.bad')) || (await txt('.sheet')).slice(0, 200)).replace(/\n/g, ' · ')); await closed();
  await go('/reservations'); await p.click('.tabs button:nth-child(2)'); await sleep(800); await btn('Check out'); await p.waitForSelector('#oext');
  for (const el of await p.$$('[data-cocheck]')) { await el.click(); await sleep(100); }
  await click('#obtn'); ok(await waitText('#toast', /Cleaning job sent to Grace/), 'check-out sent the cleaning job to Grace'); await closed();

  // --- housekeeper: checklist → ready, report problem
  await login('grace@onboard.test', 'gracepass1', '/jobs');
  ok(await waitText('main', /Flat A/) && /Checkout clean/.test(await txt('main')), 'Grace sees the Flat A checkout clean');
  ok(await p.$eval('xpath/.//button[normalize-space()="Tick every item to finish"]', e => e.disabled).catch(() => false), 'finish is locked until every item is ticked');
  const n = (await p.$$('.check')).length;
  for (let i = 0; i < n; i++) { const cs = await p.$$('.check'); await cs[i].click(); await sleep(250); }
  await p.waitForSelector('#finish', { timeout: 10000 }); await click('#finish');
  ok(await waitText('#toast', /Flat A is ready for guests/), 'Grace finished: Flat A is ready');
  await btn('Report a problem'); await p.waitForSelector('#ptext'); await p.type('#ptext', 'Shower is leaking'); await click('#psave');
  ok(await waitText('#toast', /Problem reported/), 'Grace reported a problem'); await closed();
  await p.setViewport({ width: 390, height: 844 }); await go('/jobs'); await p.screenshot({ path: path.join(__dirname, 'shots/s3-jobs-390.png'), fullPage: true }); await p.setViewport({ width: 1440, height: 900 });

  // --- manager: apartment ready, expense over the limit
  await login(env.MANAGER_EMAIL, env.MANAGER_PASS, '/today');
  await go('/apartments'); ok(await waitText('tbody', /Ready/), 'manager sees Flat A Ready again');
  await go('/expenses'); await click('.pagehead .btn.go'); await p.waitForSelector('#ewhat');
  await p.select('#ecat', 'Maintenance'); await p.type('#ewhat', 'Replace AC unit'); await p.type('#eamt', '185000'); await click('#esave');
  ok(await waitText('#toast', /Sent to the Director for approval/), 'expense over ₦100,000 goes to the Director'); await closed();
  await click('.pagehead .btn.go'); await p.waitForSelector('#ewhat'); await p.select('#ecat', 'Diesel'); await p.type('#ewhat', 'Generator diesel'); await p.type('#eamt', '40000'); await click('#esave');
  ok(await waitText('#toast', /Expense added/), 'small expense is approved straight away'); await closed();
  ok(/Waiting for Director/.test(await txt('main')), 'big expense shows "Waiting for Director"');

  // --- Director
  await login(env.DIRECTOR_EMAIL, env.DIRECTOR_PASS, '/overview');
  const nav = await txt('.nav'); ok(/Overview/.test(nav) && /Reports/.test(nav) && /Approvals/.test(nav), 'Director menu: ' + nav.replace(/\n/g, ', '));
  await waitText('main', /Your staff right now/, 20000); await waitText('main', /Replace AC unit/, 10000); const ov = await txt('main');
  ok(/Waiting for your approval/.test(ov) && /Replace AC unit/.test(ov), 'Director sees the approval waiting');
  ok(/Shower is leaking/.test(ov) && /Gate light not working/.test(ov), 'Director sees both problems reported today');
  ok(/Grace Housekeeper/.test(ov) && /Musa Guard/.test(ov), 'Director sees staff right now');
  ok(/₦80,000/.test(ov), 'Director sees money in today (₦80,000)');
  await p.screenshot({ path: path.join(__dirname, 'shots/s4-overview-1440.png'), fullPage: true });
  await btn('Approve'); ok(await waitText('#toast', /Approved: Replace AC unit/), 'Director approved the expense');
  await go('/reports'); await btn('Today'); await waitText('.kpis', /Money in/, 20000); await sleep(1500);
  const rep = (await txt('.kpis')).replace(/\n/g, ' | ');
  ok(/Money in \| ₦80,000/.test(rep) && /Expenses \| ₦225,000/.test(rep) && /Occupancy \| 100%/.test(rep), 'Reports today: ' + rep);
  await p.screenshot({ path: path.join(__dirname, 'shots/s4-reports-1440.png'), fullPage: true });
  await go('/reservations').catch(() => {}); ok(p.url().endsWith('/overview'), 'Director is kept to their own screens');

  // --- overflow sweep, every role
  const sweep = async (pages) => { for (const w of [320, 390, 768, 1024, 1440, 1920]) for (const u of pages) { await p.setViewport({ width: w, height: 900 }); try { await go(u); } catch { ok(false, `page did not load: ${u} at ${w}px (now on ${new URL(p.url()).pathname})`); continue; } const sw = await p.evaluate(() => document.documentElement.scrollWidth); if (sw > w) ok(false, `overflow ${w}px ${u} (${sw})`); } };
  await sweep(['/overview', '/reports', '/approvals']);
  await p.setViewport({ width: 390, height: 844 }); await go('/overview'); await p.screenshot({ path: path.join(__dirname, 'shots/s4-overview-390.png'), fullPage: true });
  await login(env.MANAGER_EMAIL, env.MANAGER_PASS, '/today'); await sweep(['/housekeeping', '/expenses', '/reports']);
  await login('musa@onboard.test', 'musapass1', '/gate'); await sweep(['/gate', '/log']);
  await login('grace@onboard.test', 'gracepass1', '/jobs'); await sweep(['/jobs']);
  console.log('DONE overflow sweep (6 widths, every role)');
  ok(errs.length === 0, 'no browser errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close();
})().catch(e => { console.error('FAIL', e.message); process.exit(1); });
