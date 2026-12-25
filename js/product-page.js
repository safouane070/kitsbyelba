let pdpCouponRevision = 0;
function kbeWaDigits() {
  const d = String(CONFIG.whatsapp || '31684446255').replace(/\D/g, '');
  return d || '31684446255';
}
let PRODUCTS = [];
let P = null;
let gallery = [];
let gi = 0;
let qty = 1;
let pickedSize = '';
let pickedVersion = 'fan';
let pdpCart = [];
let __kbePdpCartHistory = 0;
const CART_STORAGE_KEY = 'kbe_cart_main';
/** Zelfde sleutel als index.html / shop.html — array van product-id’s */
const WISHLIST_STORAGE_KEY = 'kbe_wishlist_main';
let wishlist = [];

function isWishlisted(id) {
  return wishlist.includes(Number(id));
}
function saveWishlistState() {
  try { localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlist)); } catch (_) {}
}
function syncPdpWishlistButton() {
  const btn = document.getElementById('pdpWishBtn');
  if (!btn || !P) return;
  const on = isWishlisted(P.id);
  btn.classList.toggle('on', on);
  btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  btn.setAttribute('aria-label', on ? 'Verwijderen van wishlist' : 'Toevoegen aan wishlist');
}
function togglePdpWishlist() {
  if (!P) return;
  const pid = Number(P.id);
  const i = wishlist.indexOf(pid);
  const on = i < 0;
  if (on) wishlist.push(pid);
  else wishlist.splice(i, 1);
  saveWishlistState();
  syncPdpWishlistButton();
  const fb = document.getElementById('pdpWishFb');
  if (fb) {
    fb.textContent = on
      ? 'Toegevoegd aan je wishlist. Open Wishlist in het menu om alles te zien.'
      : 'Verwijderd uit je wishlist.';
    fb.hidden = false;
    clearTimeout(window.__pdpWishFbT);
    window.__pdpWishFbT = setTimeout(() => {
      fb.hidden = true;
      fb.textContent = '';
    }, 2600);
  }
}

function initKbeNavToggleAria() { if (window.kbeInitMenu) window.kbeInitMenu(); }
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initKbeNavToggleAria);
} else {
  initKbeNavToggleAria();
}

// Vaste site-promo: 10% / KITSBYELBA in banner; extra codes via admin + api/coupon_validate.php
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

function couponAppliedLabel(c) {
  if (!c) return '';
  const bit = c.type === 'percent' ? c.value + '%' : eur(Number(c.value)).replace(/,00$/, '');
  return 'Kortingscode toegepast — ' + bit + ' korting';
}

function calcPdpDiscount(sub) {
  if (!pdpCoupon) return 0;
  if (pdpCoupon.type === 'percent') return sub * pdpCoupon.value / 100;
  return Math.min(pdpCoupon.value, sub);
}
const COUPON_STORAGE_KEY = 'kbe_coupon_main';
let pdpCoupon = null;

function getStockState(stock){
  const s = Number(stock || 0);
  if (s <= 0) return { key:'out', label:'Niet op voorraad' };
  if (s <= 5) return { key:'low', label:`Nog ${s} op voorraad` };
  return { key:'ok', label:'Op voorraad' };
}
/** Zelfde `in_voorraad`-logica als shop: alleen bij snelle voorraad groene “op voorraad”-tekst; anders nabestelling 7–12 dagen. */
function getPdpStockState(p){
  if (!p) return { key:'out', label:'Niet op voorraad' };
  const ss = versionStockSizes(p, pickedVersion);
  const units = ss ? Object.values(ss).reduce((a, q) => a + Math.max(0, Number(q) || 0), 0) : Number(p.stock || 0);
  if (units <= 0) return { key:'out', label:'Niet op voorraad' };
  // Op voorraad → snelle levering 1–2 werkdagen; anders nabestelling 7–12 werkdagen.
  if (parseInt(p.in_voorraad, 10) === 1) return getStockState(units);
  return { key:'slow', label:'Nabestelling — levering 7–12 werkdagen' };
}
/** Zelfde logica als shop / index: kids-tenues tonen de KIDS Jersey Size Chart bij maat. */
function isKidsProduct(p){
  if (!p) return false;
  const name = String(p.name || '').toLowerCase();
  const desc = String(p.description || '').toLowerCase();
  if (String(p.cat || '').toLowerCase() === 'kids') return true;
  if (name.includes('retro kids')) return true;
  if (name.includes('kids kit') || name.includes(' kids ') || /\bkids\b/.test(name)) return true;
  if (/\bkids\b/.test(desc)) return true;
  return false;
}
/**
 * Fan vs player — gelijk aan shop/index: eerst `version` uit admin, daarna tekst (EN/NL).
 * Spelerskits: geen 3XL/4XL op de PDP (zie renderProduct → allSizes).
 */
