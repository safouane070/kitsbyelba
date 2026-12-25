/**
 * Gedeelde productclassificatie — categorie (detectProductType) en
 * fan/player-versie (detectProductVersion).
 *
 * Eén canonieke bron voor de hele site. Dit stond eerder 3× gekopieerd
 * (shop-core.js, admin.js, nav-mega.js) en dreef uit elkaar: admin miste de
 * kids-categorie en woog 'set' vóór retro/hemdsetjes, waardoor de admin een
 * product anders indeelde dan de winkel. Deze versie is de shop-core-logica;
 * winkel én admin classificeren nu identiek.
 *
 * Als global function declarations geladen (window-scope), zodat shop-core.js,
 * admin.js en nav-mega.js ze delen. Laad dit bestand VÓÓR die scripts:
 *  - storefront: via includes/nav.php (non-defer, staat vóór shop-core.js)
 *  - admin:      in admin.php, vóór js/admin.js
 */
function detectProductType(p) {
  const catDb = String(p.cat || '').toLowerCase();
  if (catDb === 'hemsetjes' || catDb === 'hemdsetjes') return 'hemdsetjes';
  if (catDb === 'training') return 'shirts';
  if (catDb === 'retro') return 'retro';
  if (catDb === 'kids') return 'kids';
  const name = String(p.name || '').toLowerCase();
  const desc = String(p.description || '').toLowerCase();
  if (name.includes('retro kids')) return 'kids';
  if (name.includes('kids kit') || name.includes(' kids ') || /\bkids\b/.test(name)) return 'kids';
  if (/\bretro\b|\bvintage\b/.test(name) || /\bretro\b|\bvintage\b/.test(desc)) return 'retro';
  if (/\bhem\b|\bhemdje\b|\bhemset|\bhemdsetjes\b/.test(name)) return 'hemdsetjes';
  if (name.includes('full kit set') || name.includes(' kit set') || /\bset\b/.test(name)) return 'sets';
  return 'shirts';
}

