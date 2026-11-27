// Frontend-logica (filters, zoeken, voorraad) — draait de ECHTE scripts uit de site in een vm
// met een minimale DOM-stub, in dezelfde volgorde als de browser ze laadt.
//   node --test tests/js/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('cart size limit never borrows another size and merges XXL aliases', () => {
  const source = read('js/shop-core.js');
  const fn = source.match(/function maxQtyForProductSize\([\s\S]*?\n}/)[0];
  const ctx = vm.createContext({versionStockSizes: p => p.stock_sizes});
  vm.runInContext(fn, ctx);
  assert.equal(ctx.maxQtyForProductSize({stock:3,stock_sizes:{S:3}},'L','fan'),0);
  assert.equal(ctx.maxQtyForProductSize({stock:3,stock_sizes:{}},'M','fan'),0);
  assert.equal(ctx.maxQtyForProductSize({stock:2,stock_sizes:{XXL:1,'2XL':1}},'XXL','fan'),2);
});

test('PDP cart preserves each line version independently of the displayed product version', () => {
  const source=read('js/product-page.js');
  const functions=['versionStockSizes','maxQtyForProductSize','clampPdpCartToStock'].map(name=>source.match(new RegExp('function '+name+'\\([\\s\\S]*?\\n}'))[0]).join('\n');
  const p={id:1,stock:5,stock_sizes:{M:5},player_stock_sizes:{M:0}};
  const ctx=vm.createContext({PRODUCTS:[p],pdpCart:[{id:1,size:'M',version:'fan',qty:2}],pickedVersion:'player',localStorage:{setItem(){}},CART_STORAGE_KEY:'test'});
  vm.runInContext(read('js/product-classify.js'),ctx);
  vm.runInContext(functions,ctx);ctx.clampPdpCartToStock();
  assert.equal(ctx.pdpCart.length,1);assert.equal(ctx.pdpCart[0].qty,2);
  assert.equal(ctx.maxQtyForProductSize(p,'L','fan'),0);
});

test('kit filters recognize Dutch home, away and third names used by the catalog', () => {
  const s=read('js/shop-core.js');const ctx=vm.createContext({});
  vm.runInContext(['productHaystack','detectKitVariant'].map(n=>s.match(new RegExp('function '+n+'\\([\\s\\S]*?\\n}'))[0]).join('\n'),ctx);
  assert.equal(ctx.detectKitVariant({name:'Spanje Thuistenue WK 2026 Pedri #20'}),'home');
  assert.equal(ctx.detectKitVariant({name:'Marokko Uittenue WK 2026 Hakimi #2'}),'away');
  assert.equal(ctx.detectKitVariant({name:'FC Barcelona Derde Shirt 26/27'}),'third');
});

// Alles-slikkende stub: elke property/aanroep geeft weer een stub, zodat UI-code zonder echte DOM kan draaien.
function stub(over = {}) {
  return new Proxy(function () {}, {
    get(_, k) {
      if (k in over) return over[k];
      if (k === 'then') return undefined;
      if (k === Symbol.toPrimitive) return () => '';
      if (k === Symbol.iterator) return function* () {};
      return stub();
    },
    set: () => true,
    apply: () => stub(),
    construct: () => stub(),
  });
}