function detectPdpProductVersion(p) {
  if (!p) return 'fan';
  const v = String(p.version || '').trim().toLowerCase();
  if (v === 'player' || v === 'fan') return v;
  const hay = `${p.name || ''} ${p.description || ''} ${p.fit_info || ''} ${p.size_advice || ''}`.toLowerCase();
  if (
    hay.includes('player version') ||
    hay.includes('player fit') ||
    hay.includes('players version') ||
    /\bplayer\b/.test(hay)
  ) {
    return 'player';
  }
  if (
    hay.includes('spelersversie') ||
    hay.includes('spelerversie') ||
    hay.includes('spelers versie') ||
    hay.includes('speler versie') ||
    hay.includes('spelers kit') ||
    hay.includes('spelerseditie') ||
    hay.includes('spelers editie')
  ) {
    return 'player';
  }
  if (hay.includes('fan version') || hay.includes('fan fit') || /\bfan\b/.test(hay)) return 'fan';
  if (hay.includes('fanversie') || hay.includes('fan versie') || hay.includes('fansversie')) return 'fan';
  return 'fan';
}
/* Fan = basis (price / stock_sizes); Player = aparte prijs + aparte per-maat voorraad. */
function versionStockSizes(p, version){
  if (!p) return null;
  if (version === 'player') {
    const ps = p.player_stock_sizes;
    // Aparte player-voorraad indien ingesteld; anders deelt Player de gewone voorraad.
    if (ps && typeof ps === 'object' && Object.keys(ps).length) return ps;
  }
  return (p.stock_sizes && typeof p.stock_sizes === 'object') ? p.stock_sizes : null;
}
function versionPrice(p, version){
  if (version === 'player' && p && p.player_price != null && p.player_price !== '') return Number(p.player_price);
  return Number((p && p.price) || 0);
}
function productHasPlayer(p){
  if (!p) return false;
  if (p.player_price != null && p.player_price !== '') return true;
  const ps = p.player_stock_sizes;
  return !!(ps && typeof ps === 'object' && Object.values(ps).some(q => Number(q) > 0));
}
function maxQtyForProductSize(p, sizeStr, version = pickedVersion){
  if (!p || !sizeStr) return 0;
  const ss = versionStockSizes(p, version);
  if (ss && typeof ss === 'object') {
    if (sizeStr === 'XXL' || sizeStr === '2XL') {
      return Math.max(0, Math.floor(Number(ss.XXL || 0) + Number(ss['2XL'] || 0)));
    }
    if (Object.prototype.hasOwnProperty.call(ss, sizeStr)) {
      return Math.max(0, Math.floor(Number(ss[sizeStr]) || 0));
    }
    return 0;
  }
  return Math.max(0, Math.floor(Number(p.stock) || 0));
}
function productHasSellableStock(p){
  if (!p) return false;
  const ss = versionStockSizes(p, pickedVersion);
  if (ss && typeof ss === 'object' && Object.keys(ss).length) {
    return Object.values(ss).some(q => Number(q) > 0);
  }
  return Number(p.stock || 0) > 0;
}
function pdpPrintingMatch(i, po, pn, pnum, pb){
  return (i.printing_option || 'none') === po &&
    (i.print_name || '') === pn &&
    (i.print_number || '') === pnum &&
    (i.print_badges || '') === pb;
}
function pdpQtyUsedForVariant(pId, sizeStr, po, pn, pnum, pb, version){
  const p = PRODUCTS.find(x => Number(x.id) === Number(pId));
  return p ? kitCartQtyUsed(p, sizeStr, version || 'fan', pdpCart) : 0;
}
function clampPdpCartToStock(){
  let changed = false;
  for (let i = pdpCart.length - 1; i >= 0; i--) {
    const item = pdpCart[i];
    const p = PRODUCTS.find(x => x.id === item.id);
    if (!p) continue;
    const max = Math.max(0, maxQtyForProductSize(p, item.size, item.version || 'fan') - kitCartQtyUsed(p, item.size, item.version || 'fan', pdpCart, item));
    if (item.qty > max) {
      item.qty = max;
      changed = true;
    }
    if (item.qty <= 0) {
      pdpCart.splice(i, 1);
      changed = true;
    }
  }
  if (changed) {
    try { localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(pdpCart)); } catch (_) {}
  }
}
function unitBadgeExtraPdp() {
  const v = Number(CONFIG.badgeExtraPrice);
  return Number.isFinite(v) && v >= 0 ? v : 3;
}
/** Stukprijs incl. bedrukking/badge — zelfde regels als addToCart en place-order.php. */
function pdpUnitPrice(f){
  const printAdd = (kitPrintMode(P) === 'custom' || (f.printing_option === 'custom' && (f.print_name || f.print_number))) ? kitPrintFee(P, CONFIG.customPrintingPrice ?? 5) : 0;
  const badgeAdd = f.printing_option === 'custom' && f.print_badges ? unitBadgeExtraPdp() : 0;
  return { unit: versionPrice(P, pickedVersion) + printAdd + badgeAdd, extra: printAdd + badgeAdd, printing: printAdd, badge: badgeAdd };
}
/** Prijs live bijwerken zodra de klant naam/nummer/badge invult: geen verrassing in de winkelwagen. */
function updatePdpPrice(){
  const el = document.getElementById('pPrice');
  if (!el || !P) return;
  const f = getPendingPrintFields();
  syncSamePrintHint();
  const { unit, badge = 0 } = pdpUnitPrice(f);
  el.textContent = eur(unit);
  const nearbyPrice = document.getElementById('pOrderPrice');
  if (nearbyPrice) nearbyPrice.textContent = unit === Number(P.price) ? '' : eur(unit) + ' per shirt';
  const printCost = document.getElementById('pPrintCost');
  if (printCost) printCost.textContent = 'Je eigen naam, nummer of allebei: ' + eur(kitPrintFee(P, CONFIG.customPrintingPrice ?? 5)) + ' extra per shirt.' + (badge > 0 ? ' Je badge kost ' + eur(badge) + ' extra.' : '');
}
function getPendingPrintFields(){
  const fixed = P && ['fixed','none'].includes(kitPrintMode(P));
  const pn = fixed ? '' : (document.getElementById('printName').value || '').trim().slice(0,15).toUpperCase();
  const num = fixed ? '' : (document.getElementById('printNumber').value || '').trim().replace(/\D/g,'').slice(0,2);
  const badges = (document.getElementById('printBadges').value || '').trim();
  const custom = !!(pn || num || badges);
  return {
    printing_option: custom ? 'custom' : 'none',
    print_name: custom ? pn : '',
    print_number: custom ? num : '',
    print_badges: custom ? badges : ''
  };
}
function getLeagueBadgeForProduct(p){
  const league = String(p?.league || '').toLowerCase();
  if (league.includes('premier')) return 'Premier League';
  if (league.includes('la liga')) return 'La Liga';
  if (league.includes('serie a')) return 'Serie A';
  if (league.includes('bundesliga')) return 'Bundesliga';
  if (league.includes('erediv')) return 'Eredivisie';
  if (league.includes('ligue 1') || league.includes('ligue1')) return 'Ligue 1';
  return '';
}
function renderBadgeOptions(p){
  const sel = document.getElementById('printBadges');
  if (!sel) return;
  const current = (sel.value || '').trim();
  const options = [''];
  const leagueBadge = getLeagueBadgeForProduct(p);
  // Champions League alleen bij clubs uit een grote competitie — niet bij landenteams (Curaçao, WK) of overig.
  if (leagueBadge) options.push(leagueBadge, 'Champions League');
  sel.innerHTML = options.map(v => `<option value="${v}">${v || 'Geen badge'}</option>`).join('');
  sel.value = options.includes(current) ? current : '';
  const noChoice = options.length === 1;
  sel.hidden = noChoice;
  const lbl = document.querySelector('label[for="printBadges"]');
  if (lbl) lbl.hidden = noChoice;
}
function productImgSrc(file){
  if(!file) return '';
  let s = String(file).trim().replace(/\\/g,'/').replace(/^\/+/,'');
  if(/^https?:\/\//i.test(s)) return s;
  const enc = (seg) => encodeURIComponent(seg);
  if (/^kits\//i.test(s)) return s.split('/').filter(Boolean).map(enc).join('/');
  const prefix = 'uploads/products/';
  while(s.toLowerCase().startsWith(prefix)) s = s.slice(prefix.length);
  if(!s) return '';
  if(s.indexOf('/') !== -1) return prefix + s.split('/').filter(Boolean).map(enc).join('/');
  return prefix + enc(s);
}

function slugify(name){ return (name||'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,''); }
function shareSlug(p){ return `${p.id}-${slugify(p.name)}`; }
function escHtml(s){ return String(s??'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function parseIdFromQuery(){
  const q = new URLSearchParams(location.search);
  const s = q.get('slug') || '';
  const fromSlug = parseInt(s.split('-')[0],10);
  if (Number.isFinite(fromSlug)) return fromSlug;
  const fromId = parseInt(q.get('id') || '',10);
  return Number.isFinite(fromId) ? fromId : null;
}


Promise.all([
  fetch('api/config.php').then(r=>r.json()).catch(()=>({})),
  fetch('api/products.php?view=detail').then(async r => {
    const j = await r.json().catch(() => []);
    return Array.isArray(j) ? j : [];
  }).catch(() => [])
]).then(async ([cfg, prods])=>{
  Object.assign(CONFIG,cfg||{});
  PRODUCTS = prods || [];
  const id = parseIdFromQuery();
  // Nooit terugvallen op een willekeurig ander product: een oude link moet niet het verkeerde shirt tonen.
  P = PRODUCTS.find(x=>x.id===id) || null;
  if(!P){
    // Lege lijst = API/netwerk faalde, niet 'product weg'.
    // Server weet het zeker (404) → altijd de nette 'niet beschikbaar'-staat, ook als de catalogus leeg is
    if (PRODUCTS.length || document.body.dataset.pdpGone) showPdpGone(); else document.getElementById('pName').textContent = 'Kon het shirt niet laden. Vernieuw de pagina.';
    return;
  }
  // Default versie: Fan, tenzij Fan geen voorraad heeft maar Player wel.
  pickedVersion = (function(){
    const fanOk = (P.stock_sizes && typeof P.stock_sizes === 'object')
      ? Object.values(P.stock_sizes).some(q => Number(q) > 0)
      : Number(P.stock || 0) > 0;
    return (!fanOk && productHasPlayer(P)) ? 'player' : 'fan';
  })();
  // Shared cart key with index.html (with fallback migration from legacy key)
  try {
    pdpCart = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || '[]');
  } catch (_) {
    pdpCart = [];
  }
  if (!Array.isArray(pdpCart) || !pdpCart.length) {
    try {
      const legacy = JSON.parse(localStorage.getItem('kbe_cart') || '[]');
      if (Array.isArray(legacy) && legacy.length) {
        pdpCart = legacy;
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(pdpCart));
        localStorage.removeItem('kbe_cart');
      }
    } catch (_) {}
  }
  try {
    const wr = localStorage.getItem(WISHLIST_STORAGE_KEY);
    const parsed = wr ? JSON.parse(wr) : [];
    wishlist = Array.isArray(parsed) ? parsed.map(Number).filter(Number.isFinite) : [];
  } catch (_) {
    wishlist = [];
  }
  await restoreCouponState();
  recalcPdpCartLinePrices();
  clampPdpCartToStock();
  renderProduct();
  renderPdpCart();
  const repeatQuery = new URLSearchParams(location.search);
  if (repeatQuery.get('another') === '1' && kitAnotherNameHref(P, {})) {
    configureAnotherShirt({size:repeatQuery.get('size'), version:repeatQuery.get('version')});
  }
});

/** Zelfde prijslogica als place-order.php: bedrukking (naam/nummer) + optionele badge. */
function recalcPdpCartLinePrices() {
  if (!Array.isArray(pdpCart) || !PRODUCTS.length) return;
  let changed = false;
  pdpCart.forEach(i => {
    const p = PRODUCTS.find(x => x.id === i.id);
    if (!p) return;
    const opt = (i.printing_option || 'none') === 'custom' ? 'custom' : 'none';
    const pn = String(i.print_name || '').trim();
    const num = String(i.print_number || '').trim();
    const bd = String(i.print_badges || '').trim();
    const printAdd = opt === 'custom' && (pn || num) ? kitPrintFee(p, CONFIG.customPrintingPrice ?? 5) : 0;
    const badgeAdd = opt === 'custom' && bd ? unitBadgeExtraPdp() : 0;
    const expected = versionPrice(p, i.version || 'fan') + printAdd + badgeAdd;
    if (Math.abs(Number(i.price) - expected) > 0.005) {
      i.price = expected;
      changed = true;
    }
  });
  if (changed) {
    try { localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(pdpCart)); } catch (_) {}
  }
}

async function restoreCouponState(){
  try{
    const raw = localStorage.getItem(COUPON_STORAGE_KEY);
    if(!raw) return;
    const parsed = JSON.parse(raw);
    if(!parsed || !parsed.code) return;
    const res = await validateCouponCode(parsed.code);
    if(res.ok){
      pdpCoupon = { code: res.code, type: res.type, value: Number(res.value) };
    } else {
      localStorage.removeItem(COUPON_STORAGE_KEY);
    }
  }catch(_){}
}
function persistCouponState(){
  try{
    if(pdpCoupon) localStorage.setItem(COUPON_STORAGE_KEY, JSON.stringify(pdpCoupon));
    else localStorage.removeItem(COUPON_STORAGE_KEY);
  }catch(_){}
}

const orderedImages = p => productFaces(p);

let stockNotifySize = '';
let stockNotifyCsrf = '';

function openStockNotify(sz) {
  stockNotifySize = sz;
  const panel = document.getElementById('stockNotifyPanel');
  const hint = document.getElementById('stockNotifyHint');
  const fb = document.getElementById('stockNotifyFb');
  if (fb) {
    fb.textContent = '';
    fb.style.color = '';
  }
  if (hint) {
    hint.textContent = 'We mailen je wanneer maat ' + sz + ' weer op voorraad is:';
  }
  if (panel) {
    panel.classList.add('on');
  }
  const em = document.getElementById('stockNotifyEmail');
  if (em) {
    em.focus();
  }
}

async function submitStockNotify() {
  const email = (document.getElementById('stockNotifyEmail').value || '').trim();
  const fb = document.getElementById('stockNotifyFb');
  if (!email || !email.includes('@')) {
    if (fb) {
      fb.style.color = '#991b1b';
      fb.textContent = 'Voer een geldig e-mailadres in.';
    }
    return;
  }
  if (!P || !stockNotifySize) return;
  try {
    const csrf = await ensureStockNotifyCsrf();
    const r = await fetch('api/stock_notify.php', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body: JSON.stringify({ email, product_id: P.id, size: stockNotifySize, csrf_token: csrf }),
      credentials: 'same-origin'
    });
    const j = await r.json();
    if (j.ok) {
      if (fb) {
        fb.style.color = '#065f46';
        fb.textContent = 'Je staat op de lijst — we mailen zodra deze maat terug is.';
      }
    } else {
      if (fb) {
        fb.style.color = '#991b1b';
        fb.textContent = j.error || 'Kon niet opslaan.';
      }
    }
  } catch (e) {
    if (fb) {
      fb.style.color = '#991b1b';
      fb.textContent = 'Netwerkfout — probeer opnieuw.';
    }
  }
}

async function ensureStockNotifyCsrf() {
  if (stockNotifyCsrf) return stockNotifyCsrf;
  const r = await fetch('api/checkout_csrf.php', { credentials: 'same-origin' });
  const j = await r.json();
  if (!r.ok || !j || !j.ok || !j.csrf) throw new Error('csrf');
  stockNotifyCsrf = String(j.csrf);
  return stockNotifyCsrf;
}

function syncPdpAddButtons() {
  if (!P) return;
  const ss = versionStockSizes(P, pickedVersion);
  const totalOut = ss ? Object.values(ss).every(q => Number(q) <= 0) : Number(P.stock || 0) <= 0;
  const addBtn = document.getElementById('addBtn');
  const stickyBtn = document.getElementById('stickyAddBtn');
  addBtn.disabled = totalOut;
  addBtn.textContent = totalOut ? 'Niet op voorraad' : pickedSize ? 'In winkelwagen' : 'Kies je maat';
  syncKitSummary();
  syncQtyLimit();
  addBtn.style.background = '';
  if (stickyBtn) {
    stickyBtn.disabled = totalOut;
    stickyBtn.textContent = addBtn.textContent;
    stickyBtn.style.background = '';
  }
  const levNote = document.getElementById('pdpLeverNote');
  if (levNote) {
    const quick = parseInt(P.in_voorraad, 10) === 1;
    if (totalOut || !quick) {
      levNote.classList.remove('show');
      levNote.hidden = true;
      levNote.textContent = '';
    } else {
      levNote.textContent = 'Levering in 1–2 werkdagen';
      levNote.classList.add('show');
      levNote.hidden = false;
    }
  }
}

function renderVersionToggle(){
  const row = document.getElementById('versieRow');
  const lbl = document.getElementById('versieLbl');
  if (!row || !lbl) return;
  // Do not offer a second version unless the catalog explicitly defines it.
  const hasPlayer = productHasPlayer(P);
  lbl.hidden = !hasPlayer; row.hidden = !hasPlayer;
  if (!hasPlayer) { row.innerHTML = ''; return; }
  const opts = [{ key: 'fan', label: 'Fan (standaard)' }, { key: 'player', label: 'Player-uitvoering' }];
  row.innerHTML = opts.map(o => {
    const on = pickedVersion === o.key ? ' on' : '';
    const price = versionPrice(P, o.key);
    return `<button type="button" class="versie-btn${on}" onclick="pickVersion('${o.key}')">`
      + `<span class="versie-name">${o.label}</span>`
      + `<span class="versie-price">${eur(price)}</span>`
      + `</button>`;
  }).join('') + '<p class="versie-help">Fan valt ruimer en draagt comfortabel. Player zit strakker, zoals de spelers hem dragen: neem vaak één maat groter.</p>';
}
function pickVersion(v){
  const nv = (v === 'player') ? 'player' : 'fan';
  if (nv === pickedVersion) return;
  pickedVersion = nv;
  pickedSize = '';        // maat resetten: maten en voorraad verschillen per versie
  qty = 1;
  const qv = document.getElementById('qtyV'); if (qv) qv.textContent = '1';
  renderProduct();
}
function renderKitChoices() {
  const n = splitPlayerName(P.name);
  const members = kitFamilyMembers(P, PRODUCTS);
  const section = document.getElementById('kitChoices');
  section.hidden = members.length < 2; // één keuze is geen keuze
  document.getElementById('kitPlayerChoices').innerHTML = members.map(x => {
    const part = splitPlayerName(x.name);
    const label = kitVariantLabel(x);
    const on = x.id === P.id;
    const sizes = kitAvailableSizes([x]);
    const price = Number(x.price) + (kitPrintMode(x) === 'custom' ? kitPrintFee(x, CONFIG.customPrintingPrice ?? 5) : 0);
    return '<a class="kit-player-choice' + (on ? ' is-selected' : '') + '" href="product.php?slug=' + encodeURIComponent(shareSlug(x)) + '"' + (on ? ' aria-current="page"' : '') + '><strong>' + escHtml(label) + '</strong><span>' + escHtml(eur(price) + ' · ' + (sizes.length ? sizes.join(' · ') : 'Uitverkocht')) + '</span></a>';
  }).join('');
  const fixed = ['fixed','none'].includes(kitPrintMode(P));
  const fields = document.getElementById('customPrintFields');
  fields.hidden = fixed;
  ['printName','printNumber'].forEach(id => { const el = document.getElementById(id); el.disabled = fixed; if (fixed) el.value = ''; });
  const included = document.getElementById('kitPrintIncluded');
  included.hidden = !fixed;
  included.textContent = kitPrintMode(P) === 'fixed' ? kitVariantLabel(P) + ' is inbegrepen in de prijs. Je ontvangt deze spelersbedrukking.' : 'Je ontvangt dit shirt zonder naam en nummer.';
  const own = members.some(x => ['optional','custom'].includes(kitPrintMode(x)));
  document.getElementById('kitCustomRequest').hidden = own;
  document.getElementById('kitCustomRequest').href = 'https://wa.me/' + kbeWaDigits() + '?text=' + encodeURIComponent('Hoi! Ik wil ' + (P.kit_group || n.kit) + ' met mijn eigen naam en nummer. Is dat mogelijk?');
}
function syncKitSummary() {
  if (!P) return;
  const n = splitPlayerName(P.name);
  const el = document.getElementById('kitSelectionSummary');
  if (el) el.textContent = pickedSize
    ? (n.player ? n.player + ' #' + n.num + ' · ' : '') + 'Maat ' + pickedSize + ' · ' + (parseInt(P.in_voorraad,10) === 1 ? 'Levering 1–2 werkdagen' : 'Nabestelling 7–12 werkdagen')
    : '';
}
function getPdpSizes(p, version) {
  const stock = versionStockSizes(p, version);
  if (isKidsProduct(p) && stock) {
    const numeric = Object.keys(stock).filter(s => /^\d{2,3}$/.test(s)).sort((a, b) => Number(a) - Number(b));
    if (numeric.length) return numeric;
  }
  const adult = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];
  return stock && version !== 'player' ? [...adult, '3XL', '4XL'] : adult;
}
function renderProduct(){
  renderKitChoices();
  const snp = document.getElementById('stockNotifyPanel');
  if (snp) {
    snp.classList.remove('on');
  }
  stockNotifySize = '';
  const snFb = document.getElementById('stockNotifyFb');
  if (snFb) {
    snFb.textContent = '';
  }

  document.title = `${P.name} | KitsByElbaa`;
  document.getElementById('pName').textContent = P.name;
  document.getElementById('mainImg').alt = P.name;
  updatePdpPrice();
  renderVersionToggle();
  const stock = getPdpStockState(P);
  const stockEl = document.getElementById('pStock');
  stockEl.className = 'stock-note ' + stock.key;
  stockEl.textContent = stock.label;
  const ss = versionStockSizes(P, pickedVersion);
  const isPlayer = (pickedVersion === 'player');
  const allSizes = getPdpSizes(P, pickedVersion);
  syncPdpAddButtons();
  renderBadgeOptions(P);
  const kChart = document.getElementById('kidsJerseyChartPdp');
  if (kChart) kChart.hidden = !isKidsProduct(P);

  let anyOut = false;
  document.getElementById('sizes').innerHTML = allSizes.map(sz => {
    const qty = ss
      ? (sz === 'XXL' ? (Number(ss.XXL ?? 0) + Number(ss['2XL'] ?? 0)) : Number(ss[sz] ?? 0))
      : (isPlayer ? 0 : (Number(P.stock||0) > 0 ? 99 : 0));
    const isOut = qty <= 0;
    if (isOut) anyOut = true;
    const isLow = !isOut && qty <= 5;
    const stockLabel = isOut ? 'Uit' : isLow ? `${qty} over` : '';
    return `<div class="sz-wrap">
      <button type="button" class="sz${isOut?' out':isLow?' low':''}" onclick="${isOut?`openStockNotify('${sz}')`:`pickSize(this,'${sz}')`}"
      data-size="${sz}" data-qty="${qty}"${isOut?` title="Uitverkocht — klik en we mailen je zodra maat ${sz} terug is"`:''}>
      ${sz}${stockLabel ? `<span class="sz-stock">${stockLabel}</span>` : ''}
    </button>
    </div>`;
  }).join('') + (anyOut ? `<button type="button" class="sz-help sz-more" aria-expanded="false" onclick="toggleSoldOutSizes(this)">Staat jouw maat er niet bij?</button>` : '');
  gallery = orderedImages(P);
  gi = 0;
  renderGallery();
  const details = kbeProductDetails(P, pickedVersion);
  Object.entries(details).forEach(([id, text]) => {
    const element = document.getElementById(id);
    element.textContent = text;
    const section = element.closest('section');
    if (section) section.hidden = !text;
  });
  renderReco();
  syncPdpWishlistButton();
}

