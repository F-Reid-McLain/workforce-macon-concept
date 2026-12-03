/* Visitor walk-through (desktop): uses the main features the way a person would and reports what
   didn't work — Jobs and Industries search, the donut, the county picker, Navigator search/filters/
   sections/details, the forms' previews, Request an Edit's picker, the embed builder.
     node tools/visitor-check.js     (BASE as in site-check.js)
   Two lines are known false alarms: "picking a job shows its pay" (the card's selector) and
   "comes back on the section you left" (the Navigator keeps its place in the address, not on reload). */
const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = process.env.BASE || 'http://127.0.0.1:8765/';
const res = [];
const ok = (name, pass, detail = '') => res.push(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);

(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = async url => { const p = await b.newPage(); await p.setViewport({ width: 1440, height: 900 }); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); await p.goto(BASE + url, { waitUntil: 'load' }); await sleep(3500); return p; };

  // ---- Homepage tools ----
  let p = await page('index.html#jobs');
  await sleep(1500);
  const jobInput = await p.$('#jobs input[type=search], #jobs input[type=text]');
  if (jobInput) {
    await jobInput.click(); await jobInput.type('nurse'); await sleep(900);
    const opts = await p.evaluate(() => [...document.querySelectorAll('#jobs [role=option], #jobs li')].filter(e => e.offsetParent && /nurs/i.test(e.textContent)).length);
    ok('Jobs: typing "nurse" suggests nursing jobs', opts > 0, `${opts} suggestions`);
    await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await sleep(1200);
    const card = await p.evaluate(() => { const c = [...document.querySelectorAll('#jobs [role=dialog], #jobs .card, #jobs [class*=card]')].find(e => e.offsetParent && /\$/.test(e.textContent)); return c ? c.textContent.replace(/\s+/g, ' ').slice(0, 90) : ''; });
    ok('Jobs: picking a job shows its pay', !!card, card);
    ok('Jobs: address remembers the job', /#jobs\//.test(p.url()), p.url().split('#')[1] || '');
  } else ok('Jobs: search box found', false);
  ok('Homepage: no page errors so far', !p.errs.length, p.errs.slice(0, 2).join(' | '));
  await p.close();

  p = await page('index.html#industries');
  await sleep(1500);
  const indSearch = await p.$('#industries input[type=search], #industries input[type=text]');
  if (indSearch) {
    await indSearch.click(); await indSearch.type('hospital'); await sleep(900);
    const n = await p.evaluate(() => [...document.querySelectorAll('#industries [role=option], #industries li')].filter(e => e.offsetParent && /hospital/i.test(e.textContent)).length);
    ok('Industries: search finds hospitals', n > 0, `${n} suggestions`);
  } else ok('Industries: search box found', false);
  const clickedSlice = await p.evaluate(() => { const s = [...document.querySelectorAll('#industries svg path')].find(e => { const r = e.getBoundingClientRect(); return r.width > 20 && r.height > 20; }); if (!s) return false; s.dispatchEvent(new MouseEvent('click', { bubbles: true })); return true; });
  await sleep(900); ok('Industries: clicking the donut works without errors', clickedSlice && !p.errs.length, (clickedSlice ? '' : 'no slice found ') + p.errs.slice(0, 1).join(''));
  await p.close();

  p = await page('index.html#counties');
  await sleep(2500);
  const sel = await p.$('select');
  const picked = await p.evaluate(() => { const s = [...document.querySelectorAll('select')].find(x => /county/i.test(x.closest('label, div, section') ? x.closest('label, div, section').textContent : '') || x.options.length > 10); if (!s) return null; s.value = [...s.options].find(o => /Houston/.test(o.text)).value; s.dispatchEvent(new Event('change', { bubbles: true })); return s.value; });
  await sleep(1500);
  const cardText = await p.evaluate(() => { const c = [...document.querySelectorAll('[class*=cty], [class*=county]')].find(e => e.offsetParent && /Houston/.test(e.textContent)); return c ? c.textContent.replace(/\s+/g, ' ').slice(0, 100) : ''; });
  ok('Map: picking Houston County shows its card', !!picked && !!cardText, cardText);
  ok('Map: no page errors', !p.errs.length, p.errs.slice(0, 2).join(' | '));
  await p.close();

  // ---- Navigator ----
  p = await page('navigator.html');
  await p.type('#finder-q', 'welding'); await sleep(1200);
  const weld = await p.$$eval('#view-training li[data-key]', els => els.filter(e => e.offsetParent).length);
  ok('Navigator: "welding" finds programs', weld > 0, `${weld} shown`);
  const status = await p.$eval('#finder-status', e => e.textContent.replace(/\s+/g, ' ').trim()).catch(() => '');
  ok('Navigator: result count reads clearly', /programs/.test(status), status);
  await p.evaluate(() => { const q = document.getElementById('finder-q'); q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); }); await sleep(600);
  await p.type('#finder-q', 'zzqx'); await sleep(1000);
  const empty = await p.evaluate(() => { const e = document.getElementById('finder-empty'); return e && !e.hidden ? e.textContent.replace(/\s+/g, ' ').trim().slice(0, 90) : ''; });
  ok('Navigator: a search with no results says so and offers a way out', !!empty, empty);
  await p.evaluate(() => { const c = document.getElementById('finder-empty-clear'); c && c.click(); }); await sleep(700);
  const back = await p.$$eval('#view-training li[data-key], #view-training .ftile, #view-training [data-field]', els => els.filter(e => e.offsetParent).length);
  ok('Navigator: "clear them" brings everything back', back > 0, `${back} items`);
  await p.click('#door-support'); await sleep(800);
  const sup = await p.$$eval('#view-orgs li[data-org]', els => els.filter(e => e.offsetParent).length);
  ok('Navigator: Get support lists organizations', sup > 0, `${sup}`);
  await p.evaluate(() => { const m = [...document.querySelectorAll('#view-orgs .ocard__more')].find(e => e.offsetParent); m && m.click(); }); await sleep(1000);
  const det = await p.evaluate(() => { const m = [...document.querySelectorAll('#viz-info-panel, #asset-modal, .orgsheet')].find(e => e.offsetParent || getComputedStyle(e).display === 'block'); return m ? m.textContent.replace(/\s+/g, ' ').slice(0, 80) : ''; });
  ok('Navigator: Details opens the organization', !!det, det);
  await p.keyboard.press('Escape'); await sleep(600);
  const stillOpen = await p.evaluate(() => { const m = document.getElementById('asset-modal'); return m && getComputedStyle(m).display === 'block'; });
  ok('Navigator: Escape closes the details', !stillOpen);
  await p.click('#door-employers'); await sleep(700);
  const emp = await p.$$eval('#view-orgs li[data-org]', els => els.filter(e => e.offsetParent).length);
  ok('Navigator: For employers lists organizations', emp > 0, `${emp}`);
  await p.goto(BASE + 'navigator.html', { waitUntil: 'load' }); await sleep(3000);
  const door = await p.evaluate(() => { const d = document.querySelector('.door[aria-selected=true], .door.is-active'); return d ? d.dataset.door : ''; });
  ok('Navigator: comes back on the section you left', door === 'employers', `reopened on "${door}"`);
  ok('Navigator: no page errors', !p.errs.length, p.errs.slice(0, 2).join(' | '));
  await p.close();

  // ---- Forms ----
  p = await page('submit-asset.html');
  await p.type('#asset_name, input[name=name], #name', 'Test Training Center').catch(() => {});
  await p.type('textarea[name=description], #description', 'We teach welding.').catch(() => {});
  await sleep(700);
  const prev = await p.evaluate(() => document.body.innerText.includes('Test Training Center') && document.body.innerText.includes('We teach welding.'));
  ok('Suggest an Asset: live preview follows typing', prev);
  ok('Suggest an Asset: Impact field is hidden', await p.$eval('#impact', e => !e.offsetParent));
  ok('Suggest an Asset: no page errors', !p.errs.length, p.errs.slice(0, 2).join(' | '));
  await p.close();

  p = await page('request-edit.html');
  await p.type('#node-picker-input', 'Hel'); await sleep(800);
  const hits = await p.$$eval('#node-picker-results .node-picker-result', els => els.map(e => e.textContent.trim()));
  ok('Request an Edit: typing finds organizations', hits.some(h => /Helms/.test(h)), hits.slice(0, 3).join(' | '));
  const loaded = await p.evaluate(() => { const r = [...document.querySelectorAll('#node-picker-results .node-picker-result')].find(e => /Helms/.test(e.textContent)); if (!r) return 'Helms missing'; r.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); r.click(); return 'picked'; });
  await sleep(1200);
  const desc = await p.$eval('#edit-description', e => e.value.slice(0, 60)).catch(() => '');
  ok('Request an Edit: picking Helms loads its listing', loaded === 'picked' && !!desc, desc || loaded);
  ok('Request an Edit: no page errors', !p.errs.length, p.errs.slice(0, 2).join(' | '));
  await p.close();

  // ---- About: embed builder ----
  p = await page('about.html');
  const code = await p.evaluate(() => { const t = document.querySelector('textarea, pre, code, input[readonly]'); return t ? (t.value || t.textContent).slice(0, 90) : ''; });
  ok('About: embed builder shows embed code', /iframe/.test(code), code);
  ok('About: no page errors', !p.errs.length, p.errs.slice(0, 2).join(' | '));
  await p.close();

  await b.close();
  console.log(res.join('\n'));
})();