// Productfixture, gemodelleerd naar de echte API-rijen
const P = (id, name, extra = {}) => ({
  id, name, version: 'fan', league: 'WK', cat: 'national', price: 37.5, badge: '', image: `k${id}.webp`,
  stock: 2, stock_sizes: { S: 0, M: 1, L: 1, XL: 0 }, player_stock_sizes: null, in_voorraad: 1, ...extra,
});
const FIXTURE = [
  P(1, 'Portugal Thuistenue WK 2026 Ronaldo #7'),
  P(2, 'Argentinië Uittenue WK 2026 Messi #10', { stock: 0, stock_sizes: { M: 0, L: 0 } }), // voorraadartikel, uitverkocht
  P(3, 'Portugal Uittenue WK 2026 Rafa Leão #17', { stock_sizes: { XL: 2 } }),
  P(4, 'FC Barcelona Thuistenue 25/26 Lamine Yamal #10', { league: 'La Liga', cat: 'laliga' }),
  P(5, 'Brazilië Set Donkerblauw 26/27', { in_voorraad: 0, stock: 25 }),
  P(6, 'Santos 11/12 Roze Neymar Jr #11', { cat: 'retro', league: 'Brasil' }),
  P(7, 'Corinthians Hemdset Beige', { cat: 'hemdsetjes', league: 'Brasil', in_voorraad: 0 }),
  P(8, 'Marokko Thuistenue WK 2026', { in_voorraad: 1, stock: 0, stock_sizes: null, player_stock_sizes: { M: 2 } }),
];

function load(files, { inline = [], els = {}, pathname = '/shop.html' } = {}) {
  const location = { href: '', search: '', hash: '', pathname, replace() {} };
  const document = stub({
    getElementById: (id) => (id in els ? els[id] : stub()),
    querySelectorAll: () => [],
    querySelector: () => null,
    readyState: 'complete',
    addEventListener() {},
  });
  const ctx = vm.createContext({
    console, document, location, navigator: {}, history: stub(),
    fetch: () => new Promise(() => {}),
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    IntersectionObserver: class { observe() {} disconnect() {} },
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, requestAnimationFrame: () => 0,
    URLSearchParams, encodeURIComponent, decodeURIComponent,
  });
  vm.runInContext('globalThis.window = globalThis; window.addEventListener = () => {};', ctx);
  for (const f of files) vm.runInContext(read(f), ctx, { filename: f });
  for (const [name, src] of inline) vm.runInContext(src, ctx, { filename: name });
  vm.runInContext('PRODUCTS = __fx;', Object.assign(ctx, { __fx: structuredClone(FIXTURE) }));
  return { ctx, location, run: (code) => vm.runInContext(code, ctx) };
}

// Het grote inline <script> van shop.html (bevat de filterlogica: renderGrid, resetShopFilters, …)
function shopInlineScript() {
  const html = read('shop.html');
  const start = html.indexOf('<script>', html.indexOf("kits_asset('js/shop-core.js')"));
  const end = html.indexOf('</script>', start);
  const src = html.slice(start + '<script>'.length, end);
  assert.ok(!src.includes('<?'), 'inline shop-script mag geen PHP bevatten (anders klopt deze extractie niet meer)');
  return src;
}

