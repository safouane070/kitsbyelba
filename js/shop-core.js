let kbeCouponRevision = 0;
/* shop-core.js — gedeelde, byte-identieke functies uit index.html + shop.html.
   Gegenereerd door dedup (finding A). Page-specifieke/divergerende functies blijven inline. */
// Niets gevonden? Geen doodlopende weg: stuur de klant naar WhatsApp.
// Kopie staat in js/nav-search.js (pagina's zonder shop-core).
function navSearchEmptyHtml(q, waDigits) {
  const msg = 'Hoi! Ik zoek een shirt van ' + q + '. Hebben jullie dat?';
  return '<div class="nav-search-empty"><strong>Niet gevonden: “' + esc(q) + '”</strong>'
    + '<span>Niet elk shirt staat online. Vraag het ons gerust.</span>'
    + '<a class="nav-search-wa" href="https://wa.me/' + waDigits + '?text=' + encodeURIComponent(msg) + '" target="_blank" rel="noopener">Vraag het via WhatsApp</a></div>';
}

function kbeWaDigits() {
  const d = String(CONFIG.whatsapp || '31684446255').replace(/\D/g, '');
  return d || '31684446255';
}

function setShopCardView(view) {
  currentShopCardView = (view === 'list') ? 'list' : 'grid';
  const grid = document.getElementById('grid');
  if (grid) grid.classList.toggle('pgrid-view-list', currentShopCardView === 'list');
  const g = document.getElementById('shopViewGridBtn');
  const l = document.getElementById('shopViewListBtn');
  if (g) g.classList.toggle('on', currentShopCardView === 'grid');
  if (l) l.classList.toggle('on', currentShopCardView === 'list');
}

function openNavSearch() {
  const bg = document.getElementById('navSearchBg');
  const modal = document.getElementById('navSearchModal');
  const input = document.getElementById('navSearchInput');
  if (window.kbeCloseNav) window.kbeCloseNav();
  if (bg) bg.classList.add('on');
  if (modal) modal.classList.add('on');
  if (input) {
    input.value = currentSearchTerm || '';
    setTimeout(() => input.focus(), 50);
  }
  renderNavSearchSuggestions((input && input.value) || '');
}

function closeNavSearch() {
  const bg = document.getElementById('navSearchBg');
  const modal = document.getElementById('navSearchModal');
  if (bg) bg.classList.remove('on');
  if (modal) modal.classList.remove('on');
  navSearchActiveIndex = -1;
}

function getNavSearchSuggestions(queryRaw, limit = 8) {
  const q = String(queryRaw || '').trim();
  if (!Array.isArray(PRODUCTS) || !PRODUCTS.length) return [];
  if (!q) {
    return PRODUCTS
      .filter((p) => (p.image || p.image2 || p.image3))
      .slice(0, limit);
  }
  return searchProducts(PRODUCTS, q).slice(0, limit);
}

function applyPopularNavSearch(term) {
  const input = document.getElementById('navSearchInput');
  if (!input) return;
  input.value = term;
  renderNavSearchSuggestions(term);
  input.focus();
}

function openProductFromNavSearch(id) {
  closeNavSearch();
  goToProductPage(id);
}

function setNavSearchActiveIndex(nextIdx) {
  navSearchActiveIndex = nextIdx;
  const items = Array.from(document.querySelectorAll('#navSearchResults .nav-search-item'));
  items.forEach((el, idx) => el.classList.toggle('is-active', idx === navSearchActiveIndex));
}

function handleNavSearchKeydown(event) {
  const input = document.getElementById('navSearchInput');
  const count = navSearchSuggestions.length;
  if (event.key === 'Escape') {
    closeNavSearch();
    return;
  }
  if (event.key === 'ArrowDown') {
    event.preventDefault();
    if (!count) return;
    const next = navSearchActiveIndex < count - 1 ? navSearchActiveIndex + 1 : 0;
    setNavSearchActiveIndex(next);
    return;
  }
  if (event.key === 'ArrowUp') {
    event.preventDefault();
    if (!count) return;
    const next = navSearchActiveIndex > 0 ? navSearchActiveIndex - 1 : count - 1;
    setNavSearchActiveIndex(next);
    return;
  }
  if (event.key === 'Enter') {
    event.preventDefault();
    applyNavSearch();
    return;
  }
  if (input) {
    setTimeout(() => renderNavSearchSuggestions(input.value), 0);
  }
}

function renderNavSearchSuggestions(queryRaw) {
  const box = document.getElementById('navSearchResults');
  if (!box) return;
  const q = String(queryRaw || '').trim();
  const items = getNavSearchSuggestions(q, 8);
  navSearchSuggestions = items;
  navSearchActiveIndex = -1;
  if (!items.length) {
    box.innerHTML = q ? navSearchEmptyHtml(q, kbeWaDigits()) : '<div class="nav-search-empty">Type om direct producten te zien.</div>';
    return;
  }
  const popular = !q ? `<div class="nav-search-popular">${NAV_SEARCH_POPULAR.filter(t => getNavSearchSuggestions(t, 1).length).map(t => `<button type="button" class="nav-search-chip" data-popular-term="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : '';
  box.innerHTML = popular + items.map((p, idx) => {
    const img = productImgSrc(p.image || p.image2 || p.image3);
    const thumb = productThumbSrc(p.image || p.image2 || p.image3);
    return `<button type="button" class="nav-search-item" onmouseenter="setNavSearchActiveIndex(${idx})" onclick="openProductFromNavSearch(${Number(p.id)})">
      ${img ? `<img src="${thumb}" data-full="${img}" alt="${esc(p.name || '')}" width="48" height="58" loading="lazy" decoding="async" onerror="thumbErr(this)">` : `<div></div>`}
      <div>
        <div class="nav-search-item-name">${esc(p.name || '')}</div>
        <div class="nav-search-item-meta">${esc(p.league || '')}</div>
      </div>
      <div class="nav-search-item-price">${eur(kitStartingPrice(p, CONFIG.customPrintingPrice ?? 5))}</div>
    </button>`;
  }).join('');
  box.querySelectorAll('.nav-search-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      const term = btn.getAttribute('data-popular-term') || btn.textContent || '';
      applyPopularNavSearch(term);
    });
  });
}

function unitPrintingExtra() {
  const v = Number(CONFIG.customPrintingPrice);
  return Number.isFinite(v) && v >= 0 ? v : 5;
}

function unitBadgeExtra() {
  const v = Number(CONFIG.badgeExtraPrice);
  return Number.isFinite(v) && v >= 0 ? v : 3;
}

function linePrintingExtraForCart(i) {
  if ((i.printing_option || 'none') !== 'custom') return 0;
  const pn = String(i.print_name || '').trim();
  const num = String(i.print_number || '').trim();
  const p = PRODUCTS.find(p => Number(p.id) === Number(i.id));
  return pn || num ? kitPrintFee(p, unitPrintingExtra()) : 0;
}

