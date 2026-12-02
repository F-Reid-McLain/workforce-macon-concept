/* ===== DIALOGS: keyboard and screen-reader behaviour for every .modal pop-up =====
   The pop-ups (an organization's or program's details, the "Open External Link?" check) are opened
   and closed by several scripts (js/directory.js, js/navigator-finder.js, js/viz-engine.js,
   js/navigator-minimap.js), always by setting the overlay's style.display. This watches for that
   instead of changing each opener:
   - each pop-up is announced as a dialog, named by its heading;
   - opening one moves keyboard focus into it (its × button), and Tab stays inside while it's open;
   - Escape closes it (by its own × button, so each opener's close logic runs);
   - closing it puts focus back where it was. */
(function () {
    'use strict';
    const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const isOpen = m => m.style.display === 'block' || m.style.display === 'flex';
    const visible = el => !!(el.offsetWidth || el.offsetHeight || el.getClientRects().length);

    document.querySelectorAll('.modal').forEach((modal, i) => {
        const box = modal.querySelector('.modal-content') || modal;
        const heading = box.querySelector('h2, h3');
        if (heading && !heading.id) heading.id = `dialog-title-${i}`;
        box.setAttribute('role', 'dialog');
        box.setAttribute('aria-modal', 'true');
        if (heading) box.setAttribute('aria-labelledby', heading.id);

        let opener = null, wasOpen = isOpen(modal);
        new MutationObserver(() => {
            const open = isOpen(modal);
            if (open === wasOpen) return;
            wasOpen = open;
            if (open) {
                opener = document.activeElement;
                // after the opener has filled the dialog in
                requestAnimationFrame(() => {
                    const first = box.querySelector('.close') || box.querySelector(FOCUSABLE);
                    if (first) first.focus({ preventScroll: true });
                });
            } else if (opener && document.contains(opener) && visible(opener)) {
                opener.focus({ preventScroll: true });
                opener = null;
            }
        }).observe(modal, { attributes: true, attributeFilter: ['style'] });

        modal.addEventListener('keydown', e => {
            if (!isOpen(modal)) return;
            if (e.key === 'Escape') {
                const x = box.querySelector('.close');
                if (x) { e.preventDefault(); x.click(); }
                return;
            }
            if (e.key !== 'Tab') return;
            const items = [...box.querySelectorAll(FOCUSABLE)].filter(visible);
            if (!items.length) return;
            const first = items[0], last = items[items.length - 1];
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
            else if (!box.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
        });
    });
})();