let lightboxReturnFocus = null;
let lightboxPreviousOverflow = '';
// Vrijstaande versie (~50 kB i.p.v. ~400 kB); het origineel blijft in de vergroting.
function cutoutSrc(full) {
  return kitCutoutSrc(full);
}
function pdpShow(img, file) {
  const full = productImgSrc(file);
  const cut = cutoutSrc(full);
  img.onerror = cut === full ? null : () => { img.onerror = null; img.src = full; };
  if (img.getAttribute('src') !== cut) img.src = cut;
}

function renderGallery(){
  const main = document.getElementById('mainImg');
  const t = document.getElementById('thumbs');
  document.querySelectorAll('.garr, .lb-arr').forEach(b => { b.hidden = gallery.length < 2; });
  if (!gallery.length) {
    main.removeAttribute('src');
    main.alt = 'Geen afbeelding';
    t.innerHTML = '';
    return;
  }
  pdpShow(main, gallery[gi]);
  main.alt = (P?.name || 'Product') + ' — afbeelding ' + (gi + 1);
  main.onclick = () => openLightbox();
  // Keep thumbnail buttons mounted so arrow navigation preserves keyboard focus.
  if (t.children.length !== gallery.length) {
    t.innerHTML = gallery.map((g, idx) => `<button type="button" class="thumb" onclick="setImg(${idx})" aria-label="Afbeelding ${idx + 1} bekijken"><img alt="" width="90" height="112"></button>`).join('');
  }
  Array.from(t.querySelectorAll('img')).forEach((img, idx) => pdpShow(img, gallery[idx]));
  Array.from(t.children).forEach((button, idx) => {
    button.classList.toggle('on', idx === gi);
    button.setAttribute('aria-pressed', String(idx === gi));
  });
  const lb = document.getElementById('lightbox');
  if (lb.classList.contains('on')) {
    document.getElementById('lbImg').src = productImgSrc(gallery[gi]);
    document.getElementById('lbImg').alt = main.alt;
  }
}
function setImg(i){ gi = i; renderGallery(); }
function shiftImg(d){ if (!gallery.length) return; gi = (gi + d + gallery.length) % gallery.length; renderGallery(); }
function openLightbox(){
  if (!gallery.length) return;
  const lb = document.getElementById('lightbox');
  if (lb.classList.contains('on')) return;
  lightboxReturnFocus = document.activeElement;
  lightboxPreviousOverflow = document.documentElement.style.overflow;
  lb.classList.add('on');
  lb.setAttribute('aria-hidden', 'false');
  for (let branch = lb; branch.parentElement; branch = branch.parentElement) {
    Array.from(branch.parentElement.children).forEach(el => {
      if (el !== branch && !el.inert && !['SCRIPT','STYLE'].includes(el.tagName)) {
        el.inert = true; el.dataset.lightboxInert = 'true';
      }
    });
    if (branch.parentElement === document.body) break;
  }
  renderGallery();
  document.documentElement.style.overflow = 'hidden';
  lb.querySelector('.close').focus();
}
function closeLightbox(){
  const lb = document.getElementById('lightbox');
  if (!lb.classList.contains('on')) return;
  lb.classList.remove('on');
  lb.setAttribute('aria-hidden', 'true');
  document.querySelectorAll('[data-lightbox-inert]').forEach(el => {
    el.inert = false;
    delete el.dataset.lightboxInert;
  });
  document.documentElement.style.overflow = lightboxPreviousOverflow;
  if (lightboxReturnFocus?.isConnected) lightboxReturnFocus.focus();
}
function handleGalleryKeydown(e){
  const lb = document.getElementById('lightbox');
  const open = lb.classList.contains('on');
  if (open && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); closeLightbox(); return; }
  if (open && e.key === 'Tab') {
    const buttons = Array.from(lb.querySelectorAll('button'));
    const next = (buttons.indexOf(document.activeElement) + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length;
    e.preventDefault();
    buttons[next].focus();
    return;
  }
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (e.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
  if (!open && !e.target.closest('.gallery')) return;
  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    e.preventDefault();
    shiftImg(e.key === 'ArrowLeft' ? -1 : 1);
  } else if (e.target.id === 'mainImg' && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault();
    openLightbox();
  }
}
function toggleSoldOutSizes(btn){
  const open = document.getElementById('sizes').classList.toggle('show-out');
  btn.setAttribute('aria-expanded', String(open));
  btn.textContent = open ? 'Klik op een uitverkochte maat, dan mailen we je zodra die terug is' : 'Staat jouw maat er niet bij?';
}
function pickSize(el,s){
  if(!P) return;
  const qAvail = Number(el.dataset.qty ?? 0);
  if(qAvail <= 0) return;
  document.querySelectorAll('.sz').forEach(x=>x.classList.remove('on'));
  el.classList.add('on');
  pickedSize = el.dataset.size || s;
  const repeatNotice = document.getElementById('anotherShirtNotice');
  if (repeatNotice && !repeatNotice.hidden) repeatNotice.textContent = 'Vul de naam en het nummer voor het volgende shirt in.';
  qty = 1;
  document.getElementById('qtyV').textContent = String(qty);
  syncSamePrintHint();
  syncPdpAddButtons();
}
function chgQty(d){
  if(!P || !pickedSize) return;
  const pr = getPendingPrintFields();
  const max = maxQtyForProductSize(P, pickedSize);
  const used = pdpQtyUsedForVariant(P.id, pickedSize, pr.printing_option, pr.print_name, pr.print_number, pr.print_badges, pickedVersion);
  const remaining = Math.max(0, max - used);
  if (remaining <= 0) {
    qty = 1;
    document.getElementById('qtyV').textContent = String(qty);
    return;
  }
  let next = qty + d;
  if (next < 1) next = 1;
  if (next > remaining) next = remaining;
  qty = next;
  document.getElementById('qtyV').textContent = String(qty);
  syncSamePrintHint();
  syncQtyLimit();
}
/** + uit zodra je de voorraad van deze maat bereikt, met uitleg i.p.v. een knop die stil niets doet. */
function syncQtyLimit(){
  const plus = document.getElementById('qtyPlus'), minus = document.getElementById('qtyMinus'), hint = document.getElementById('qtyMax');
  if (!plus || !minus) return;
  let remaining = 0;
  if (P && pickedSize) {
    const pr = getPendingPrintFields();
    remaining = Math.max(0, maxQtyForProductSize(P, pickedSize) - pdpQtyUsedForVariant(P.id, pickedSize, pr.printing_option, pr.print_name, pr.print_number, pr.print_badges, pickedVersion));
  }
  plus.disabled = !pickedSize || qty >= remaining;
  minus.disabled = qty <= 1;
  if (hint) {
    hint.hidden = !(pickedSize && remaining > 0 && qty >= remaining);
    hint.textContent = 'Max. ' + remaining + ' op voorraad in maat ' + (pickedSize || '');
  }
}