function lineBadgeExtraForCart(i) {
  if ((i.printing_option || 'none') !== 'custom') return 0;
  return String(i.print_badges || '').trim() ? unitBadgeExtra() : 0;
}

function recalcCartPrintingPrices() {
  if (!Array.isArray(cart) || !PRODUCTS.length) return;
  let changed = false;
  cart.forEach(i => {
    const p = PRODUCTS.find(x => x.id === i.id);
    if (!p) return;
    const expected = versionPrice(p, i.version || 'fan') + linePrintingExtraForCart(i) + lineBadgeExtraForCart(i);
    if (Math.abs(Number(i.price) - expected) > 0.005) {
      i.price = expected;
      changed = true;
    }
  });
  if (changed) persistCartState();
}

function esc(s) {
  return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

function jss(v) {
  return JSON.stringify(String(v ?? ''));
}

function productImgSrc(file) {
  if (!file) return '';
  let s = String(file).trim().replace(/\\/g, '/').replace(/^\/+/, '');
  if (/^https?:\/\//i.test(s)) return s;
  const enc = (seg) => encodeURIComponent(seg);
  if (s.toLowerCase().startsWith('kits/')) return s.split('/').map(enc).join('/');
  const prefix = 'uploads/products/';
  while (s.toLowerCase().startsWith(prefix)) {
    s = s.slice(prefix.length);
  }
  if (!s) return '';
  if (s.indexOf('/') !== -1) return prefix + s.split('/').filter(Boolean).map(enc).join('/');
  return prefix + enc(s);
}

// Vrijstaande kaartfoto (tools/cutout_products.py) met terugval op thumb en volle foto.
// Kleine kaart-thumbnail (~500px WebP in uploads/products/thumbs/) i.p.v. de volle
// productfoto (tot 1600px). Scheelt ~86% bytes op grids/kaartjes → LCP/mobiel.
// Externe URL's krijgen geen thumb. Fallback naar de volle foto via onerror (thumbErr).
function productThumbSrc(file) {
  const full = productImgSrc(file);
  if (!full || /^https?:\/\//i.test(full)) return full;
  const base = full.split('/').pop().replace(/\.[^.]+$/, '');
  return 'uploads/products/cut/' + base + '.webp?v=5';
}

// onerror voor thumb-<img>: probeer eerst de volle foto (data-full), verberg daarna.
function thumbErr(el) {
  const full = el.getAttribute('data-full') || '';
  const src = el.getAttribute('src') || '';
  // nog niet vrijstaand gemaakt (nieuwe upload): eerst de gewone thumb
  if (src.indexOf('/cut/') !== -1) { el.src = src.replace('/cut/', '/thumbs/'); return; }
  if (full && !el.dataset.fb) { el.dataset.fb = '1'; el.src = full; return; }
  el.style.display = 'none';
}

// Kaartfoto. Spelersshirt: rug voorop, voorkant bij aanwijzen of via de draaiknop.
// De voorkant wordt pas geladen als iemand erom vraagt.
function cardPhotoHtml(p, attrs) {
  const faces = productFaces(p);
  const img = (file, extra) => `<img ${extra} data-full="${esc(productImgSrc(file))}" decoding="async" onerror="thumbErr(this)">`;
  const main = img(faces[0], `class="face-main" src="${esc(productThumbSrc(faces[0]))}" alt="${esc(p.name)}" ${/loading=/.test(attrs || '') ? '' : 'loading="lazy"'} ${attrs || ''}`);
  if (!splitPlayerName(p.name).num || faces.length < 2) return main;
  return main
    + img(faces[1], `class="face-alt" data-src="${esc(productThumbSrc(faces[1]))}" alt=""`)
    + `<button type="button" class="kflip" aria-pressed="false" aria-label="Voorkant van ${esc(p.name)} bekijken"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9a8 8 0 0 1 14-3l2 2M20 15a8 8 0 0 1-14 3l-2-2M20 3v5h-5M4 21v-5h5"/></svg></button>`;
}
function loadAltFace(card) {
  const alt = card && card.querySelector('.face-alt[data-src]');
  if (alt) { alt.src = alt.dataset.src; alt.removeAttribute('data-src'); }
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('pointerover', e => loadAltFace(e.target.closest && e.target.closest('.hcard,.pcard')));
  document.addEventListener('click', e => {
    const btn = e.target.closest && e.target.closest('.kflip');
    if (!btn) return;
    e.preventDefault(); e.stopPropagation();
    const card = btn.closest('.hcard,.pcard');
    loadAltFace(card);
    btn.setAttribute('aria-pressed', String(card.classList.toggle('flipped')));
  }, true);
}

function persistCartState() {
  try { localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart)); } catch (_) {}
}

function persistWishlistState() {
  try { localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlist)); } catch (_) {}
}

function persistCouponState() {
  try {
    if (appliedCoupon) localStorage.setItem(COUPON_STORAGE_KEY, JSON.stringify(appliedCoupon));
    else localStorage.removeItem(COUPON_STORAGE_KEY);
  } catch (_) {}
}

function restoreCartState() {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) cart = parsed;
  } catch (_) {}
}

