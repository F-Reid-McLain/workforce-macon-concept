# Tools

## `build-programs.py`: the Workforce Navigator's program catalog

Builds `content/programs.json`, which lists every program the Navigator's organizations offer, from:

| Source | How it's read |
|---|---|
| Middle Georgia State | live, from its degree table (mga.edu/degrees) |
| Mercer | live, from the API behind its Program Finder (Macon and online programs only) |
| Central Georgia Tech | `sources/cgtc-programs.txt`, transcribed from its Programs of Study PDF |
| Everyone else | `sources/manual-programs.json`, checked by hand |

Central Georgia Tech's campuses and credit hours come from its catalog: run `python3 tools/parse-cgtc-catalog.py catalog.pdf` (needs `pip install pypdf`) to refresh `sources/cgtc-catalog.json`.

**The inclusion rule: a program is listed only if it appears on an active web page from the organization that offers it.**
- Central Georgia Tech programs link to their own program page (or the division page that lists them). A program that no live CGTC page mentions is left out, and the build names it. The pages are saved to `sources/cgtc-pages.json` and used if the site is down.
- For everyone else, a program whose page is gone (404) is left out and named in the build output.

Every program keeps its `source` and the date it was `checked`. The build also checks every program link (see the inclusion rule below).

**To refresh (about once a quarter):**
1. Compare Central Georgia Tech's current Programs of Study PDF against `sources/cgtc-programs.txt` and update the list and the date at the top.
2. Re-check anything in `sources/manual-programs.json`, especially entries marked `"verify": true`.
3. Run `python3 tools/build-programs.py` from the repo root (`--no-links` skips the link check).
4. Review the diff of `content/programs.json` before committing.

Lengths and costs follow each school's published rules (for example, CGTC's "associate degrees about 2 years, diplomas about 18 months, certificates under a year" and its 2025–26 tuition of $107 per credit hour). They're typical full-time figures, not quotes.

## Map roads

- `fetch-us-routes.py` pulls the real paths of US 41, 80, 129 and 23 around Macon from OpenStreetMap into `data/us-routes-macon.geojson`, for the Jobs title slide's map. Rerun it only if the routes need refreshing: `python3 tools/fetch-us-routes.py`. Map data © OpenStreetMap contributors (ODbL), credited in the slide's source line.
- `render-story.js` makes marketing stills of the 3D commuting story (see the top of the file).
- `render-poster.js` renders the phone opening's stand-in picture of Macon-Bibb (`assets/story/opening-phone.png`), shown while the 3D starts up. Rerun it after changing the story's opening camera or lighting, and paste the CSS numbers it prints into `.ci-poster` in `css/commute-intro.css`.

## `phone-check.js`: the homepage as an iPhone sees it

Runs the homepage in WebKit (Safari's engine) with a real iPhone's visible area. The address bar and toolbar leave an iPhone 15 only 393 × 659, not its full screen. It then checks what shrinking a desktop browser misses:
- Safari-only bugs and page errors;
- sideways scrolling;
- tap targets smaller than a thumb;
- the final map's card fitting on screen;
- each title slide's words and self-drawing map;
- the key taps: pick a county, search a job (and the keyboard closing), open a donut sector, tap a plant.

Phones get the homepage as full-screen swipe scenes (`js/scenes-phone.js`, `css/scenes-phone.css`), and the check walks them scene by scene, as a swipe would, also checking each scene fills the screen. With reduced motion, phones get the plain scrolling page, and the check covers that too (add `reducedMotion: 'reduce'` to its browser context).

Playwright's WebKit can tap but not swipe. To test real swipe gestures, use Chrome's touch emulation (`Input.synthesizeScrollGesture` with `gestureSourceType: 'touch'`) at 393 × 659.

It saves a screenshot of every stop to `phone-check/` (don't commit that folder).

    npm install playwright && npx playwright install webkit     (once)
    python3 -m http.server 8765
    node tools/phone-check.js                         (iPhone 15)
    node tools/phone-check.js --device "iPhone SE"     (the smallest: 320 × 568)

Run it after any change to the homepage's layout or scripts; every line should say `ok`. For load speed on a slow phone, run Lighthouse's mobile audit (`npx lighthouse <url> --form-factor=mobile`), with the Chrome flag `--use-angle=metal`. Without it, Chrome draws the 3D story in software, and the scores come out far worse than a real phone.

## `phone-sweep.js`: every screen, on every phone shape

`phone-check.js` asks whether things work; this one is for looking. It walks the whole homepage on six iPhone screen shapes (from a 320-px-wide page, as Display Zoom gives, to a Pro Max), through every swipe scene and the states inside them: a county picked, each Jobs ranking, search, a job's card, a plant tapped, the menu, the page's foot. Each screen is flagged for anything past the screen's edge, text under the top buttons, and a tool that doesn't fit one screen, and all of them land on one contact sheet per phone (`phone-sweep/sheet-*.png`, not for committing).

    node tools/phone-sweep.js              (all six phones, Reduce Motion on)
    node tools/phone-sweep.js 15 motion    (the iPhone 15, full motion)

The flags catch what can be measured; look over the sheets too. At the page's foot, the footer passing under the menu button is expected (it fades out there).

## Scroll recorder: `?debug=scroll`

For scrolling that feels wrong on a real device, which no simulator can show: open the homepage with `?debug=scroll` at the end of the address (for example `index.html?debug=scroll`). A small panel in the corner records every wheel, touch and scroll event with its timing, plus every decision the page's own scrolling makes (settling onto a stop, holding at a stop, moving between phone scenes). Reproduce the problem, tap **Copy log**, and paste it. Nothing is sent anywhere, and without `?debug=scroll` the recorder doesn't run (`js/debug-scroll.js`).

## Desktop and accessibility checks

Four more checks, all run in Google Chrome through `puppeteer-core`. Serve the site first (`python3 -m http.server 8765` from the repo), or point them at another copy with `BASE=…`. Install their two libraries anywhere outside the repo and point `NODE_PATH` at them:

    npm install --prefix /tmp/wf-tools puppeteer-core@24.10.0 axe-core@4.10.2
    export NODE_PATH=/tmp/wf-tools/node_modules

| Script | What it checks |
|---|---|
| `site-check.js` | Every page at four window sizes: page errors, failed files, broken links and images, sideways scrolling, content past the edge. Prints only problems. |
| `visitor-check.js` | Uses the main features as a visitor would (searches, the donut, the county picker, the Navigator's sections and details, the forms, the embed builder). |
| `a11y-axe.js` | axe-core's WCAG 2.1 A/AA rules on every page, desktop and phone. |
| `a11y-keys.js` | Keyboard only: skip links, focus rings, the details dialog (focus in, Tab kept inside, Escape, focus back), the section tabs' arrow keys, the live result count. |
| `page-weight.js` | First-visit download size, requests and biggest files per page; defaults to the live concept site. |

Known false alarms: axe-core's "color-contrast" on the commuting story's off-screen cards (dimmed on purpose); the visitor check's "picking a job shows its pay" (its selector) and "comes back on the section you left" (the Navigator keeps its place in the address); the keyboard check's "focus lands off-screen" on About and the forms (smooth scrolling still moving).

The Python test server is single-threaded and now and then drops a file. Errors like `fitVizView is not defined`, or an empty Navigator, usually mean a script didn't load: re-run, and compare with the live concept site before treating it as a bug.
