/* Accessibility, by keyboard: skip links, focus rings, focus landing on screen, the menu, the
   Navigator's details dialog (focus in, Tab trapped, Escape, focus back), section tabs (arrow keys),
   the live result count, and labelled required fields.
     node tools/a11y-keys.js
   "focus lands off-screen" on About and the forms is smooth scrolling still moving; re-check with a pause. */
const puppeteer = require('puppeteer-core');
const BASE = process.env.BASE || 'http://127.0.0.1:8765/';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const res = [];
const ok = (name, pass, detail = '') => res.push(`${pass ? 'ok  ' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
const focusInfo = () => {
  const a = document.activeElement; if (!a || a === document.body) return { tag: 'body' };
  const c = getComputedStyle(a), r = a.getBoundingClientRect();
  const ring = (c.outlineStyle !== 'none' && parseFloat(c.outlineWidth) > 0) || (c.boxShadow && c.boxShadow !== 'none');
  return { tag: a.tagName.toLowerCase(), id: a.id, cls: (a.className + '').split(' ')[0], text: (a.innerText || a.value || a.getAttribute('aria-label') || '').trim().slice(0, 40), ring, onScreen: r.bottom > 0 && r.top < innerHeight && r.width > 0 };
};

(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const open = async (u, w = 1440, h = 900) => { const p = await b.newPage(); await p.setViewport({ width: w, height: h }); await p.goto(BASE + u, { waitUntil: 'load' }); await sleep(3500); return p; };

  for (const pg of ['index.html', 'navigator.html', 'about.html', 'submit-asset.html', 'request-edit.html']) {
    const p = await open(pg);
    const stops = [];
    for (let i = 0; i < 12; i++) { await p.keyboard.press('Tab'); await sleep(80); stops.push(await p.evaluate(focusInfo)); }
    const first = stops[0];
    ok(`${pg}: first Tab lands on something useful`, first.tag !== 'body', `${first.tag} "${first.text}"`);
    const skip = stops.find(s => /skip/i.test(s.text));
    ok(`${pg}: has a skip link`, !!skip, skip ? `"${skip.text}"` : 'none in the first 12 stops');
    const noRing = stops.filter(s => s.tag !== 'body' && !s.ring);
    ok(`${pg}: every focused item shows a focus ring`, !noRing.length, noRing.slice(0, 3).map(s => `${s.tag}.${s.cls} "${s.text}"`).join(' | '));
    const hidden = stops.filter(s => s.tag !== 'body' && !s.onScreen);
    ok(`${pg}: focus never lands on something off-screen or invisible`, !hidden.length, hidden.slice(0, 3).map(s => `${s.tag}.${s.cls} "${s.text}"`).join(' | '));
    await p.close();
  }

  // Phone menu by keyboard
  let p = await open('navigator.html', 600, 900);
  await p.focus('#nav-toggle'); await p.keyboard.press('Enter'); await sleep(400);
  const exp = await p.$eval('#nav-toggle', e => e.getAttribute('aria-expanded'));
  ok('Menu button: Enter opens it and it says so (aria-expanded)', exp === 'true', `aria-expanded=${exp}`);
  await p.keyboard.press('Escape'); await sleep(300);
  ok('Menu: Escape closes it', await p.$eval('#nav-toggle', e => e.getAttribute('aria-expanded')) === 'false');
  await p.close();

  // Navigator details dialog
  p = await open('navigator.html');
  await p.click('#door-support'); await sleep(600);
  await p.evaluate(() => [...document.querySelectorAll('#view-orgs .ocard__more')].find(e => e.offsetParent).focus()); await p.keyboard.press('Enter'); await sleep(800);
  const inModal = await p.evaluate(() => { const m = document.getElementById('asset-modal'); return !!m && m.contains(document.activeElement); });
  ok('Details: opening it moves keyboard focus into the dialog', inModal, await p.evaluate(() => document.activeElement.tagName + '.' + document.activeElement.className));
  const role = await p.evaluate(() => { const m = document.querySelector('#asset-modal .modal-content') || document.getElementById('asset-modal'); return [m.getAttribute('role'), m.getAttribute('aria-modal'), m.getAttribute('aria-labelledby')].join(','); });
  ok('Details: announced as a dialog to screen readers', /dialog/.test(role), role);
  const xKey = await p.evaluate(() => { const x = document.querySelector('#asset-modal .close'); return x.tagName + ' tabindex=' + x.getAttribute('tabindex') + ' role=' + x.getAttribute('role') + ' label=' + x.getAttribute('aria-label'); });
  ok('Details: the × is a real button with a name', /^BUTTON/.test(xKey) || (/tabindex=0/.test(xKey) && /label=\w/.test(xKey)), xKey);
  for (let i = 0; i < 25; i++) await p.keyboard.press('Tab');
  const trapped = await p.evaluate(() => document.getElementById('asset-modal').contains(document.activeElement));
  ok('Details: Tab stays inside the open dialog', trapped);
  await p.keyboard.press('Escape'); await sleep(500);
  const back = await p.evaluate(() => document.activeElement && document.activeElement.classList.contains('ocard__more'));
  ok('Details: Escape closes it and focus returns to the Details button', back, await p.evaluate(() => document.activeElement.tagName + '.' + document.activeElement.className));

  // Tabs (Programs / Get support / For employers)
  await p.focus('#door-training'); await p.keyboard.press('ArrowRight'); await sleep(400);
  const arrowed = await p.evaluate(() => document.activeElement.id);
  ok('Navigator sections: arrow keys move between them (they are tabs)', arrowed === 'door-support', `focus on ${arrowed}`);
  await p.close();

  // Program search results reachable by keyboard
  p = await open('navigator.html');
  await p.focus('#finder-q'); await p.keyboard.type('welding'); await sleep(900);
  let reached = false; for (let i = 0; i < 12 && !reached; i++) { await p.keyboard.press('Tab'); reached = await p.evaluate(() => !!document.activeElement.closest('.pcard, li[data-key]')); }
  ok('Programs: results can be reached with Tab after searching', reached);
  const live = await p.evaluate(() => { const s = document.getElementById('finder-status'); return s ? (s.getAttribute('aria-live') || (s.closest('[aria-live]') || {}).getAttribute?.call(s.closest('[aria-live]'), 'aria-live') || '') : 'no status'; });
  ok('Programs: the result count is announced as it changes (aria-live)', !!live && live !== 'no status', live || 'not live');
  await p.close();

  // Forms: required fields, error on empty submit
  p = await open('submit-asset.html');
  const req = await p.$$eval('form [required]', e => e.map(x => (x.labels && x.labels.length) ? 'labelled' : 'UNLABELLED ' + (x.name || x.id)));
  ok('Suggest an Organization: every required field has a label', req.every(r => r === 'labelled'), req.filter(r => r !== 'labelled').join(', '));
  await p.close();

  await b.close();
  console.log(res.join('\n'));
})();