function pdpToast(msg, type){
  let t = document.getElementById('pdpToastEl');
  if (!t) { t = document.createElement('div'); t.id = 'pdpToastEl'; document.body.appendChild(t); }
  const icons = {
    error:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="9"></circle><path d="M12 8v5M12 16.4v.01"></path></svg>',
    success: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"></path></svg>'
  };
  t.className = 'toast' + (type ? ' toast--' + type : '');
  t.innerHTML = (icons[type] ? `<span class="toast-ico">${icons[type]}</span>` : '') + '<span class="toast-msg"></span>';
  t.querySelector('.toast-msg').textContent = String(msg);
  void t.offsetWidth;
  t.classList.add('on');
  clearTimeout(pdpToast._t);
  pdpToast._t = setTimeout(() => t.classList.remove('on'), 2800);
}
function addToCart(){
  if(!P) return;
  if(!productHasSellableStock(P)){ pdpToast('Dit product is niet op voorraad.', 'error'); return; }
  if(!pickedSize){ pdpToast('Kies eerst een maat.', 'error'); return; }
  const nameEl = document.getElementById('printName');
  const numEl = document.getElementById('printNumber');
  let pn = (nameEl.value || '').trim().slice(0,15).toUpperCase();
  const numRaw = (numEl.value || '').trim();
  let num = numRaw.replace(/\D/g,'').slice(0,4);
  if(numRaw && (!/^[0-9]{1,2}$/.test(numRaw) || Number(numRaw) < 1)){ pdpToast('Kies een nummer van 1 tot en met 99.', 'error'); return; }
  nameEl.value = pn;
  numEl.value = num;
  if (['fixed','none'].includes(kitPrintMode(P))) { pn = ''; num = ''; }
  if (kitPrintMode(P) === 'custom' && !pn && !num) { pdpToast('Vul je eigen naam en/of nummer in.', 'error'); nameEl.focus(); return; }
  let badges = (document.getElementById('printBadges').value || '').trim();
  const custom = !!(pn || num || badges);
  if (!custom) { pn = ''; num = ''; badges = ''; }
  const printing_option = custom ? 'custom' : 'none';
  const maxAllowed = maxQtyForProductSize(P, pickedSize);
  const used = pdpQtyUsedForVariant(P.id, pickedSize, printing_option, pn, num, badges, pickedVersion);
  const remaining = maxAllowed - used;
  const addQty = Math.min(Math.max(1, Number(qty) || 1), Math.max(0, remaining));
  if (addQty <= 0 || remaining <= 0) {
    pdpToast('Onvoldoende voorraad voor deze maat (' + maxAllowed + ' beschikbaar voor deze optie).', 'error');
    return;
  }
  const unit = pdpUnitPrice({ printing_option, print_name: pn, print_number: num, print_badges: badges }).unit;
  const cartItem = {
    id: P.id,
    name: P.name,
    league: P.league,
    cat: P.cat,
    emoji: P.emoji || '👕',
    image: P.image || '',
    image2: P.image2 || '',
    image3: P.image3 || '',
    stock: maxAllowed,
    size: pickedSize,
    version: pickedVersion,
    printing_option,
    print_name: pn,
    print_number: num,
    print_badges: badges,
    price: unit,
    qty: addQty
  };
  const sameIdx = pdpCart.findIndex(i =>
    i.id === P.id && i.size === pickedSize && (i.version || 'fan') === pickedVersion && pdpPrintingMatch(i, printing_option, pn, num, badges)
  );
  if (sameIdx >= 0) {
    pdpCart[sameIdx].qty = Math.min(maxAllowed, Number(pdpCart[sameIdx].qty || 0) + addQty);
  } else {
    pdpCart.push(cartItem);
  }
  qty = 1;
  document.getElementById('qtyV').textContent = '1';
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(pdpCart));
  renderPdpCart();
  const repeatNotice = document.getElementById('anotherShirtNotice');
  if (repeatNotice) repeatNotice.hidden = true;
  syncSamePrintHint();

  syncPdpAddButtons();
  openPdpCart();
}

