/* Accessibility, automated: axe-core (WCAG 2.1 A/AA + best practice) on every page, desktop and phone.
     node tools/a11y-axe.js     (needs axe-core too: see tools/README.md)
   Known: "color-contrast" flags the commuting story's off-screen cards, which are dimmed on purpose. */
const BASE = process.env.BASE || 'http://127.0.0.1:8765/';
// axe-core on every page, desktop and phone: WCAG 2.1 A/AA problems, grouped by rule.
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const sleep = ms => new Promise(r => setTimeout(r, ms));
const axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const PAGES = ['index.html', 'navigator.html', 'about.html', 'submit-asset.html', 'request-edit.html'];
(async () => { const b = await puppeteer.launch({ executablePath: process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const all = {};
  for (const [w, h, mob] of [[1440, 900, false], [393, 852, true]]) for (const pg of PAGES) {
    const p = await b.newPage(); await p.setViewport({ width: w, height: h, isMobile: mob, hasTouch: mob });
    await p.goto(BASE + pg, { waitUntil: 'load' }); await sleep(4500);
    await p.evaluate(axeSrc);
    const r = await p.evaluate(async () => (await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] } })).violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, n: v.nodes.length, ex: v.nodes.slice(0, 3).map(n => n.target.join(' ') + (n.failureSummary ? ' :: ' + n.failureSummary.split('\n').slice(1, 2).join('') : '')) })));
    for (const v of r) { const k = v.id; all[k] = all[k] || { impact: v.impact, help: v.help, where: [] }; all[k].where.push(`${pg}@${w} (${v.n}): ${v.ex.join(' | ').slice(0, 260)}`); }
    await p.close(); }
  await b.close();
  const order = { critical: 0, serious: 1, moderate: 2, minor: 3 };
  for (const [id, v] of Object.entries(all).sort((a, b) => order[a[1].impact] - order[b[1].impact])) {
    console.log(`\n[${v.impact}] ${id}: ${v.help}`); v.where.forEach(w => console.log('   ' + w)); }
})();
