/* ===== HERO ANIMATION — Workforce Navigator =====
   Shows off the ecosystem map in the page's banner:
   1. Build-in, once the banner is on screen: the hub appears, its six kinds of help
      sprout, then every organization blooms out along its link.
   The caption under the title stays one steady line (js/navigator-finder.js writes it: the counts,
   then "Lit up: …" once the finder below narrows things); there's no rotating tour.
   The map sits a little closer than a plain fit so its dots read at banner size.
   Off with reduced motion (the map simply appears) and in map-only embeds.
   Uses the map's globals from js/viz-engine.js (nodeSelection, linkSelection, svg,
   zoom, workforceData, computeFitTransform, isNodeVisible) and window.WFMap. */
(function () {
    'use strict';
    if (document.body.classList.contains('embed-mode') || !window.d3) return;
    const hero = document.querySelector('.nav-hero');
    if (!hero) return;
    const reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (!reduce) window.WFHeroReveal = true;   // the map engine leaves the reveal to us
    const CLOSER = 1.15;   // how much nearer than a plain fit the banner sits
    const TOUR_ORDER = ['job-training', 'colleges', 'k12-secondary', 'community-dev', 'special-population', 'faith-based'];   // the order the kinds sprout in

    const mapSize = () => {
        const vb = (svg.attr('viewBox') || '').split(/\s+/).map(Number);
        return [vb[2] || hero.clientWidth, vb[3] || hero.clientHeight];
    };
    // A plain fit, brought a little closer around the middle
    function restTransform() {
        const [W, H] = mapSize(), fit = computeFitTransform(W, H);
        const k = fit.k * CLOSER;
        return d3.zoomIdentity.translate(CLOSER * (fit.x - W / 2) + W / 2, CLOSER * (fit.y - H / 2) + H / 2).scale(k);
    }
    const settle = (ms = 900) => svg.transition().duration(ms).ease(d3.easeCubicInOut).call(zoom.transform, restTransform());

    // ----- 1. Build-in -----
    function buildIn(done) {
        const depth = d => d.type === 'hub' ? 0 : d.type === 'major-group' ? 1 : 2;
        // Organizations bloom in order around the hub, kind by kind
        const assets = workforceData.nodes.filter(d => d.type === 'asset');
        const hub = workforceData.nodes.find(d => d.type === 'hub') || { x: 0, y: 0 };
        assets.sort((a, b) => Math.atan2(a.y - hub.y, a.x - hub.x) - Math.atan2(b.y - hub.y, b.x - hub.x));
        const order = new Map(assets.map((d, i) => [d.id, i]));
        const nodeDelay = d => depth(d) === 0 ? 0 : depth(d) === 1 ? 500 + TOUR_ORDER.indexOf(d.id) * 110 : 1250 + order.get(d.id) * 45;
        nodeSelection.transition().delay(nodeDelay).duration(480).ease(d3.easeCubicOut).style('opacity', d => isNodeVisible(d) ? 1 : 0);
        // Links draw outward from the hub just ahead of the node at their far end
        linkSelection.each(function (l) {
            const len = this.getTotalLength ? this.getTotalLength() : 200;
            const far = depth(l.source) > depth(l.target) ? l.source : l.target;
            d3.select(this).style('opacity', (isNodeVisible(l.source) && isNodeVisible(l.target)) ? 1 : 0)
                .attr('stroke-dasharray', `${len} ${len}`).attr('stroke-dashoffset', len)
                .transition().delay(Math.max(0, nodeDelay(far) - 260)).duration(420).ease(d3.easeCubicOut).attr('stroke-dashoffset', 0)
                .on('end', function () { d3.select(this).attr('stroke-dasharray', null).attr('stroke-dashoffset', null); });
        });
        setTimeout(done, 1250 + assets.length * 45 + 600);
    }

    // The map re-fits itself after resizing and after the full-screen view closes; bring it closer again
    let rt;
    const reSettle = () => { clearTimeout(rt); rt = setTimeout(() => settle(500), 700); };
    addEventListener('resize', reSettle);
    document.addEventListener('minimap:toggle', e => { if (!e.detail.open) reSettle(); });

    // ----- Start: once the map is built and the banner is on screen -----
    document.addEventListener('viz:ready', () => {
        svg.call(zoom.transform, restTransform());
        if (reduce) return;
        const io = new IntersectionObserver(entries => {
            if (!entries.some(e => e.isIntersecting)) return;
            io.disconnect();
            buildIn(() => {});
        }, { threshold: 0.4 });
        io.observe(hero);
    }, { once: true });
})();