// Sticky koopbalk (mobiel/tablet): alleen tonen als de echte "In winkelwagen" omhoog uit beeld is,
// zodat er nooit twee dezelfde knoppen tegelijk in beeld staan.
(function initStickyBuyBar() {
  const bar = document.querySelector('.sticky');
  const btn = document.getElementById('addBtn');
  if (!bar || !btn) return;
  const recommendations = document.querySelector('.reco');
  const sync = () => {
    const afterOrderButton = btn.getBoundingClientRect().bottom < 0;
    const beforeRecommendations = !recommendations || getComputedStyle(recommendations).display === 'none'
      || recommendations.getBoundingClientRect().top >= innerHeight;
    bar.classList.toggle('on', afterOrderButton && beforeRecommendations);
  };
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(sync);
    observer.observe(btn);
    if (recommendations) observer.observe(recommendations);
  } else window.addEventListener('scroll', sync, {passive:true});
  window.addEventListener('resize', sync);
  sync();
})();

// Maattabel-venster: klik op de achtergrond sluit het (Escape en ✕ doet <dialog> zelf)
(function initSizeGuideDialog() {
  const dlg = document.getElementById('sizeGuideDlg');
  if (dlg) dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
})();

function openStickyWhatsApp() {
  const size = document.querySelector('.sz.on')?.textContent?.trim() || '';
  const bits = [
    'Hi! Ik wil deze graag bestellen:',
    P ? P.name : '',
    size ? `(maat ${size})` : ''
  ].filter(Boolean);
  const msg = bits.join(' ');
  const wa = 'https://wa.me/' + kbeWaDigits() + '?text=' + encodeURIComponent(msg);
  window.open(wa, '_blank');
}