const SHOP = ['js/product-classify.js', 'js/cart-shared.js', 'js/shop-core.js', 'js/checkout.js'];
// shop.html-context: shop-core + het inline pagina-script (declareert CONFIG, filterstate, renderGrid …)
const shopPage = (opts = {}) => load(SHOP, { ...opts, inline: [['shop.html#inline', shopInlineScript()]] });
const gridEl = () => ({ innerHTML: '', dataset: {}, classList: { add() {}, remove() {}, toggle() {} } });
const cards = (el) => (el.innerHTML.match(/class="pcard /g) || []).length;

test('different personalizations share the same physical shirt stock', () => {
  const {run}=shopPage();
  run("PRODUCTS=[{id:991,name:'Blank shirt',price:30,stock:1,stock_sizes:{M:1}}]; cart=[];");
  run("mergeCartItem({id:991,size:'M',version:'fan',printing_option:'custom',print_name:'Alice',qty:1}); mergeCartItem({id:991,size:'M',version:'fan',printing_option:'custom',print_name:'Bob',qty:1});");
  assert.equal(run('cart.reduce((sum,i)=>sum+i.qty,0)'),1);
  run("cart.push({id:991,size:'M',version:'fan',printing_option:'custom',print_name:'Bob',qty:1}); clampCartToStock();");
  assert.equal(run('cart.reduce((sum,i)=>sum+i.qty,0)'),1, 'restoring two stored lines also enforces the shared limit');
});

test('order confirmation displays customer print text as text rather than HTML', () => {
  const ccard={innerHTML:''};const {run}=shopPage({els:{ccard}});
  run("showConfirm('KD-TEST','test@example.invalid',35,0,[{id:1,name:'Shirt <b>',size:'M',qty:1,price:35,printing_option:'custom',print_name:'<img src=x>',print_number:'7'}],0,'https://wa.me/1',true)");
  assert.ok(!ccard.innerHTML.includes('<img src=x>'));
  assert.ok(ccard.innerHTML.includes('&lt;img src=x&gt;'));
});

test('scripts laden zonder fouten (classify, shop-core, home, shop-inline)', () => {
  load([...SHOP, 'js/home.js'], { pathname: '/' });
  shopPage();
});

test('productInVoorraad: vlag én echt leverbaar (fan of player)', () => {
  const { run } = shopPage();
  assert.equal(run('productInVoorraad(PRODUCTS[0])'), true);
  assert.equal(run('productInVoorraad(PRODUCTS[1])'), false, 'uitverkocht voorraadshirt hoort niet onder 1–2 werkdagen');
  assert.equal(run('productInVoorraad(PRODUCTS[4])'), false, 'in_voorraad=0 is nabestelling');
  assert.equal(run('productInVoorraad(PRODUCTS[7])'), true, 'alleen player-voorraad telt ook');
});

test('zoeken: diakrieten, aliassen en spelersnamen', () => {
  const { run } = shopPage();
  assert.ok(run("getProductSearchScore(PRODUCTS[2], 'leao')") > 0, 'leao vindt Leão');
  assert.ok(run("getProductSearchScore(PRODUCTS[1], 'argentinie')") > 0, 'zonder trema');
  assert.ok(run("getProductSearchScore(PRODUCTS[0], 'ronaldo')") > 0);
  assert.equal(run("getProductSearchScore(PRODUCTS[0], 'messi')"), 0);
  assert.equal(run("getNavSearchSuggestions('portugal', 1).length"), 1, 'limit wordt gerespecteerd');
});

test('zoeken tijdens typen: 1 letter, extra woorden en onzin', () => {
  const { run } = shopPage();
  const names = (q) => JSON.parse(run(`JSON.stringify(searchProducts(PRODUCTS, ${JSON.stringify(q)}).map(p => p.id))`));
  assert.ok(names('r').includes(1), '"r" (eerste letter) vindt Ronaldo al');
  assert.ok(!names('r').includes(4), '1 letter alleen op woordbegin: de r in "Barcelona" telt niet');
  assert.deepEqual(names('ronaldo'), [1]);
  assert.deepEqual(names('cristiano ronaldo'), [1], 'onbekende voornaam blokkeert niet');
  assert.deepEqual(names('ronaldo shirt'), [1], 'los woord "shirt" blokkeert niet');
  run("PRODUCTS.push(Object.assign({}, PRODUCTS[3], { id: 99, name: 'FC Barcelona Special Zomershirt Lamine Yamal #10' }))");
  assert.deepEqual(names('ronaldo shirt'), [1], '"shirt" haalt geen Zomershirt erbij');
  assert.ok(names('shirt').includes(99), 'alleen "shirt" getypt zoekt wél op shirt');
  assert.deepEqual(names('portugal leao').slice(0, 1), [3], 'meeste woorden passend staat bovenaan');
  assert.deepEqual(names('qqqq'), [], 'onzin geeft niets');
  assert.deepEqual(names('xx yy'), [], 'alleen korte onzin-woorden geven niets');
});

test('Enter in zoekbalk: 1 treffer → product, meerdere op homepage → shop.html?q=', () => {
  const els = { navSearchInput: { value: 'portugal' }, grid: null };
  const { run, location } = shopPage({ els });
  run('var __went = null; goToProductPage = (id) => { __went = id; }; closeNavSearch = () => {}; renderGrid = () => {};');
  run('navSearchActiveIndex = -1; applyNavSearch();');
  assert.equal(run('__went'), null, 'twee Portugal-shirts: niet blind het eerste openen');
  assert.equal(location.href, 'shop.html?q=portugal');
  els.navSearchInput.value = 'yamal';
  run('applyNavSearch();');
  assert.equal(run('__went'), 4, 'precies één treffer → direct naar dat product');
});

test('spelersnaam en nummer uit productnaam (gedeeld: homepage + shop)', () => {
  const { run } = shopPage();
  const split = (n) => JSON.parse(run(`JSON.stringify(splitPlayerName(${JSON.stringify(n)}))`));
  assert.deepEqual(split('Portugal Thuistenue WK 2026 Ronaldo #7'), { kit: 'Portugal Thuistenue WK 2026', player: 'Ronaldo', num: '7' });
  assert.deepEqual(split('Nederland Uittenue WK 2026 F. De Jong #21'), { kit: 'Nederland Uittenue WK 2026', player: 'F. De Jong', num: '21' });
  assert.deepEqual(split('Santos 11/12 Roze Neymar Jr #11'), { kit: 'Santos 11/12 Roze', player: 'Neymar Jr', num: '11' });
  assert.deepEqual(split('AC Milan Special Zomertenue Rafa Leão #10'), { kit: 'AC Milan Special Zomertenue', player: 'Rafa Leão', num: '10' });
  assert.deepEqual(split('Spanje Uittenue WK 2026'), { kit: 'Spanje Uittenue WK 2026', player: '', num: '' });
});

test('homepage op-voorraad-sectie: alleen leverbare voorraad, zoeken filtert', () => {
  const grid = gridEl();
  const search = { value: '', dataset: {}, addEventListener(_, fn) { this.fire = fn; }, closest: () => ({}) };
  const { run } = load([...SHOP, 'js/home.js'], { pathname: '/', els: { 'hero-grid': grid, stockSearch: search, stockCount: {} } });
  run('renderHero()');
  const ids = [...grid.innerHTML.matchAll(/product\.php\?slug=(\d+)/g)].map((m) => Number(m[1]));
  assert.deepEqual([...new Set(ids)].sort(), [1, 3, 4, 6, 8], 'Messi (uitverkocht) en nabestellingen ontbreken');
  assert.match(grid.innerHTML, /<b>7<\/b>Ronaldo/);
  search.value = 'barcelona'; search.fire();
  assert.equal((grid.innerHTML.match(/class="hcard"/g) || []).length, 1);
  search.value = 'zzzz'; search.fire();
  assert.match(grid.innerHTML, /Vraag het via WhatsApp/);
});

test('shop-filters: type, competitie, voorraad, maat, zoeken, sortering', () => {
  const grid = gridEl();
  const { run } = shopPage({ els: { grid } });
  const count = (setup) => { run(`resetShopFilters(); ${setup}; renderGrid(currentFilterCat);`); return cards(grid); };
  assert.equal(count(''), 8, 'Alle tenues toont alles');
  assert.equal(count("currentTypeFilter='retro'"), 1);
  assert.equal(count("currentTypeFilter='hemdsetjes'"), 1);
  assert.equal(count("currentFilterCat='laliga'"), 1);
  assert.equal(count("currentFilterCat='national'"), 5);
  assert.equal(count("currentVoorraadFilter='in_stock'"), 5, 'Messi (0 stuks) niet bij op voorraad');
  assert.equal(count("currentVoorraadFilter='out_of_stock'"), 3);
  assert.equal(count("currentSizeFilter='XL'"), 1);
  assert.equal(count("currentSearchTerm='portugal'"), 2);
  assert.equal(count("currentSearchTerm='qqqq'"), 0);
  assert.match(grid.innerHTML, /Geen resultaten voor/);
  run("resetShopFilters(); currentSortMode='price_asc'; PRODUCTS[0].price = 99; renderGrid('all');");
  const prices = [...grid.innerHTML.matchAll(/class="pprice">€([\d,]+)/g)].map((m) => parseFloat(m[1].replace(',', '.')));
  assert.deepEqual(prices, [...prices].sort((a, b) => a - b), 'prijs oplopend');
});

test('shop-kaart: speler als rugbedrukking, korte tenuenaam, volle naam voor schermlezers', () => {
  const grid = gridEl();
  const { run } = shopPage({ els: { grid } });
  run("resetShopFilters(); currentSearchTerm='ronaldo'; renderGrid('all');");
  assert.match(grid.innerHTML, /<span class="kit-print" aria-hidden="true"><b>7<\/b>Ronaldo<\/span>/);
  assert.match(grid.innerHTML, /class="pcard-link"[^>]*>Portugal Thuistenue WK 2026<span class="sr-only"> Ronaldo #7<\/span><\/a>/);
  assert.match(grid.innerHTML, /alt="Portugal Thuistenue WK 2026 Ronaldo #7"/, 'foto-alt houdt de volle naam');
  run("resetShopFilters(); currentSearchTerm='corinthians'; renderGrid('all');");
  assert.doesNotMatch(grid.innerHTML, /kit-print/, 'geen nummer in de naam → geen rugbedrukking');
});

test('shop: elke product is via precies één competitie bereikbaar', () => {
  const { run } = shopPage();
  const keys = ['premier', 'laliga', 'bundesliga', 'seriea', 'ligue1', 'eredivisie', 'national', 'overig'];
  const hits = JSON.parse(run(`JSON.stringify(PRODUCTS.map(p => ${JSON.stringify(keys)}.filter(k => productMatchesLeague(p, k)).length))`));
  assert.ok(hits.every((n) => n === 1), `elk product hoort in exact 1 competitie, kreeg ${hits}`);
});

test('shop: "Filters resetten" blijft in de categorie van de pagina', () => {
  const { run } = shopPage({ els: { grid: gridEl() } });
  for (const [landing, type, voorraad] of [['retro', 'retro', 'all'], ['', 'all', 'all'], ['voorraad', 'all', 'in_stock']]) {
    run(`currentLandingType = ${JSON.stringify(landing)}; currentTypeFilter = 'sets'; currentVoorraadFilter = 'out_of_stock'; resetShopFilters();`);
    assert.equal(run('currentTypeFilter'), type, `landing "${landing}"`);
    assert.equal(run('currentVoorraadFilter'), voorraad, `landing "${landing}"`);
  }
});

test('shop: filteropties zonder producten worden verborgen', () => {
  const opt = (value) => ({ value, hidden: false, disabled: false });
  const color = { style: {}, opts: ['all', 'red', 'pink', 'beige'].map(opt) };
  color.querySelectorAll = () => color.opts;
  const version = { style: {}, opts: ['all', 'fan', 'player'].map(opt) };
  version.querySelectorAll = () => version.opts;
  const { run } = shopPage({ els: { shopColor: color, shopVersion: version, shopSize: null, shopKitType: null } });
  run('pruneRefineOptions()');
  assert.deepEqual(color.opts.filter((o) => !o.disabled).map((o) => o.value), ['all', 'pink', 'beige']);
  assert.equal(version.style.display, 'none', 'alleen fan → versiefilter heeft geen zin');
});

test('printed player product ignores stale custom name without charging twice; blank shirt allows custom printing', () => {
  const els = { printName: stub({value:'Another'}), printNumber: stub({value:'10'}), printBadges: stub({value:''}) };
  const {run} = load(['js/product-classify.js','js/product-page.js'], {els});
  run("CONFIG = {customPrintingPrice:5, badgeExtraPrice:3}; P = PRODUCTS[0];");
  assert.equal(run('getPendingPrintFields().printing_option'),'none');
  assert.equal(run('pdpUnitPrice(getPendingPrintFields()).unit'),37.5);
  run("P = PRODUCTS[4];");
  assert.equal(run('getPendingPrintFields().printing_option'),'custom');
  assert.equal(run('pdpUnitPrice(getPendingPrintFields()).unit'),42.5);
});

test('grouped shop respects player search and per-player size filter', () => {
 const grid = gridEl();
 const {run} = shopPage({els:{grid}});
 run("PRODUCTS = [{id:10,name:'Spanje Thuistenue WK 2026 Pedri #20',price:37.5,stock:1,stock_sizes:{M:1},in_voorraad:1},{id:11,name:'Spanje Thuistenue WK 2026 Lamine Yamal #19',price:37.5,stock:1,stock_sizes:{S:1},in_voorraad:1}]; resetShopFilters(); renderGrid('all');");
 assert.equal(cards(grid),1);
 assert.match(grid.innerHTML,/Pedri #20/); assert.match(grid.innerHTML,/Lamine Yamal #19/);
 run("currentSizeFilter='S';renderGrid('all');");
 assert.equal(cards(grid),1); assert.doesNotMatch(grid.innerHTML,/Pedri/);
 run("currentSizeFilter='all';currentSearchTerm='pedri';renderGrid('all');");
 assert.match(grid.innerHTML,/Pedri/); assert.doesNotMatch(grid.innerHTML,/Yamal/);
});

test('removing the last wishlist item immediately shows the empty state', () => {
 const grid = gridEl();
 const {run} = shopPage({els:{grid}});
 run("wishlist=[1];currentWishlistOnly=true;renderGrid('all');");
 assert.equal(cards(grid), 1);
 run('toggleWishlist(1);');
 assert.equal(run('wishlist.length'), 0);
 assert.equal(cards(grid), 0);
 assert.match(grid.innerHTML, /Je wishlist is nog leeg/);
});

test('per-shirt printing fee survives both cart recalculations and supports zero', () => {
 const {run}=shopPage();
 run("PRODUCTS[4].custom_print_price=7.5; cart=[{id:5,price:0,qty:1,version:'fan',printing_option:'custom',print_name:'Elbaa'}];recalcCartPrintingPrices();");
 assert.equal(run('cart[0].price'),45);
 run("PRODUCTS[4].custom_print_price=0;recalcCartPrintingPrices();");
 assert.equal(run('cart[0].price'),37.5);
 const el={printName:stub({value:'Elbaa'}),printNumber:stub({value:'10'}),printBadges:stub({value:''})};
 const pdp=load(['js/product-classify.js','js/product-page.js'],{els:el});
 pdp.run("CONFIG={customPrintingPrice:5};P=PRODUCTS[4];P.custom_print_price=7.5;");
 assert.equal(pdp.run('pdpUnitPrice(getPendingPrintFields()).unit'),45);
 pdp.run("pdpCart=[{id:5,price:0,version:'fan',printing_option:'custom',print_name:'Elbaa',print_number:'10'}];recalcPdpCartLinePrices();");
 assert.equal(pdp.run('pdpCart[0].price'),45);
});

test('admin order summary exposes shirt, personalization, size, quantity, customer, total and next action safely', () => {
 const {ctx,run}=shopPage();
 const source=read('js/admin.js');
 const start=source.indexOf('function orderItemsCompactHtml(');
 const end=source.indexOf('(function initAdminMenuFocus()',start);
 assert.ok(start>0 && end>start);
 ctx.badge=s=>'<span>'+s+'</span'; ctx.statusLabelNl=s=>s;
 vm.runInContext(source.slice(start,end),ctx);
 ctx.order={id:12,order_id:'KD-12',customer_name:'Klant <script>',city:'Amsterdam',total:42.5,status:'paid',items:[{name:'Spanje Thuistenue',quantity:2,size:'M',printing_option:'custom',print_name:'ELBAA',print_number:'10',price:37.5}]};
 const html=run('dashboardOrderHtml(order)');
 for(const text of ['Spanje Thuistenue','2×','Maat M','ELBAA','#10','€42,50','Klaar om te verzenden','Details en acties'])assert.ok(html.includes(text),text);
 assert.ok(html.includes('&lt;script&gt;'));assert.ok(!html.includes('<script>'));
});