function restoreWishlistState() {
  try {
    const raw = localStorage.getItem(WISHLIST_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    wishlist = Array.isArray(parsed) ? parsed.map(Number).filter(Number.isFinite) : [];
  } catch (_) { wishlist = []; }
}

function productHaystack(p) {
  const kp = String(p.kits_path || '').replace(/\\/g, '/');
  return `${p.name || ''} ${p.description || ''} ${p.league || ''} ${kp}`.toLowerCase();
}

function normalizeSearchText(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s/.-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function detectKitVariant(p) {
  const h = productHaystack(p);
  const path = String(p.kits_path || '').toLowerCase().replace(/\\/g, '/');
  const s = h + ' | ' + path;
  if (/\bgoalkeeper\b|\bgoalie\b|\bgk\b|(?:^|[\\/])gk(?:[\\/]|$)|keeper kit|keeper shirt/.test(s)) return 'goalkeeper';
  if (/\bthird\b|\b3rd\b|\bderde(?:tenue|shirt)?\b|(?:^|[\\/])third(?:[\\/]|$)|\bthird kit\b/.test(s)) return 'third';
  if (/\baway\b|\buit(?:tenue|shirt)?\b|(?:^|[\\/])away(?:[\\/]|$)|\baway kit\b/.test(s)) return 'away';
  if (/\bhome\b|\bthuis(?:tenue|shirt)?\b|(?:^|[\\/])home(?:[\\/]|$)|\bhome kit\b/.test(s)) return 'home';
  return 'other';
}

// detectProductType() en detectProductVersion() staan nu in js/product-classify.js
// (geladen via includes/nav.php, vóór dit script). Eén canonieke bron voor winkel + admin.

function updateShopVoorraadLede() {
  const el = document.getElementById('shopVoorraadLede');
  if (!el) return;
  el.hidden = currentVoorraadFilter !== 'in_stock';
  el.className = 'kit-stock-guide';
  el.textContent = 'Direct leverbaar: kies een speler en bekijk welke maten klaar liggen. Levering 1–2 werkdagen.';
}

function buildNoResultsActions() {
  return `<div class="no-results-actions">
    <button type="button" onclick="resetShopFilters()">Reset alles</button>
    <button type="button" onclick="doFilter('all')">Alle competities</button>
    <button type="button" onclick="setTypeFilter('shirts')">Shirts</button>
    <button type="button" onclick="setTypeFilter('kids')">Kids</button>
  </div>`;
}

function updateShopHeroLede() {
  const el = document.getElementById('shopHeroLede');
  if (!el) return;
  // Spiegelt de server-side ledes uit shop.html ($__seoMap[..][3]) zodat server en
  // client dezelfde keyword-tekst tonen; JS voegt alleen de dynamische filter-suffix toe.
  const typeMap = {
    shirts: 'Voetbalshirts van je favoriete club of land — laat je eigen naam en nummer bedrukken en draag hetzelfde tenue als de sterren.',
    sets: 'Complete voetbalsets in één keer: shirt én broekje, klaar om in te spelen. Van topclubs en nationale teams.',
    hemdsetjes: 'Schattige voetbal hemdsetjes voor de allerkleinste supporters — mini-tenues van je favoriete club.',
    retro: 'Retro voetbalshirts en klassieke tenues — herbeleef de legendarische seizoenen van iconische clubs en landen.',
    kids: 'Voetbalshirts en tenues in alle kindermaten, met eigen naam en nummer. Zo speelt jouw kind er echt bij.',
    all: 'Alle voetbalshirts, sets, retro en kids-tenues op één plek. Filter op club, competitie, land en maat.'
  };
  // Wishlist-pagina houdt de server-tekst ("Je favoriete tenues…"), niet de shop-tekst.
  if (typeof currentWishlistOnly !== 'undefined' && currentWishlistOnly) {
    el.textContent = 'Je favoriete tenues op één plek. Klik op ♥ bij een product om het hier te bewaren.';
    return;
  }
  const typeKey = typeMap[currentTypeFilter] ? currentTypeFilter : 'all';
  const leagueMap = { premier:'Premier League', laliga:'La Liga', bundesliga:'Bundesliga', seriea:'Serie A', ligue1:'Ligue 1', eredivisie:'Eredivisie', national:'Nationale teams' };
  const league = currentFilterCat !== 'all' ? ` Gefilterd op ${leagueMap[currentFilterCat] || 'competitie'}.` : '';
  el.textContent = typeMap[typeKey] + league;
}

function isWishlisted(id) {
  return wishlist.includes(Number(id));
}

function toggleWishlist(id, btn) {
  const pid = Number(id);
  if (!Number.isFinite(pid)) return;
  const i = wishlist.indexOf(pid);
  const on = i === -1;
  if (on) wishlist.push(pid); else wishlist.splice(i, 1);
  persistWishlistState();
  if (btn) {
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', on ? 'Verwijderen uit wishlist' : 'Toevoegen aan wishlist');
  }
  if (typeof currentWishlistOnly !== 'undefined' && currentWishlistOnly) renderGrid();
  if (typeof showToast === 'function') showToast(on ? '♥ Toegevoegd aan wishlist' : '♡ Verwijderd uit wishlist');
}

function doFilter(cat, btn) {
  document.querySelectorAll('#leaguePills .fpill').forEach(b => b.classList.remove('on'));
  if (btn) btn.classList.add('on');
  renderGrid(cat);
}

function setVersionFromUi(v) {
  currentVersionFilter = v || 'all';
  renderGrid();
}

function setKitVariantFromUi(v) {
  currentKitVariantFilter = v || 'all';
  renderGrid();
}

function setActiveTypeNav(type) {
  document.querySelectorAll('[id^="navType-"]').forEach(a => a.classList.remove('active'));
  const link = document.getElementById('navType-' + type);
  if (link) link.classList.add('active');
}

function setSortMode(value) {
  currentSortMode = value || 'featured';
  renderGrid();
}

function slugifyProductName(name) {
  return (name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function getProductShareParam(p) {
  return `${p.id}-${slugifyProductName(p.name)}`;
}

function getCartItemSlug(item) {
  if (!item || item.id == null || item.id === '') return '';
  return `${item.id}-${slugifyProductName(item.name)}`;
}

function openProductFromUrl() {
  const url = new URL(window.location.href);
  const productParam = url.searchParams.get('product');
  if (!productParam) return;
  const idPart = String(productParam).split('-')[0];
  const id = parseInt(idPart, 10);
  const p = PRODUCTS.find(x => x.id === id);
  if (p) openDetail(p.id, false);
}

// Bedragen in Nederlandse notatie: €37,50.
function eur(n) {
  return '€' + Number(n || 0).toFixed(2).replace('.', ',');
}

function goToProductPage(id) {
  const p = PRODUCTS.find(x => x.id === id);
  if (!p) return;
  window.location.href = productHref(p);
}

function productHref(p) {
  return 'product.php?slug=' + getProductShareParam(p);
}

function setGalleryMainImageByIndex(index) {
  if (!currentGalleryImages.length) return;
  currentGalleryIndex = Math.max(0, Math.min(index, currentGalleryImages.length - 1));
  const thumbs = document.querySelectorAll('#dThumbs .d-thumb');
  setGalleryMainImage(currentGalleryImages[currentGalleryIndex], thumbs[currentGalleryIndex] || null);
}

function goGallery(dir) {
  if (!currentGalleryImages.length) return;
  const next = currentGalleryIndex + dir;
  if (next < 0 || next >= currentGalleryImages.length) return;
  setGalleryMainImageByIndex(next);
}

function updateGalleryArrows() {
  const prevBtn = document.getElementById('dPrevBtn');
  const nextBtn = document.getElementById('dNextBtn');
  if (!prevBtn || !nextBtn) return;
  if (currentGalleryImages.length <= 1) {
    prevBtn.disabled = true;
    nextBtn.disabled = true;
    return;
  }
  prevBtn.disabled = currentGalleryIndex <= 0;
  nextBtn.disabled = currentGalleryIndex >= currentGalleryImages.length - 1;
}

function getDrawerPolicyHTML() {
  // Keep content short enough for the drawer; users can still rely on the site footer links.
  return `
    <div class="policy">
      <h3>Verzending</h3>
      <div>
        <strong>Op voorraad:</strong> 1–2 werkdagen · <strong>Nabestelling:</strong> 7–12 werkdagen.
        Gratis verzending vanaf <strong>€${Number(CONFIG.freeShippingFrom || 90).toFixed(0)}</strong>.
      </div>
      <h3 style="margin-top:14px">Retour</h3>
      <div>
        Wij accepteren geen retouren, tenzij er een fout aan onze kant is — zie ook de FAQ.
        <strong>Gepersonaliseerde items</strong> zijn uitgesloten van retour.
      </div>
      <h3 style="margin-top:14px">Disclaimer</h3>
      <div>
        Dit is een <strong>replica</strong> en is <strong>niet gelieerd aan</strong> of <strong>goedgekeurd door</strong> officiële clubs, competities of spelers.
      </div>
    </div>
  `;
}

function setPrintingOption(option, btnEl) {
  currentPrinting = option;
  const noneBtn = document.getElementById('print-none-btn');
  const customBtn = document.getElementById('print-custom-btn');
  const fields = document.getElementById('printFields');

  noneBtn.classList.toggle('on', option === 'none');
  customBtn.classList.toggle('on', option === 'custom');
  fields.style.display = option === 'custom' ? 'block' : 'none';

  refreshDetailDrawerPrice();

  // If size is already selected, update add button label.
  const addBtn = document.getElementById('dAddBtn');
  if (addBtn && !addBtn.disabled && currentSz) {
    const extraLbl = option === 'custom' ? ' · Bedrukking' : '';
    addBtn.textContent = '+ In winkelwagen — Maat ' + currentSz + extraLbl;
  }
}

function closeDetail() {
  document.getElementById('dbg').classList.remove('on');
  document.getElementById('drawer').classList.remove('on');
  currentDetailId = null;
  currentSz = null;
  currentPrinting = 'none';
  currentGalleryImages = [];
  currentGalleryIndex = 0;
  const url = new URL(window.location.href);
  url.searchParams.delete('product');
  window.history.replaceState({}, '', url.toString());
}

// Uitverkochte maten in het snel-toevoegen-venster grijs + niet klikbaar (zoals op de productpagina).
function markDrawerSizes(p) {
  document.querySelectorAll('#drawer .sz[onclick^="pickSz"]').forEach(b => {
    const size = b.dataset.size || b.textContent.trim();
    const out = !p || maxQtyForProductSize(p, size, currentVersion) <= 0;
    b.classList.toggle('out', out);
    b.disabled = out;
    b.title = out ? 'Uitverkocht' : '';
  });
}

function pickSz(btn) {
  const p = PRODUCTS.find(p => p.id === currentDetailId);
  if (!p || !productHasSellableStock(p) || btn.disabled) return;
  document.querySelectorAll('.sz').forEach(b => b.classList.remove('on'));
  btn.classList.add('on');
  currentSz = btn.dataset.size || btn.textContent.trim();

  // Enable add button
  const addBtn = document.getElementById('dAddBtn');
  addBtn.disabled = false;
  const extraLbl = currentPrinting === 'custom' ? ' · Bedrukking' : '';
  addBtn.textContent = '+ In winkelwagen — Maat ' + currentSz + extraLbl;

  // Hide hint
  document.getElementById('szHint').style.display = 'none';

  // Wire up button to current product + size
  if (p) {
    addBtn.onclick = () => {
      addToCart(p, currentSz);
      closeDetail();
    };
  }
}

function importPendingCartFromProductPage() {
  const key = 'kbe_cart';
  let items = [];
  try { items = JSON.parse(localStorage.getItem(key) || '[]'); } catch (_) { items = []; }
  if (!Array.isArray(items) || !items.length) return;
  items.forEach(it => {
    if (!it || !it.id || !it.size) return;
    mergeCartItem(it);
  });
  localStorage.removeItem(key);
  persistCartState();
  updateCount();
}

function updateCount() {
  const count = cart.reduce((s, i) => s + i.qty, 0);
  const n = document.getElementById('cartN');
  n.textContent = count;
  n.dataset.n = String(count); // CSS verbergt de badge bij 0
}

function openCart() {
  const cp = document.getElementById('cpanel');
  const alreadyOpen = cp.classList.contains('on');
  document.getElementById('cbg').classList.add('on');
  cp.classList.add('on');
  document.documentElement.style.overflow = 'hidden';
  if (!alreadyOpen) {
    try {
      history.pushState({ kbeCart: 1 }, '');
      __kbeCartHistory++;
    } catch (_) {}
  }
  renderCart();
}

function closeCart() {
  const cp = document.getElementById('cpanel');
  if (!cp.classList.contains('on')) return;
  document.getElementById('cbg').classList.remove('on');
  cp.classList.remove('on');
  document.documentElement.style.overflow = '';
  if (__kbeCartHistory > 0) {
    __kbeCartHistory--;
    try {
      history.back();
    } catch (_) {}
  }
}

function clearCart() {
  if (!cart.length) return;
  if (!confirm('Winkelwagen leegmaken?')) return;
  cart = [];
  appliedCoupon = null;
  persistCouponState();
  persistCartState();
  updateCount();
  renderCart();
}

function rmItem(i) {
  cart.splice(i, 1);
  persistCartState();
  updateCount();
  renderCart();
}

function removeAppliedCoupon() {
  kbeCouponRevision++;
  appliedCoupon = null;
  persistCouponState();
  const cartIn = document.getElementById('cartCouponInput');
  if (cartIn) { cartIn.value = ''; cartIn.disabled = false; }
  const cfb = document.getElementById('cartCouponFeedback');
  if (cfb) { cfb.className = 'cart-coupon-feedback'; cfb.textContent = ''; }
  renderCart();
  updateModalRecap();
}





function renderUpsell() {
  const cartIds = cart.map(i => i.id);
  const cartCats = [...new Set(cart.map(i => i.cat))];
  const suggestions = PRODUCTS
    .filter(p => !cartIds.includes(p.id) && cartCats.includes(p.cat))
    .slice(0, 3);

  const section = document.getElementById('upsellSection');
  if (!suggestions.length) { section.style.display = 'none'; return; }

  section.style.display = 'block';
  document.getElementById('upsellGrid').innerHTML = suggestions.map(p => `
    <div class="upsell-card" onclick="window.location.href='product.php?slug='+getProductShareParam(p)">
      <div class="upsell-img">
        ${(p.image || p.image2 || p.image3) ? `<img src="${productThumbSrc(p.image || p.image2 || p.image3)}" data-full="${productImgSrc(p.image || p.image2 || p.image3)}" alt="${esc(p.name)}" loading="lazy" decoding="async" onerror="thumbErr(this)">` : `<span class="pcard-noimg" aria-hidden="true"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#9a9d95" stroke-width="1.2" stroke-linejoin="round"><path d="M4 4l4-2 4 2 4-2 4 2v4l-3 1v11H7V9L4 8z"></path></svg></span>`}
      </div>
      <div class="upsell-info">
        <p class="upsell-name">${esc(p.name)}</p>
        <p class="upsell-price">${eur(kitStartingPrice(p, CONFIG.customPrintingPrice ?? 5))}</p>
      </div>
    </div>`).join('');
}



function showToast(msg, type) {
  const t = document.getElementById('toast');
  msg = String(msg);
  if (!type) {
    if (/^\s*(⚠️|❌|✗)/.test(msg)) type = 'error';
    else if (/^\s*(✓|✅)/.test(msg)) type = 'success';
    else if (/^\s*(♥|♡)/.test(msg)) type = 'wish';
  }
  msg = msg.replace(/^\s*(⚠️|❌|✗|✓|✅|♥|♡)\s*/, '');
  const icons = {
    error:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="9"></circle><path d="M12 8v5M12 16.4v.01"></path></svg>',
    success: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"></path></svg>',
    wish:    '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21s-7.5-4.6-10-9C.5 8.5 2 5 5.5 5 8 5 9.3 6.7 12 9c2.7-2.3 4-4 6.5-4C22 5 23.5 8.5 22 12c-2.5 4.4-10 9-10 9z"></path></svg>'
  };
  t.className = 'toast' + (type ? ' toast--' + type : '');
  t.innerHTML = (icons[type] ? `<span class="toast-ico">${icons[type]}</span>` : '') + '<span class="toast-msg"></span>';
  t.querySelector('.toast-msg').textContent = msg;
  t.classList.add('on');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => t.classList.remove('on'), 2800);
}

function initKbeNavToggleAria() { if (window.kbeInitMenu) window.kbeInitMenu(); }




/* ── dedup ronde 2: genuinely-shared cart/checkout/search/seo/stock/util.
   Bron van waarheid: shop.html (superset, versie/seizoen-bewust). Page-specifieke
   grid/filter/banner/hero blijven inline per pagina (divergente filter-architectuur). ── */
function addToCart(p, sz) {
  if (!sz) { showToast('⚠️ Kies eerst een maat'); return; }
  if (!productHasSellableStock(p, currentVersion)) { showToast('⚠️ Dit product is niet op voorraad'); return; }

  const printing_option = currentPrinting;
  const nameEl = document.getElementById('printName');
  const numEl = document.getElementById('printNumber');
  const badgesEl = document.getElementById('printBadges');
  let print_name = (nameEl.value || '').trim().slice(0, 15).toUpperCase();
  const printNumberRaw = (numEl.value || '').trim();
  let print_number = printNumberRaw.replace(/\D/g, '').slice(0, 4);
  let print_badges = (badgesEl.value || '').trim().slice(0, 80);
  nameEl.value = print_name;
  numEl.value = print_number;
  badgesEl.value = print_badges;

  if (printing_option === 'custom') {
    if (!print_name && !print_number && !print_badges) {
      showToast('⚠️ Vul minstens een naam, nummer of badge in');
      return;
    }
    if (printNumberRaw && printNumberRaw !== print_number) {
      showToast('⚠️ Alleen cijfers (max. 4)');
      return;
    }
    if (print_number && !/^\d{1,4}$/.test(print_number)) {
      showToast('⚠️ Maximaal 4 cijfers');
      return;
    }
  } else {
    print_name = '';
    print_number = '';
    print_badges = '';
  }

  const printExtra = printing_option === 'custom' && (print_name || print_number) ? unitPrintingExtra() : 0;
  const badgeExtra = printing_option === 'custom' && print_badges ? unitBadgeExtra() : 0;
  const unitPrice = versionPrice(p, currentVersion) + printExtra + badgeExtra;
  const existingLine = cart.find(i =>
    i.id === p.id &&
    i.size === sz &&
    (i.version || 'fan') === currentVersion &&
    (i.printing_option || 'none') === printing_option &&
    (i.print_name || '') === print_name &&
    (i.print_number || '') === print_number &&
    (i.print_badges || '') === print_badges
  );
  const currentQty = kitCartQtyUsed(p, sz, currentVersion, cart);
  const maxForSize = maxQtyForProductSize(p, sz, currentVersion);
  if (currentQty + 1 > maxForSize) {
    showToast('⚠️ Onvoldoende voorraad voor deze maat (' + maxForSize + ' beschikbaar)');
    return;
  }

  mergeCartItem({
    ...p,
    size: sz,
    version: currentVersion,
    season: currentSeason,
    printing_option,
    print_name,
    print_number,
    print_badges,
    price: unitPrice,
    qty: 1
  });
  persistCartState();
  updateCount();
  showToast('✓ ' + p.name + ' (' + sz + ')' + (printing_option === 'custom' ? ' · Bedrukking' : '') + ' toegevoegd');
  openCart();
}

function renderCart() {
  const body = document.getElementById('cbody');
  const foot = document.getElementById('cfoot');
  const cartDetails = document.getElementById('cartDetails');
  if (cartDetails) cartDetails.hidden = !cart.length;
  const cartDisclosure = document.getElementById('cartCouponDetails');
  if (cartDisclosure && appliedCoupon) cartDisclosure.open = true;
  document.getElementById('cartTitle').textContent = 'Winkelwagen · ' + cart.reduce((sum, item) => sum + Number(item.qty || 1), 0);
  if (!cart.length) {
    body.innerHTML = kbeCartEmptyHtml('closeCart');
    foot.style.display = 'none';
    return;
  }
  foot.style.display = 'flex'; // kolom: bestelknop direct onder het totaal (zie .cfoot in responsive-global)

  const {subtotal:sub, discount, shipping:ship, total} = kbeCartTotals(cart, CONFIG, appliedCoupon);
  const cartCouponInput = document.getElementById('cartCouponInput');
  const cartCouponFeedback = document.getElementById('cartCouponFeedback');
  if (cartCouponInput) {
    if (appliedCoupon && !cartCouponInput.value) cartCouponInput.value = appliedCoupon.code;
    cartCouponInput.disabled = false;
  }
  const cartRm = document.getElementById('cartCouponRemoveBtn');
  if (cartRm) cartRm.style.display = appliedCoupon ? 'inline-block' : 'none';
  if (cartCouponFeedback) {
    if (appliedCoupon) {
      cartCouponFeedback.className = 'cart-coupon-feedback ok';
      cartCouponFeedback.textContent = couponAppliedLabel(appliedCoupon);
    } else if (cartCouponFeedback.className !== 'cart-coupon-feedback err') {
      cartCouponFeedback.className = 'cart-coupon-feedback';
      cartCouponFeedback.textContent = '';
    }
  }

  document.getElementById('ship-progress-wrap').innerHTML = kbeShipProgressHtml(kbeCartTotals(cart, CONFIG, appliedCoupon), CONFIG);

  // Cart items — thumbnail + title link to product page for quick return to that kit
  body.innerHTML = kbeCartLinesHtml(cart, PRODUCTS, {image:productImgSrc, quantity:'chQ', size:'setCartItemSize', remove:'rmItem'});

  // Totals
  document.getElementById('tSub').textContent = eur(sub);
  const discRow = document.getElementById('discountCartRow');
  if (discount > 0) {
    discRow.style.display = 'flex';
    document.getElementById('discountCartLabel').textContent = 'Korting (' + (appliedCoupon.type === 'percent' ? appliedCoupon.value + '%' : eur(Number(appliedCoupon.value))) + ')';
    document.getElementById('discountCartAmt').textContent = '-' + eur(discount);
  } else {
    discRow.style.display = 'none';
  }
  document.getElementById('tShip').textContent = ship === 0 ? 'Gratis' : eur(ship);
  document.getElementById('tTot').textContent = eur(total);
}

function mergeCartItem(line) {
  const ex = cart.find(i =>
    i.id === line.id &&
    i.size === line.size &&
    (i.version || 'fan') === (line.version || 'fan') &&
    (i.printing_option || 'none') === (line.printing_option || 'none') &&
    (i.print_name || '') === (line.print_name || '') &&
    (i.print_number || '') === (line.print_number || '') &&
    (i.print_badges || '') === (line.print_badges || '')
  );
  const p = PRODUCTS.find(x => x.id === line.id);
  const max = p ? Math.max(0, maxQtyForProductSize(p, line.size, line.version) - kitCartQtyUsed(p, line.size, line.version, cart, ex)) : Math.max(0, Math.floor(Number(line.stock) || 0));
  const add = Number(line.qty || 1);
  if (ex) {
    ex.qty = Math.min(max, Number(ex.qty || 0) + add);
  } else {
    const q = Math.min(max, add);
    if (q <= 0) return;
    cart.push({ ...line, qty: q });
  }
}

function clampCartToStock() {
  let changed = false;
  for (let i = cart.length - 1; i >= 0; i--) {
    const item = cart[i];
    const p = PRODUCTS.find(x => x.id === item.id);
    if (!p) continue;
    const max = Math.max(0, maxQtyForProductSize(p, item.size, item.version) - kitCartQtyUsed(p, item.size, item.version, cart, item));
    if (item.qty > max) {
      item.qty = max;
      changed = true;
    }
    if (item.qty <= 0) {
      cart.splice(i, 1);
      changed = true;
    }
  }
  if (changed) persistCartState();
}

function getMaxQtyForCartItem(item) {
  const p = PRODUCTS.find(x => x.id === item.id);
  if (!p) return Math.max(0, Math.floor(Number(item.stock) || 0));
  return Math.max(0, maxQtyForProductSize(p, item.size, item.version) - kitCartQtyUsed(p, item.size, item.version, cart, item));
}

function maxQtyForProductSize(p, sizeStr, version) {
  if (!p || !sizeStr) return 0;
  const ver = version || 'fan';
  const ss = versionStockSizes(p, ver);
  if (ss && typeof ss === 'object') {
    const sizes = sizeStr === 'XXL' || sizeStr === '2XL' ? ['XXL','2XL'] : [sizeStr];
    return sizes.reduce((sum, size) => sum + Math.max(0, Math.floor(Number(ss[size]) || 0)), 0);
  }
  if (ver === 'player') return 0;
  return Math.max(0, Math.floor(Number(p.stock) || 0));
}

function getStockState(stock) {
  const s = Number(stock || 0);
  if (s <= 0) return { key: 'out', label: 'Niet op voorraad' };
  if (s <= 5) return { key: 'low', label: `Nog ${s} op voorraad` };
  return { key: 'ok', label: 'Op voorraad' };
}

function productHasSellableStock(p, version) {
  if (!p) return false;
  const ver = version || 'fan';
  const ss = versionStockSizes(p, ver);
  if (ss && Object.keys(ss).length) {
    return Object.values(ss).some(q => Number(q) > 0);
  }
  if (ver === 'player') return false;
  return Number(p.stock || 0) > 0;
}

// Spelersshirts heten "Portugal Thuistenue WK 2026 Ronaldo #7": tenue | speler | nummer.
// De speler staat na het laatste tenue-woord (jaar/seizoen/thuis/uit/kleur…).
// ponytail: woordenlijst-heuristiek; nieuwe tenue-woorden (bv. "Derde") hier toevoegen, anders valt de speler in de tenue-regel.
// Rugbedrukking op de productfoto (nummer + naam), decoratief: de volle naam staat in alt/link.
const kitPrintHtml = s => s.num ? `<span class="kit-print" aria-hidden="true"><b>${esc(s.num)}</b>${esc(s.player)}</span>` : '';

// "Op voorraad" = voorraadartikel (in_voorraad) én nog echt leverbaar; een uitverkocht voorraadshirt hoort niet onder 1–2 werkdagen.
function productInVoorraad(p) {
  return !!p && parseInt(p.in_voorraad, 10) === 1 && (productHasSellableStock(p, "fan") || productHasSellableStock(p, "player"));
}

function calcDiscount(subtotal) {
  if (!appliedCoupon) return 0;
  const d = appliedCoupon.type === 'percent'
    ? subtotal * Math.min(100, Math.max(0, Number(appliedCoupon.value))) / 100
    : Number(appliedCoupon.value);
  // One coupon per order, capped so it can never exceed the order value.
  return Math.max(0, Math.min(d, subtotal));
}

function couponAppliedLabel(c) {
  if (!c) return '';
  const bit = c.type === 'percent' ? c.value + '%' : eur(Number(c.value)).replace(/,00$/, '');
  return 'Kortingscode toegepast — ' + bit + ' korting';
}

function setCartItemSize(i, size) {
  if (!cart[i]) return;
  const p = PRODUCTS.find(x => x.id === cart[i].id);
  if (p) {
    const max = Math.max(0, maxQtyForProductSize(p, size, cart[i].version) - kitCartQtyUsed(p, size, cart[i].version, cart, cart[i]));
    if (max <= 0) {
      // Zou niet mogen (dropdown toont alleen voorraad-maten), maar NOOIT stil de regel wissen:
      // laat de keuze terugspringen naar de huidige maat.
      showToast('⚠️ Maat ' + size + ' is niet op voorraad');
      renderCart();
      return;
    }
    cart[i].size = size;
    if (cart[i].qty > max) {
      cart[i].qty = max;
      showToast('⚠️ Aantal aangepast aan de voorraad voor deze maat');
    }
  } else {
    cart[i].size = size;
  }
  persistCartState();
  updateCount();
  renderCart();
}

function chQ(i, d) {
  if (d > 0) {
    const maxStock = getMaxQtyForCartItem(cart[i]);
    if (cart[i].qty >= maxStock) {
      showToast('⚠️ Maximum voorraad voor deze maat bereikt');
      return;
    }
  }
  cart[i].qty += d;
  if (cart[i].qty <= 0) cart.splice(i, 1);
  persistCartState();
  updateCount();
  renderCart();
}




// Bijnamen/Engelse namen die klanten typen → zoals het in onze productnamen staat.
// Kopie staat in js/nav-search.js.
const SEARCH_ALIASES = {
  'barca': 'barcelona', 'psg': 'paris', 'spurs': 'tottenham', 'juve': 'juventus', 'atleti': 'atletico', 'bvb': 'dortmund',
  'man utd': 'manchester united', 'man united': 'manchester united', 'man city': 'manchester city',
  'oranje': 'nederland', 'holland': 'nederland', 'england': 'engeland', 'germany': 'duitsland', 'spain': 'spanje',
  'france': 'frankrijk', 'morocco': 'marokko', 'brazil': 'brazili', 'brasil': 'brazili', 'belgium': 'belgi'
};
function searchAliases(q) {
  return Object.keys(SEARCH_ALIASES).reduce((s, k) => s.replace(new RegExp(`(^|\\s)${k}(?=\\s|$)`, 'g'), `$1${SEARCH_ALIASES[k]}`), q);
}

const SEARCH_STOPWORDS = new Set(['shirt', 'shirts', 'shirtje', 'tenue', 'tenues', 'voetbalshirt', 'voetbalshirts', 'jersey', 'trui', 'van', 'met', 'de', 'het', 'een']);
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const wordStart = (text, t) => new RegExp(`\\b${reEsc(t)}`).test(text);
// Eén letter telt alleen als woordbegin ("k" → Kane, Korea), anders ook midden in een woord.
const tokenHit = (hay, t) => wordStart(hay, t) || (t.length > 1 && hay.includes(t));

// loose=false: elk woord moet passen. loose=true: losse woorden die nergens voorkomen
// ("harry kane", "kane shirt") tellen niet mee, zolang er minstens één echt woord (≥3 tekens) past.
function getProductSearchScore(p, queryRaw, loose = false) {
  const q = searchAliases(normalizeSearchText(queryRaw));
  if (!q) return 0;

  const name = normalizeSearchText([p.name, p.kit_group, p.variant_label].filter(Boolean).join(' '));
  const league = normalizeSearchText(p.league || '');
  const cat = normalizeSearchText(p.cat || '');
  const path = normalizeSearchText(String(p.kits_path || '').replace(/\\/g, '/'));
  const season = normalizeSearchText(CONFIG.season || '');
  const hay = `${name} ${league} ${cat} ${path} ${season}`.trim();
  const all = q.split(' ').filter(Boolean);
  if (!all.length) return 0;
  // Algemene woorden ("kane shirt") niet laten meetellen, tenzij er niets anders getypt is
  const real = all.filter((t) => !SEARCH_STOPWORDS.has(t));
  const tokens = real.length ? real : all;

  const hits = tokens.filter((t) => tokenHit(hay, t));
  if (loose ? !hits.some((t) => t.length >= 3) : hits.length !== tokens.length) return 0;

  let score = hits.length * 60;
  if (name === q) score += 300;
  if (name.startsWith(q)) score += 220;
  if (name.includes(q)) score += 170;
  if (league.includes(q)) score += 130;
  if (cat.includes(q)) score += 70;
  if (path.includes(q)) score += 40;

  for (const t of hits) {
    if (name.startsWith(t)) score += 40;
    if (wordStart(name, t)) score += 26;
    if (wordStart(league, t)) score += 18;
    if (wordStart(cat, t)) score += 10;
  }

  return score;
}

// Gerangschikte zoekresultaten: eerst exact (alle woorden), lukt dat niet dan de beste gedeeltelijke treffers.
function searchProducts(list, queryRaw) {
  const rank = (loose) => list
    .map((p) => ({ p, s: getProductSearchScore(p, queryRaw, loose) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((x) => x.p);
  const strict = rank(false);
  return strict.length ? strict : rank(true);
}

function applyNavSearch() {
  const input = document.getElementById('navSearchInput');
  const next = ((input && input.value) || '').trim();
  if (navSearchActiveIndex >= 0 && navSearchSuggestions[navSearchActiveIndex]) {
    openProductFromNavSearch(navSearchSuggestions[navSearchActiveIndex].id);
    return;
  }
  currentSearchTerm = next;
  if (next) {
    // limit 2: alleen bij precies één treffer direct naar het product
    const top = getNavSearchSuggestions(next, 2);
    if (top.length === 1) {
      closeNavSearch();
      goToProductPage(top[0].id);
      return;
    }
    // Homepage heeft geen grid → resultaten tonen in de shop
    if (!document.getElementById('grid')) {
      location.href = 'shop.html?q=' + encodeURIComponent(next);
      return;
    }
  }
  closeNavSearch();
  renderGrid(currentFilterCat);
}

function setSearchTerm(value) {
  currentSearchTerm = (value || '').trim();
  renderGrid();
}

function initRevealAnimations() {
  const io = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) entry.target.classList.add('on');
    });
  }, { threshold: 0.12 });
  document.querySelectorAll('.reveal').forEach(el => io.observe(el));
}

function initKbeMobileTapFixes() {
  initKbeNavToggleAria();
  const catTabs = document.getElementById('catTabs');
  if (catTabs && !catTabs.dataset.kbeDelegated) {
    catTabs.dataset.kbeDelegated = '1';
    catTabs.addEventListener('click', function (e) {
      const btn = e.target && e.target.closest ? e.target.closest('button.ftab') : null;
      if (!btn || !catTabs.contains(btn)) return;
      if (btn.id === 'ftab-voorraad') {
        goToShopVoorraad();
        return;
      }
      const filter = btn.getAttribute('data-cat-filter');
      if (filter != null && filter !== '') setTypeFilter(filter, btn);
    });
  }
}

function setGalleryMainImage(filename, thumbEl) {
  const dMainImg = document.getElementById('dMainImg');
  if (filename) {
    dMainImg.innerHTML = `
      <button type="button" class="d-arrow prev" id="dPrevBtn" onclick="goGallery(-1)" aria-label="Vorige afbeelding">‹</button>
      <img src="${productImgSrc(filename)}" alt="Productafbeelding" onerror="this.style.display='none'">
      <button type="button" class="d-arrow next" id="dNextBtn" onclick="goGallery(1)" aria-label="Volgende afbeelding">›</button>`;
  } else {
    dMainImg.innerHTML = `
      <button type="button" class="d-arrow prev" id="dPrevBtn" onclick="goGallery(-1)" aria-label="Vorige afbeelding" disabled>‹</button>
      <span class="d-noimg" aria-hidden="true"><svg width="96" height="96" viewBox="0 0 24 24" fill="none" stroke="#c3c6bd" stroke-width="1.1" stroke-linejoin="round"><path d="M4 4l4-2 4 2 4-2 4 2v4l-3 1v11H7V9L4 8z"></path></svg></span>
      <button type="button" class="d-arrow next" id="dNextBtn" onclick="goGallery(1)" aria-label="Volgende afbeelding" disabled>›</button>`;
  }
  const thumbs = document.querySelectorAll('#dThumbs .d-thumb');
  thumbs.forEach(t => t.classList.remove('on'));
  if (thumbEl) thumbEl.classList.add('on');
  else if (thumbs[0]) thumbs[0].classList.add('on');
  updateGalleryArrows();
}


function refreshDetailDrawerPrice() {
  const p = PRODUCTS.find(pr => pr.id === currentDetailId);
  const el = document.getElementById('dPrice');
  if (!p || !el) return;
  let total = versionPrice(p, currentVersion);
  if (currentPrinting === 'custom') {
    const pn = (document.getElementById('printName').value || '').trim();
    const num = (document.getElementById('printNumber').value || '').trim();
    const bd = (document.getElementById('printBadges').value || '').trim();
    if (pn || num) total += unitPrintingExtra();
    if (bd) total += unitBadgeExtra();
  }
  el.textContent = eur(total);
}

// Badge-keuze: alleen clubs uit een grote competitie (competitie + Champions League).
// Landenteams/overig krijgen geen badge-veld. Zelfde regels als renderBadgeOptions in js/product-page.js.
function fillBadgeSelect(p) {
  const sel = document.getElementById('printBadges');
  if (!sel) return;
  const league = String(p?.league || '').toLowerCase();
  const map = [['premier', 'Premier League'], ['la liga', 'La Liga'], ['serie a', 'Serie A'], ['bundesliga', 'Bundesliga'], ['erediv', 'Eredivisie'], ['ligue 1', 'Ligue 1'], ['ligue1', 'Ligue 1']];
  const hit = map.find(([k]) => league.includes(k));
  const options = hit ? ['', hit[1], 'Champions League'] : [''];
  sel.innerHTML = options.map(v => `<option value="${v}">${v || 'Geen badge'}</option>`).join('');
  sel.value = '';
  const wrap = sel.closest('div');
  if (wrap) wrap.hidden = options.length === 1;
}

function openDetail(id) {
  goToProductPage(id);
}

function versionPrice(p, version) {
  if ((version || 'fan') === 'player' && p && p.player_price != null && p.player_price !== '') return Number(p.player_price);
  return Number((p && p.price) || 0);
}

function productHasPlayer(p) {
  if (!p) return false;
  if (p.player_price != null && p.player_price !== '') return true;
  const ps = p.player_stock_sizes;
  return !!(ps && typeof ps === 'object' && Object.values(ps).some(q => Number(q) > 0));
}

function productHasSize(p, sizeKey, version = 'all') {
  if (!p || !sizeKey || sizeKey === 'all') return true;
  return kitAvailableSizes([p], version).includes(sizeKey === '2XL' ? 'XXL' : sizeKey);
}

function versionStockSizes(p, version) {
  if (!p) return null;
  if ((version || 'fan') === 'player') {
    const ps = p.player_stock_sizes;
    // Zelfde als product-page.js + place-order.php: zonder aparte player-voorraad deelt Player de gewone
    // voorraad. (Voorheen null → voorraad 0 → Player-regel verdween stil uit de winkelwagen.)
    if (ps && typeof ps === 'object' && Object.keys(ps).length) return ps;
  }
  return (p.stock_sizes && typeof p.stock_sizes === 'object') ? p.stock_sizes : null;
}

async function applyCouponFromCart() {
  const input = document.getElementById('cartCouponInput');
  const feedback = document.getElementById('cartCouponFeedback');
  const code = (input.value || '').trim();
  if (!code) {
    feedback.className = 'cart-coupon-feedback err';
    feedback.textContent = 'Voer een kortingscode in.';
    return;
  }
  feedback.className = 'cart-coupon-feedback';
  feedback.textContent = 'Even geduld…';
  const revision = ++kbeCouponRevision;
  const res = await validateCouponCode(code);
  if (revision !== kbeCouponRevision) return;
  if (res.ok) {
    appliedCoupon = { code: res.code, type: res.type, value: Number(res.value) };
    persistCouponState();
    feedback.className = 'cart-coupon-feedback ok';
    feedback.textContent = couponAppliedLabel(appliedCoupon);
    input.value = res.code;
  } else {
    appliedCoupon = null;
    persistCouponState();
    feedback.className = 'cart-coupon-feedback err';
    feedback.textContent = '✗ ' + (res.error === 'network' ? 'Kon code niet controleren.' : (res.error || 'Ongeldige kortingscode.'));
  }
  renderCart();
  updateModalRecap();
}



async function restoreCouponState() {
  try {
    const raw = localStorage.getItem(COUPON_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.code) return;
    const res = await validateCouponCode(parsed.code);
    if (res.ok) {
      appliedCoupon = { code: res.code, type: res.type, value: Number(res.value) };
    } else {
      localStorage.removeItem(COUPON_STORAGE_KEY);
    }
  } catch (_) {}
}

async function validateCouponCode(raw) {
  const code = (raw || '').trim();
  if (!code) return { ok: false };
  try {
    const r = await fetch('api/coupon_validate.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
      credentials: 'same-origin'
    });
    return await r.json();
  } catch (_) {
    return { ok: false, error: 'network' };
  }
}

// Productkaarten schuiven alleen bij de eerste vulling van het grid binnen. Filteren/sorteren gebeurt
// tientallen keren per bezoek; dan moeten de kaarten er meteen staan (geen herhaalde fade + stagger).
function settleGridEntrance() {
  const grid = document.getElementById('grid');
  if (grid && !grid.dataset.settle) grid.dataset.settle = String(setTimeout(() => grid.classList.add('grid-settled'), 700));
}

// Koppeling voor js/checkout.js: op index/shop is de winkelwagen `cart` + `appliedCoupon` (inline/home.js).
window.kbeCheckoutHost = {
  lines: () => cart,
  coupon: () => appliedCoupon,
  beforeOpen: () => closeCart(),
  clear() { cart = []; appliedCoupon = null; persistCartState(); persistCouponState(); updateCount(); },
  toast: msg => showToast(msg)
};