document.getElementById('printName').addEventListener('input', function(){
  this.value = this.value.slice(0,15);
  updatePdpPrice();
});
document.getElementById('printNumber').addEventListener('input', function(){
  this.value = this.value.replace(/\D/g,'').slice(0,4);
  updatePdpPrice();
});
document.getElementById('printBadges').addEventListener('change', updatePdpPrice);

function goToCart(){
  // Afrekenen gebeurt hier, in hetzelfde bestelvenster als op index/shop (includes/checkout.php + js/checkout.js)
  if (!Array.isArray(pdpCart) || !pdpCart.length) {
    pdpToast('Je winkelwagen is leeg — voeg eerst een tenue toe.', 'error');
    return;
  }
  openModal();
}

// Koppeling voor js/checkout.js: op de productpagina is de winkelwagen `pdpCart` + `pdpCoupon`.
window.kbeCheckoutHost = {
  lines: () => pdpCart,
  coupon: () => pdpCoupon,
  beforeOpen: () => closePdpCart(),
  clear() {
    pdpCart = [];
    pdpCoupon = null;
    persistCouponState();
    try { localStorage.setItem(CART_STORAGE_KEY, '[]'); } catch (_) {}
    renderPdpCart();
  },
  toast: msg => pdpToast(String(msg).replace(/^\s*(⚠️|❌|✗)\s*/, ''), 'error')
};

function openPdpCart(){
  const pc = document.getElementById('pcart');
  const alreadyOpen = pc.classList.contains('on');
  document.getElementById('pcbg').classList.add('on');
  pc.classList.add('on');
  document.documentElement.style.overflow = 'hidden';
  if (!alreadyOpen) {
    try {
      history.pushState({ kbePdpCart: 1 }, '');
      __kbePdpCartHistory++;
    } catch (_) {}
  }
}
window.addEventListener('popstate', function () {
  const pc = document.getElementById('pcart');
  if (pc && pc.classList.contains('on')) {
    document.getElementById('pcbg').classList.remove('on');
    pc.classList.remove('on');
    document.documentElement.style.overflow = '';
    __kbePdpCartHistory = Math.max(0, __kbePdpCartHistory - 1);
  }
});
function closePdpCart(){
  const pc = document.getElementById('pcart');
  if (!pc.classList.contains('on')) return;
  document.getElementById('pcbg').classList.remove('on');
  pc.classList.remove('on');
  document.documentElement.style.overflow = '';
  if (__kbePdpCartHistory > 0) {
    __kbePdpCartHistory--;
    try { history.back(); } catch (_) {}
  }
}
function configureAnotherShirt(line) {
  if (!P || !kitAnotherNameHref(P, line)) return;
  pickedVersion = line.version === 'player' && productHasPlayer(P) ? 'player' : 'fan';
  pickedSize = '';
  qty = 1;
  ['printName','printNumber','printBadges'].forEach(id => { document.getElementById(id).value = ''; });
  document.getElementById('qtyV').textContent = '1';
  renderProduct();
  // A shirt already in this cart cannot be promised to the next person as well.
  document.querySelectorAll('#sizes .sz').forEach(button => {
    const size = button.dataset.size;
    const available = Math.max(0, maxQtyForProductSize(P, size, pickedVersion) - kitCartQtyUsed(P, size, pickedVersion, pdpCart));
    if (Number(button.dataset.qty) > 0 && available === 0) {
      button.disabled = true;
      button.classList.add('out');
      button.title = 'Deze maat zit al helemaal in je mand.';
      const stockLabel = button.querySelector('.sz-stock');
      if (stockLabel) stockLabel.textContent = 'In je mand';
    }
    button.dataset.qty = String(available);
  });
  const requestedSize = String(line.size || '');
  const remaining = maxQtyForProductSize(P, requestedSize, pickedVersion) - kitCartQtyUsed(P, requestedSize, pickedVersion, pdpCart);
  const sizeButton = Array.from(document.querySelectorAll('#sizes .sz')).find(button => button.dataset.size === requestedSize);
  if (remaining > 0 && sizeButton) pickSize(sizeButton, requestedSize);
  const notice = document.getElementById('anotherShirtNotice');
  notice.hidden = false;
  notice.textContent = pickedSize ? 'Vul de naam en het nummer voor het volgende shirt in.' : 'Kies een andere maat voor het volgende shirt. Je vorige shirt staat al in je mand.';
  requestAnimationFrame(() => {
    const target = pickedSize ? document.getElementById('printName') : document.getElementById('sizes');
    target.scrollIntoView({block:'center', behavior:'instant'});
    if (pickedSize) target.focus({preventScroll:true});
    else document.querySelector('#sizes .sz:not(.out)')?.focus({preventScroll:true});
  });
}
function prepareAnotherShirt(index) {
  const line = pdpCart[index];
  if (!line) return;
  const product = PRODUCTS.find(p => Number(p.id) === Number(line.id));
  const href = kitAnotherNameHref(product, line);
  if (!href) return;
  if (Number(P?.id) !== Number(line.id)) { location.assign(href); return; }
  closePdpCart();
  configureAnotherShirt(line);
}
function syncSamePrintHint() {
  const hint = document.getElementById('samePrintHint');
  if (!hint || !P) return;
  const fields = getPendingPrintFields();
  hint.hidden = !(qty > 1 && (kitPrintMode(P) === 'custom' || fields.print_name || fields.print_number));
}
function renderPdpCart(){
  const body = document.getElementById('pcartBody');
  const title = document.getElementById('pcartTitle');
  const totalEl = document.getElementById('pcartTotal');
  const navCount = document.getElementById('cartNProduct');
  const count = pdpCart.reduce((s,i)=>s+Number(i.qty||1),0);
  const subtotal = pdpCart.reduce((s,i)=>s+Number(i.price||0)*Number(i.qty||1),0);
  const amounts = kbeCartTotals(pdpCart, CONFIG, pdpCoupon);
  const discount = amounts.discount;
  title.textContent = `Winkelwagen · ${count}`;
  document.querySelector('.pdp-cart-foot').hidden = !pdpCart.length;
  const cartDetails = document.getElementById('pdpCartDetails');
  if (cartDetails) cartDetails.hidden = !pdpCart.length;
  const cartDisclosure = document.getElementById('pdpCartCoupon');
  if (cartDisclosure && pdpCoupon) cartDisclosure.open = true;
  if (navCount) { navCount.textContent = String(count); navCount.dataset.n = String(count); }
  totalEl.textContent = eur(amounts.subtotal);
  document.getElementById('pcartShipping').textContent = amounts.shipping === 0 ? 'Gratis' : eur(amounts.shipping);
  const shipBar = document.getElementById('pdpShipProgress');
  if (shipBar) shipBar.innerHTML = kbeShipProgressHtml(amounts, CONFIG);
  document.getElementById('pcartGrandTotal').textContent = eur(amounts.total);
  const discRow = document.getElementById('pcDiscount');
  const discAmt = document.getElementById('pcDiscountAmt');
  const cpIn = document.getElementById('pcCouponInput');
  const cpFb = document.getElementById('pcCouponFb');
  if (cpIn) {
    if (pdpCoupon && !cpIn.value) cpIn.value = pdpCoupon.code;
    cpIn.disabled = false;
  }
  const pcRm = document.getElementById('pcCouponRemoveBtn');
  if (pcRm) pcRm.style.display = pdpCoupon ? 'inline-block' : 'none';
  if (cpFb && (pdpCoupon || cpFb.className !== 'pdp-coupon-fb err')) {
    cpFb.className = 'pdp-coupon-fb' + (pdpCoupon ? ' ok' : '');
    cpFb.textContent = pdpCoupon ? couponAppliedLabel(pdpCoupon) : '';
  }
  const discLbl = document.getElementById('pcDiscountLabel');
  if (discLbl) {
    discLbl.textContent = pdpCoupon
      ? ('Korting (' + (pdpCoupon.type === 'percent' ? pdpCoupon.value + '%' : eur(Number(pdpCoupon.value))) + ')')
      : 'Korting';
  }
  if (discRow && discAmt) {
    if (discount > 0) {
      discRow.style.display = 'flex';
      discAmt.textContent = `-${eur(discount)}`;
    } else {
      discRow.style.display = 'none';
    }
  }
  if(!pdpCart.length){
    body.innerHTML = kbeCartEmptyHtml('closePdpCart');
    return;
  }
  body.innerHTML = kbeCartLinesHtml(pdpCart, PRODUCTS, {image:productImgSrc, quantity:'pdpChQ', size:'pdpSetSize', remove:'pdpRemove', another:'prepareAnotherShirt'});
}

