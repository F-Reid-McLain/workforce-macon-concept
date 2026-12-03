/* Page weight: first-visit bytes over the wire (compressed), requests, load time and biggest files for
   the homepage, Navigator and About, desktop and phone. Defaults to the live concept site.
     node tools/page-weight.js */
const puppeteer = require('puppeteer-core'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const BASE = process.env.BASE || 'https://f-reid-mclain.github.io/workforce-macon-concept/';
(async () => { const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const kind = u => /\.js(\?|$)/.test(u) ? 'scripts' : /\.css(\?|$)|fonts\.googleapis/.test(u) ? 'styles' : /\.(png|jpe?g|svg|webp|gif|ico)(\?|$)/i.test(u) ? 'images' : /\.(json|csv|geojson|topojson)(\?|$)/.test(u) ? 'data' : /\.(woff2?|ttf)(\?|$)|fonts\.gstatic/.test(u) ? 'fonts' : /\.pdf/.test(u) ? 'pdf' : /\.html|\/$/.test(u) ? 'html' : 'other';
  for (const [w, h, mob, tag] of [[1440, 900, false, 'desktop'], [393, 852, true, 'phone']]) for (const pg of ['index.html', 'navigator.html', 'about.html']) {
    const ctx = await b.createBrowserContext(); const p = await ctx.newPage();
    await p.setViewport({ width: w, height: h, isMobile: mob, hasTouch: mob });
    const cdp = await p.createCDPSession(); await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    const reqs = new Map();
    cdp.on('Network.responseReceived', e => { const r = reqs.get(e.requestId) || {}; r.url = e.response.url; reqs.set(e.requestId, r); });
    cdp.on('Network.loadingFinished', e => { const r = reqs.get(e.requestId) || {}; r.bytes = e.encodedDataLength; reqs.set(e.requestId, r); });
    const t0 = Date.now(); await p.goto(BASE + pg + '?v=' + Date.now(), { waitUntil: 'load', timeout: 90000 }); const loadMs = Date.now() - t0;
    const fcp = await p.evaluate(() => (performance.getEntriesByName('first-contentful-paint')[0] || {}).startTime || 0);
    await sleep(6000);   // what loads right after (data, map tiles, fonts)
    const list = [...reqs.values()].filter(r => r.url && r.bytes != null && !r.url.startsWith('data:'));
    const total = list.reduce((s, r) => s + r.bytes, 0), byKind = {};
    list.forEach(r => { const k = kind(r.url); byKind[k] = (byKind[k] || 0) + r.bytes; });
    const big = list.sort((a, c) => c.bytes - a.bytes).slice(0, 6).map(r => `${(r.bytes / 1024).toFixed(0)}KB ${r.url.replace(BASE, '').replace(/\?.*$/, '').slice(0, 70)}`);
    console.log(`\n${tag} ${pg}: ${(total / 1024 / 1024).toFixed(2)} MB over the wire, ${list.length} requests, first paint ${(fcp / 1000).toFixed(1)}s, load ${(loadMs / 1000).toFixed(1)}s`);
    console.log('   by type: ' + Object.entries(byKind).sort((a, c) => c[1] - a[1]).map(([k, v]) => `${k} ${(v / 1024).toFixed(0)}KB`).join(', '));
    console.log('   biggest: ' + big.join('\n            '));
    await ctx.close(); }
  await b.close(); })();
