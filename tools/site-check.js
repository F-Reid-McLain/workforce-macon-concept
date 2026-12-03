/* Site check (desktop): every page at four window sizes — page errors, failed files, broken images
   and links, sideways scrolling, content past the screen's edge. Prints only problems.
     node tools/site-check.js                 (against BASE, default http://127.0.0.1:8765/)
     BASE=https://f-reid-mclain.github.io/workforce-macon-concept/ node tools/site-check.js
   Needs puppeteer-core and Google Chrome (see tools/README.md). */
const puppeteer = require('puppeteer-core');
const fs = require('fs'), path = require('path');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = process.env.BASE || 'http://127.0.0.1:8765/';
const ROOT = require('path').resolve(__dirname, '..');
const PAGES = ['index.html', 'navigator.html', 'about.html', 'submit-asset.html', 'request-edit.html', 'admin/dashboard.html', 'admin/node-builder.html', 'navigator.html?embed=1', 'directory.html', 'workforcedata.html'];
const SIZES = [[1440, 900], [1280, 720], [1920, 1080], [1024, 768]];
const out = [];
const bad = (page, size, what) => out.push(`FAIL ${page} @${size}: ${what}`);

(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const external = new Set();
  for (const page of PAGES) for (const [w, h] of SIZES) {
    const size = `${w}x${h}`;
    const p = await b.newPage();
    await p.setViewport({ width: w, height: h });
    const errs = [], failed = [];
    p.on('pageerror', e => errs.push('page error: ' + e.message.split('\n')[0]));
    p.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errs.push('console: ' + m.text().slice(0, 160)); });
    p.on('requestfailed', r => { if (!/google-analytics|googletagmanager|favicon/.test(r.url())) failed.push(`${(r.failure() || {}).errorText} ${r.url()}`); });
    p.on('response', r => { if (r.status() >= 400 && !/favicon/.test(r.url())) failed.push(`${r.status()} ${r.url()}`); });
    try { await p.goto(BASE + page, { waitUntil: 'load', timeout: 45000 }); } catch (e) { bad(page, size, 'did not load: ' + e.message); await p.close(); continue; }
    await sleep(4000);
    await p.evaluate(async () => { const H = document.documentElement.scrollHeight; for (let y = 0; y < H; y += innerHeight * 0.8) { scrollTo({ top: y, behavior: 'instant' }); await new Promise(r => setTimeout(r, 220)); } scrollTo({ top: 0, behavior: 'instant' }); });
    await sleep(700);
    const info = await p.evaluate(() => {
      const W = document.documentElement.clientWidth, over = [];
      for (const e of document.body.querySelectorAll('*')) {
        const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
        let n = e, hidden = false, clipped = false;
        for (; n && n !== document.body; n = n.parentElement) { const c = getComputedStyle(n); if (c.display === 'none' || c.visibility === 'hidden') { hidden = true; break; } if (n !== e && /hidden|clip|auto|scroll/.test(c.overflowX)) clipped = true; }
        if (hidden || clipped) continue;
        if (r.right > W + 2 || r.left < -2) over.push(`${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}.${typeof e.className === 'string' ? e.className.split(' ')[0] : ''}`);
      }
      return { over: over.slice(0, 5), overN: over.length, hscroll: document.documentElement.scrollWidth > W + 1,
        links: [...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')), ids: [...document.querySelectorAll('[id]')].map(e => e.id),
        imgs: [...document.images].filter(i => i.complete && i.naturalWidth === 0 && i.getAttribute('src')).map(i => i.getAttribute('src')), title: document.title };
    });
    errs.forEach(e => bad(page, size, e));
    [...new Set(failed)].forEach(f => bad(page, size, 'file failed: ' + f));
    info.imgs.forEach(i => bad(page, size, 'broken image: ' + i));
    if (info.hscroll) bad(page, size, 'page scrolls sideways');
    if (info.overN) out.push(`WARN ${page} @${size}: ${info.overN} element(s) past the edge, e.g. ${info.over.join(', ')}`);
    if (size === '1440x900') for (const l of info.links) {
      if (/^(mailto|tel|javascript):/.test(l)) continue;
      if (l.startsWith('#')) { const id = l.slice(1).split('/')[0]; if (id && !info.ids.includes(id)) out.push(`WARN ${page}: in-page link ${l} has no matching id`); continue; }
      if (/^https?:/.test(l)) { external.add(l); continue; }
      const file = l.split('#')[0].split('?')[0]; if (!file) continue;
      if (!fs.existsSync(path.resolve(ROOT, path.dirname(page.split('?')[0]), file))) bad(page, size, 'broken link: ' + l);
    }
    await p.close();
  }
  await b.close();
  for (const u of external) {
    try { const r = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(15000) }); if (r.status >= 400) out.push(`WARN outside link ${u} answered ${r.status}`); }
    catch (e) { out.push(`WARN outside link ${u} did not answer (${e.name})`); }
  }
  console.log(`${external.size} outside links checked`);
  console.log(out.length ? [...new Set(out)].join('\n') : 'ALL CLEAN');
})();