async function applyPdpCoupon(){
  const input = document.getElementById('pcCouponInput');
  const fb = document.getElementById('pcCouponFb');
  const code = (input.value || '').trim();
  if(!code){
    fb.className = 'pdp-coupon-fb err';
    fb.textContent = 'Voer een kortingscode in.';
    return;
  }
  fb.className = 'pdp-coupon-fb';
  fb.textContent = 'Even geduld…';
  const revision = ++pdpCouponRevision;
  const res = await validateCouponCode(code);
  if (revision !== pdpCouponRevision) return;
  if(res.ok){
    pdpCoupon = { code: res.code, type: res.type, value: Number(res.value) };
    persistCouponState();
    fb.className = 'pdp-coupon-fb ok';
    fb.textContent = couponAppliedLabel(pdpCoupon);
    input.value = res.code;
  } else {
    pdpCoupon = null;
    persistCouponState();
    fb.className = 'pdp-coupon-fb err';
    fb.textContent = (res.error === 'network' ? 'Kon code niet controleren.' : (res.error || 'Ongeldige kortingscode.'));
  }
  renderPdpCart();
}

function removePdpCoupon() {
  pdpCouponRevision++;
  pdpCoupon = null;
  persistCouponState();
  const input = document.getElementById('pcCouponInput');
  if (input) { input.value = ''; input.disabled = false; }
  const fb = document.getElementById('pcCouponFb');
  if (fb) { fb.className = 'pdp-coupon-fb'; fb.textContent = ''; }
  renderPdpCart();
}

function pdpClearCart() {
  if (!pdpCart.length || !confirm('Winkelwagen leegmaken?')) return;
  pdpCart = [];
  pdpCoupon = null;
  persistCouponState();
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(pdpCart));
  renderPdpCart();
}
function pdpSetSize(index, size) {
  const item = pdpCart[index];
  if (!item) return;
  const product = PRODUCTS.find(p => Number(p.id) === Number(item.id));
  if (!product) { pdpToast('Dit shirt is niet meer beschikbaar.', 'error'); return; }
  const available = Math.max(0, maxQtyForProductSize(product, size, item.version || 'fan') - kitCartQtyUsed(product, size, item.version || 'fan', pdpCart, item));
  if (!available) { pdpToast('Deze maat is niet meer beschikbaar.', 'error'); renderPdpCart(); return; }
  item.size = size;
  if (Number(item.qty) > available) { item.qty = available; pdpToast('Het aantal is aangepast aan de beschikbare voorraad.'); }
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(pdpCart));
  renderPdpCart();
}
function pdpChQ(idx,delta){
  if (idx < 0 || idx >= pdpCart.length) return;
  const item = pdpCart[idx];
  const p = PRODUCTS.find(x => x.id === item.id) || P;
  const max = p ? Math.max(0, maxQtyForProductSize(p, item.size, item.version || 'fan') - kitCartQtyUsed(p, item.size, item.version || 'fan', pdpCart, item)) : Number(item.stock) || 0;
  let n = Number(item.qty || 1) + delta;
  if (delta > 0 && n > max) { pdpToast('Meer is er niet op voorraad in maat ' + item.size, 'error'); return; }
  if (n > max) n = max;
  if (n <= 0) pdpCart.splice(idx, 1);
  else pdpCart[idx].qty = n;
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(pdpCart));
  renderPdpCart();
}

function pdpRemove(idx){
  if (idx < 0 || idx >= pdpCart.length) return;
  pdpCart.splice(idx,1);
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(pdpCart));
  renderPdpCart();
}

let recoCurrentId = null, recoCurrentProducts = [];
function renderReco(){
  if (recoCurrentId !== P.id) {
    let browsing = {};
    try { browsing = JSON.parse(sessionStorage.getItem('kbe_recommendations') || '{}') || {}; } catch (_) {}
    const seed = browsing.seed || Math.random().toString(36).slice(2);
    const recent = Array.isArray(browsing.recent) ? browsing.recent : [];
    recoCurrentProducts = kitRecommendations(P, PRODUCTS, {seed, recent});
    recoCurrentId = P.id;
    const shown = recoCurrentProducts.slice(0, 4).map(kitFamilyKey);
    try { sessionStorage.setItem('kbe_recommendations', JSON.stringify({seed, recent:[...recent.filter(k=>!shown.includes(k)), ...shown].slice(-12)})); } catch (_) {}
  }
  const list = recoCurrentProducts;
  const recoEl = document.querySelector('.reco');
  const track = document.getElementById('reco');
  if (!track) return;
  if (!list.length) {
    if (recoEl) recoEl.style.display = 'none';
    return;
  }
  if (recoEl) recoEl.style.display = '';
  track.innerHTML = list.map(x=>{
    const safeName = escHtml(x.name);
    const slug = encodeURIComponent(shareSlug(x));
    const hasImg = orderedImages(x).filter(Boolean).length > 0;
    const imgTag = hasImg
      ? `<img class="reco-img" alt="${safeName}" loading="lazy" decoding="async" sizes="(max-width:600px) 72vw, 268px">`
      : '';
    return `<a class="card" href="product.php?slug=${slug}">
      <div class="cimg${hasImg ? '' : ' cimg--empty'}">${imgTag}</div>
      <div class="ctxt"><div class="cn">${safeName}</div><div class="cp">${eur(kitStartingPrice(x, CONFIG.customPrintingPrice ?? 5))}</div></div>
    </a>`;
  }).join('');
  bindRecoCardImages(list);
  track.querySelectorAll('.cimg img.reco-img').forEach(el => {
    el.addEventListener('load', () => { window.requestAnimationFrame(() => { window.requestAnimationFrame(updateRecoArrows); }); }, { once: true });
  });
  initRecoSlider();
}