function detectProductVersion(p) {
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


// Shared kit identity: keep each player product and its stock independent.
const KIT_WORD = /^(\d{4}|\d{2}\/\d{2}|thuistenue|uittenue|derdetenue|zomertenue|zomershirt|kit|special|roze|beige|wit|zwart|donkerblauw|blauw|rood|groen|geel)$/i;
function splitPlayerName(name) {
  const m = String(name || '').match(/^(.*\S)\s*#\s*(\d{1,2})\s*$/);
  if (!m) return { kit: String(name || ''), player: '', num: '' };
  const w = m[1].split(/\s+/);
  let i = w.length - 1;
  while (i > 0 && !KIT_WORD.test(w[i])) i--;
  if (i <= 0 || i === w.length - 1) return { kit: m[1], player: '', num: m[2] };
  return { kit: w.slice(0, i + 1).join(' '), player: w.slice(i + 1).join(' '), num: m[2] };
}

/**
 * Foto's in de volgorde uit het beheer. Bij een spelersshirt ("… #7") staat de
 * tweede foto (de rug met naam) vooraan.
 */
function productFaces(p) {
  const map = [p.image, p.image2, p.image3];
  let imgs = String(p.image_order || '1,2,3').split(',')
    .map(n => map[parseInt(n, 10) - 1]).filter(Boolean);
  if (!imgs.length) imgs = map.filter(Boolean);
  if (splitPlayerName(p.name).num && imgs.length > 1) imgs = [imgs[1], imgs[0], ...imgs.slice(2)];
  return imgs;
}

/** Land of club = de woorden vóór het eerste tenue-woord ("Portugal Thuistenue…" -> "Portugal", "AC Milan Special…" -> "AC Milan"). */
const TEAM_STOP = /^(thuistenue|uittenue|derdetenue|keepertenue|zomertenue|zomershirt|special|set|hemdset|kit|wk|\d{4}|\d{2}\/\d{2})$/i;
function detectTeam(p) {
  const w = splitPlayerName(p.name).kit.normalize('NFC').split(/\s+/).filter(Boolean);
  const i = w.findIndex(x => TEAM_STOP.test(x));
  return w.slice(0, i > 0 ? i : 1).join(' ');
}

function kitFamilyKey(p) {
  const n = splitPlayerName(p.name);
  const groupName = String(p.kit_group || n.kit).normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
  // Never merge an unrecognised printed name with another product.
  if (!p.kit_group && n.num && !n.player) return 'product:' + p.id;
  return [groupName,
    p.league || '', p.cat || '', p.version || 'fan'].join('|');
}
function kitFamilyMembers(p, products) {
  const key = kitFamilyKey(p);
  return products.filter(x => kitFamilyKey(x) === key);
}
function groupKitProducts(products) {
  const groups = new Map();
  products.forEach(p => {
    const key = kitFamilyKey(p);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  });
  return Array.from(groups.values());
}

/** A different, relevant selection for each product; one available execution per kit. */
function kitRecommendations(current, products, {limit = 10, seed = '', recent = []} = {}) {
  const currentKey = kitFamilyKey(current);
  const recentlyShown = new Set(recent);
  const sellable = p => {
    if (p.active !== undefined && Number(p.active) !== 1) return false;
    const maps = [p.stock_sizes, p.player_stock_sizes].filter(m => m && typeof m === 'object' && Object.keys(m).length);
    return maps.length ? maps.some(m => Object.values(m).some(q => Number(q) > 0)) : Number(p.stock) > 0;
  };
  const jitter = key => {
    let hash = 2166136261;
    for (const char of String(seed) + '|' + current.id + '|' + key) {
      hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
    }
    return (hash >>> 0) / 4294967296;
  };
  return groupKitProducts(products.filter(p => Number(p.id) !== Number(current.id) && kitFamilyKey(p) !== currentKey && sellable(p)))
    .map(members => {
      const p = members.find(x => Number(x.in_voorraad) === 1) || members[0];
      const key = kitFamilyKey(p);
      const relevance = (p.league && p.league === current.league ? 3 : 0)
        + (detectProductType(p) === detectProductType(current) ? 2 : 0)
        + (detectTeam(p) === detectTeam(current) ? 2 : 0)
        + (Number(p.in_voorraad) === 1 ? 3 : 0);
      return {p, rank: relevance + jitter(key) * 5 - (recentlyShown.has(key) ? 12 : 0)};
    })
    .sort((a,b) => b.rank - a.rank || Number(a.p.id) - Number(b.p.id))
    .slice(0, Math.max(0, limit)).map(item => item.p);
}
function kitAvailableSizes(products, version = 'all') {
  const found = new Set();
  products.forEach(p => {
    const maps = version === 'fan' ? [p.stock_sizes] : version === 'player'
      ? [p.player_stock_sizes && Object.keys(p.player_stock_sizes).length ? p.player_stock_sizes : p.stock_sizes] : [p.stock_sizes, p.player_stock_sizes];
    maps.forEach(ss => { if (ss && typeof ss === 'object') Object.entries(ss).forEach(([s,q]) => {
      if (Number(q) > 0) found.add(s === '2XL' ? 'XXL' : s);
    }); });
  });
  const numeric = Array.from(found).filter(s => /^\d{2,3}$/.test(s)).sort((a,b) => Number(a) - Number(b));
  return [...['XS','S','M','L','XL','XXL','3XL','4XL'].filter(s => found.has(s)), ...numeric];
}

function kitPrintMode(p) {
  if (['fixed','custom','none'].includes(p?.print_mode)) return p.print_mode;
  return splitPlayerName(p?.name).player ? 'fixed' : 'optional';
}
function kitVariantLabel(p) {
  if (p.variant_label) return String(p.variant_label);
  if (kitPrintMode(p) === 'custom') return 'Eigen naam en nummer';
  const n = splitPlayerName(p.name);
  return n.player ? n.player + ' #' + n.num : kitPrintMode(p) === 'none' ? 'Zonder bedrukking' : 'Eigen naam / onbedrukt';
}
function kitPrintFee(p, fallback = 5) {
  const v = p?.custom_print_price;
  return v !== null && v !== '' && v !== undefined && Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : Number(fallback);
}

function kitStartingPrice(p, fallback = 5) {
  return Number(p?.price || 0) + (kitPrintMode(p) === 'custom' ? kitPrintFee(p, fallback) : 0);
}

// Personalization changes the cart line, never the physical stock it uses.
function kitCartQtyUsed(p, size, version, lines, exceptLine = null) {
  const bucket = (s, v) => {
    const player = v === 'player' && p.player_stock_sizes && Object.keys(p.player_stock_sizes).length > 0;
    const sizes = player ? p.player_stock_sizes : p.stock_sizes;
    return (player ? 'player' : 'fan') + '|' + (sizes && typeof sizes === 'object' ? (s === '2XL' ? 'XXL' : s) : '*');
  };
  const target = bucket(size, version);
  return lines.reduce((sum, line) => sum + (line !== exceptLine && Number(line.id) === Number(p.id) && bucket(line.size, line.version || 'fan') === target ? Math.max(0, Number(line.qty) || 0) : 0), 0);
}

// Both cart views use the same route. Personal names never go in the URL.
function kitAnotherNameHref(product, line) {
  if (!product || !['optional','custom'].includes(kitPrintMode(product))) return '';
  const slug = String(product.id) + '-' + String(product.name || '').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
  const query = new URLSearchParams({slug, another:'1', size:String(line.size || ''), version:line.version === 'player' ? 'player' : 'fan'});
  return 'product.php?' + query.toString();
}

/** Pad van de vrijstaande versie (tools/cutout_products.py); andere bronnen ongemoeid. */
function kitCutoutSrc(full) {
  return /^uploads\/products\//.test(full) ? 'uploads/products/cut/' + full.split('/').pop().replace(/\.[^.]+$/, '') + '.webp?v=4' : full;
}
