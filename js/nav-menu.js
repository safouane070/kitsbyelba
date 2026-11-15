/* One shared, native-button menu controller for every storefront page. */
(function () {
  function init() {
    const toggle = document.getElementById('kbeNavToggle');
    const button = document.getElementById('ham');
    const menu = document.getElementById('navLinks');
    const backdrop = document.getElementById('kbeMenuBackdrop');
    if (!toggle || !button || !menu || button.dataset.menuReady) return;
    button.dataset.menuReady = '1';
    const media = matchMedia('(max-width:1240px)');
    let open = false;
    function setOpen(next, restoreFocus = false) {
      open = !!next && media.matches;
      toggle.checked = open;
      button.setAttribute('aria-expanded', String(open));
      button.setAttribute('aria-label', open ? 'Menu sluiten' : 'Menu openen');
      document.body.classList.toggle('kbe-menu-open', open);
      document.documentElement.classList.toggle('kbe-menu-open', open);
      menu.inert = media.matches && !open;
      if (backdrop) backdrop.hidden = !open;
      const nav = button.closest('nav');
      if (nav) document.documentElement.style.setProperty('--kbe-menu-top', Math.max(0, nav.getBoundingClientRect().bottom) + 'px');
      if (restoreFocus) button.focus({preventScroll:true});
    }
    window.kbeCloseNav = () => setOpen(false);
    button.addEventListener('click', () => setOpen(!open));
    backdrop?.addEventListener('click', () => setOpen(false, true));
    menu.addEventListener('click', e => { if (e.target.closest('a')) setOpen(false); });
    document.querySelector('.nav-cart')?.addEventListener('click', () => setOpen(false));
    document.addEventListener('keydown', e => {
      if (!open) return;
      if (e.key === 'Escape') { e.preventDefault(); setOpen(false, true); }
      if (e.key === 'Tab') {
        const nav = button.closest('nav');
        const items = [...nav.querySelectorAll('a[href],button:not([disabled])')].filter(el => el !== backdrop && el.getClientRects().length);
        const first = items[0], last = items[items.length-1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    media.addEventListener('change', () => setOpen(false));
    // Vangnet (iOS negeert soms de scroll-lock): scrolt de pagina toch, dan dicht in plaats van los zweven
    let openY = 0;
    button.addEventListener('click', () => { openY = scrollY; });
    window.addEventListener('scroll', () => { if (open && Math.abs(scrollY - openY) > 40) setOpen(false); }, {passive:true});
    window.addEventListener('pageshow', () => setOpen(false));
    setOpen(false);
  }
  window.kbeInitMenu = init;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

/* Search and cart are dialogs: retain focus inside, then return to the opener. */
(function () {
  function initDialogs() {
    const dialogs = ['cpanel','pcart','navSearchModal','mbg'].map(id => document.getElementById(id)).filter(Boolean);
    let active = null, opener = null;
    const controls = panel => [...panel.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled])')]
      .filter(el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
    const sync = () => {
      const next = dialogs.findLast(panel => panel.classList.contains('on')) || null;
      if (next === active) return;
      if (next) {
        if (!active) opener = document.activeElement;
        active = next;
        if (next.id !== 'mbg') {
          next.setAttribute('role','dialog'); next.setAttribute('aria-modal','true');
          if (!next.hasAttribute('aria-label')) next.setAttribute('aria-label', next.id === 'navSearchModal' ? 'Zoek producten' : 'Winkelwagen');
        }
        (next.querySelector('input') || controls(next)[0])?.focus({preventScroll:true});
      } else {
        active = null;
        if (opener?.isConnected) opener.focus({preventScroll:true});
        opener = null;
      }
    };
    const observer = new MutationObserver(sync);
    dialogs.forEach(panel => observer.observe(panel,{attributes:true,attributeFilter:['class']}));
    document.addEventListener('keydown', e => {
      if (!active) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        if (active.id === 'navSearchModal') window.closeNavSearch?.();
        else if (active.id === 'mbg') window.closeModal?.();
        else if (active.id === 'pcart') window.closePdpCart?.();
        else window.closeCart?.();
      }
      if (e.key !== 'Tab') return;
      const items = controls(active), first = items[0], last = items[items.length-1];
      if (!first) { e.preventDefault(); return; }
      if (!active.contains(document.activeElement) || (!e.shiftKey && document.activeElement === last)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    });
    sync();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',initDialogs); else initDialogs();
})();

/* Mobiel: WhatsApp-knop schuift weg tijdens naar beneden scrollen (valt dan niet over prijzen/maten), terug bij omhoog. */
(function () {
  const fab = document.getElementById('waFloat');
  if (!fab) return;
  let lastY = scrollY;
  addEventListener('scroll', () => {
    const y = scrollY, dy = y - lastY;
    if (Math.abs(dy) < 8) return;
    document.body.classList.toggle('kbe-fab-away', dy > 0 && y > 240);
    lastY = y;
  }, {passive:true});
})();