/** Horizontale strip + lazy: eerste bron faalde vaak; probeer image / image2 / image3. */
function bindRecoCardImages(list) {
  const track = document.getElementById('reco');
  if (!track) return;
  list.forEach((p, i) => {
    const card = track.children[i];
    if (!card) return;
    const cimg = card.querySelector('.cimg');
    const img = cimg && cimg.querySelector('img.reco-img');
    const originals = orderedImages(p).filter(Boolean).map(u => productImgSrc(u)).filter(Boolean);
    // Eerst de vrijstaande foto van het eerste gezicht, daarna de originelen als terugval.
    const cut = originals.length ? cutoutSrc(originals[0]) : '';
    const urls = cut && cut !== originals[0] ? [cut, ...originals] : originals;
    if (!cimg) return;
    if (!urls.length) {
      cimg.classList.add('cimg--empty');
      return;
    }
    if (!img) {
      cimg.classList.add('cimg--empty');
      return;
    }
    let idx = 0;
    img.onerror = function recoImgErr() {
      idx += 1;
      if (idx < urls.length) {
        this.src = urls[idx];
        return;
      }
      this.remove();
      cimg.classList.add('cimg--empty');
    };
    img.onload = function() {
      cimg.classList.remove('cimg--empty');
      cimg.classList.toggle('cimg--cut', this.getAttribute('src') === cut);
    };
    img.src = urls[0];
  });
}

function updateRecoArrows(){
  const vp = document.getElementById('recoViewport');
  const prev = document.getElementById('recoPrev');
  const next = document.getElementById('recoNext');
  if (!vp || !prev || !next) return;
  const cards = vp.querySelectorAll('.reco-track .card');
  const max = Math.max(0, vp.scrollWidth - vp.clientWidth);
  const left = vp.scrollLeft;
  prev.disabled = left <= 2;
  next.disabled = cards.length ? left >= max - 2 : true;
}

// Breedte van de kaarten zo kiezen dat er een heel aantal in beeld past: dan staat de laatste stand precies op een
// kaartrand en blijft er geen half afgesneden kaart links hangen. Op een smal scherm (1 kaart) blijft de CSS-breedte
// met een stukje van de volgende kaart in beeld, daar veeg je.
function fitRecoCards(){
  const vp = document.getElementById('recoViewport');
  if (!vp) return;
  const track = vp.querySelector('.reco-track');
  const gap = parseFloat(getComputedStyle(track).columnGap) || 16;
  // Telefoon: kaarten vanaf ~150px, dus twee hele kaarten naast elkaar; groter scherm: ~268px per kaart
  const ideal = window.matchMedia('(max-width:600px)').matches ? 150 : 268;
  const n = Math.max(1, Math.floor((vp.clientWidth + gap) / (ideal + gap)));
  const w = (vp.clientWidth - (n - 1) * gap) / n;
  vp.querySelectorAll('.reco-track .card').forEach(c => { c.style.width = w + 'px'; c.style.maxWidth = 'none'; });
}

let __recoSliderBound = false;
function initRecoSlider(){
  const vp = document.getElementById('recoViewport');
  const prev = document.getElementById('recoPrev');
  const next = document.getElementById('recoNext');
  if (!vp || !prev || !next) return;

  // Elke klik schuift precies één kaart, vanaf de dichtstbijzijnde kaartrand
  function go(dir){
    const cards = vp.querySelectorAll('.reco-track .card');
    if (!cards.length) return;
    const gap = parseFloat(getComputedStyle(vp.querySelector('.reco-track')).columnGap) || 16;
    const maxScroll = Math.max(0, vp.scrollWidth - vp.clientWidth);
    const step = cards[0].getBoundingClientRect().width + gap;
    let target = (Math.round(vp.scrollLeft / step) + dir) * step;
    target = Math.max(0, Math.min(maxScroll, target));
    if (typeof kbeScrollElementTo === 'function') {
      kbeScrollElementTo(vp, target, 0, true);
    } else {
      vp.scrollTo({ left: target, behavior: 'smooth' });
    }
    window.requestAnimationFrame(() => window.requestAnimationFrame(updateRecoArrows));
  }

  if (!__recoSliderBound) {
    __recoSliderBound = true;
    prev.addEventListener('click', () => go(-1));
    next.addEventListener('click', () => go(1));
    vp.addEventListener('scroll', updateRecoArrows, { passive: true });
    window.addEventListener('resize', () => { fitRecoCards(); window.requestAnimationFrame(updateRecoArrows); });
  }
  fitRecoCards();
  window.requestAnimationFrame(() => {
    vp.scrollLeft = 0;
    window.requestAnimationFrame(() => {
      vp.scrollLeft = 0;
      updateRecoArrows();
    });
  });
}

function pdpBackHref(referrer, currentHref) {
  try {
    const current = new URL(currentHref);
    const previous = new URL(referrer);
    const folder = current.pathname.slice(0, current.pathname.lastIndexOf('/') + 1);
    if (previous.origin !== current.origin || !previous.pathname.startsWith(folder)) return 'shop.html';
    const route = previous.pathname.slice(folder.length);
    if (/^(?:(?:shirts|sets|hemdsetjes|retro|kids|voorraad|wishlist)(?:\.php)?|shop\.html|index\.html)?$/.test(route)) return previous.href;
  } catch (_) {}
  return 'shop.html';
}
// Keep the originating collection and its filters when returning from a product.
(function(){
  const back = document.getElementById('backLink');
  if (!back) return;
  const fromList = pdpBackHref(document.referrer, location.href);
  let remembered = '';
  try { remembered = sessionStorage.getItem('kbeBackHref') || ''; } catch (_) {}
  if (fromList !== 'shop.html') { try { sessionStorage.setItem('kbeBackHref', fromList); } catch (_) {} }
  // Via een ander shirt binnengekomen (referrer = product.php): terug naar de lijst waar je begon
  back.href = fromList !== 'shop.html' ? fromList : (remembered && pdpBackHref(remembered, location.href) === remembered ? remembered : fromList);
})();

document.addEventListener('keydown', handleGalleryKeydown, true);

// Bedragen in Nederlandse notatie: €37,50.
function eur(n) {
  return '€' + Number(n || 0).toFixed(2).replace('.', ',');
}

/** Oude/uitgeschakelde productlink: duidelijke melding + wegen terug i.p.v. een verkeerd shirt. */
function showPdpGone(){
  const grid = document.querySelector('.wrap .grid');
  if (!grid) return;
  const wa = 'https://wa.me/' + kbeWaDigits() + '?text=' + encodeURIComponent('Hoi! Ik zocht een shirt via een oude link: ' + location.href);
  grid.outerHTML = '<div class="pdp-gone"><h1>Dit shirt is niet meer beschikbaar</h1>'
    + '<p>Het is uitverkocht of uit de collectie gehaald. Bekijk de nieuwste shirts, of vraag ons of we hem kunnen bestellen.</p>'
    + '<div class="pdp-gone-actions"><a class="cta" href="shop.html">Naar de shop</a>'
    + '<a class="cta cta-wa" href="' + wa + '" target="_blank" rel="noopener">Vraag het via WhatsApp</a></div></div>';
  document.querySelectorAll('.reco, .sections').forEach(el => { el.style.display = 'none'; });
  const sticky = document.querySelector('.sticky');
  if (sticky) sticky.remove();
}
