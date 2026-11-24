/* Afrekenen: bestelvenster (#mbg) + bevestigingsscherm (#cscreen) uit includes/checkout.php.
   Eén bron voor index, shop en productpagina. De pagina levert z'n winkelwagen via window.kbeCheckoutHost:
     lines()     → de regels in de winkelwagen (zelfde vorm op elke pagina, localStorage kbe_cart_main)
     coupon()    → toegepaste kortingscode of null
     beforeOpen()→ winkelwagenlade sluiten
     clear()     → winkelwagen + code leegmaken na een geslaagde bestelling (en opslaan/tellers bijwerken)
     toast(msg)  → melding tonen
   Verder gebruikt dit: CONFIG, kbeWaDigits() en de helpers uit js/cart-shared.js. */

let kbeLastOrderId = null;

function prefillCheckoutFromProfile() {
  fetch('api/auth.php', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'me' }),
    credentials: 'same-origin'
  })
    .then(r => r.json())
    .then(j => {
      if (!j || !j.ok || !j.user) return;
      const u = j.user;
      const set = (id, v) => {
        const el = document.getElementById(id);
        if (el && v != null && String(v).trim() !== '') el.value = String(v);
      };
      set('fName', u.name);
      set('fPhone', u.phone);
      set('fStreet', u.street);
      set('fZip', u.zip);
      set('fCity', u.city);
      set('fEmail', u.email);
    })
    .catch(() => {});
}

function openModal() {
  kbeCheckoutHost.beforeOpen();
  updateModalRecap();
  document.getElementById('mbg').classList.add('on');
  prefillCheckoutFromProfile();
}

function updateModalRecap() {
  document.getElementById('mrecap').innerHTML = kbeCheckoutSummaryHtml(kbeCheckoutHost.lines(), CONFIG, kbeCheckoutHost.coupon());
}

/** Afrekenen vanaf een productpagina: wie de checkout sluit zonder te bestellen, gaat terug naar dat shirt. */
let kbeCheckoutReturn = '';

function kbeRememberCheckoutReturn(qs) {
  const from = qs.get('from') || '';
  if (/^product\.php\?slug=[A-Za-z0-9%._-]+$/.test(from)) kbeCheckoutReturn = from;
}

function closeModal() {
  document.getElementById('mbg').classList.remove('on');
  if (kbeCheckoutReturn && kbeCheckoutHost.lines().length) location.href = kbeCheckoutReturn;
}

function checkoutIdempotencyKey() {
  if (!window.__checkoutIdempotencyKey) {
    window.__checkoutIdempotencyKey = (typeof crypto !== 'undefined' && crypto.randomUUID)
      ? crypto.randomUUID()
      : ('idem-' + Date.now() + '-' + Math.random().toString(36).slice(2, 12));
  }
  return window.__checkoutIdempotencyKey;
}

function backShop() {
  document.getElementById('cscreen').classList.remove('on');
}

function getCheckoutCountry() {
  const el = document.getElementById('fCountry');
  return (el && el.value) ? String(el.value).toLowerCase() : 'nl';
}

function checkoutAddressClientOk(street, zip, city) {
  const st = String(street || '').trim();
  const zp = String(zip || '').trim();
  const ct = String(city || '').trim();
  if (zp.length < 2 || zp.length > 20) return 'Vul een geldige postcode in.';
  if (!/\d/.test(zp)) return 'Postcode moet minstens één cijfer bevatten.';
  if (!/^[\p{L}\p{N}\s\-.]+$/u.test(zp)) return 'Postcode bevat ongeldige tekens.';
  if (ct.length < 2 || ct.length > 100) return 'Vul een plaats in.';
  if (st.length < 3 || st.length > 200) return 'Vul straat en huisnummer in.';
  if (!/\p{L}/u.test(st) || !/\d/u.test(st)) return 'Vul straat en huisnummer in (met cijfer).';
  if (!/\p{L}/u.test(ct)) return 'Vul een geldige plaatsnaam in.';
  return '';
}

function syncCheckoutPlaceholders() {
  const cc = getCheckoutCountry();
  const z = document.getElementById('fZip');
  const c = document.getElementById('fCity');
  if (!z || !c) return;
  const ph = { nl: ['1234 AB', 'Amsterdam'], be: ['1000', 'Brussel'], de: ['10115', 'Berlijn'], fr: ['75001', 'Parijs'] };
  const p = ph[cc] || ph.nl;
  z.placeholder = p[0];
  c.placeholder = p[1];
}

// Customer confirms they actually sent the WhatsApp order → promote pending → confirmed
// server-side, so admin can tell real orders from abandoned clicks and the order
// stops auto-expiring. Best-effort: a failure never blocks the customer.
async function confirmOrderSent() {
  const btn = document.getElementById('waSentBtn');
  const done = document.getElementById('waSentDone');
  if (btn) btn.disabled = true;
  try {
    const csrf = await ensureCheckoutCsrf();
    await fetch('api/order_confirm.php', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body: JSON.stringify({ order_id: kbeLastOrderId, csrf_token: csrf }),
    });
  } catch (_) { /* best-effort; ignore */ }
  if (btn) btn.hidden = true;
  if (done) done.hidden = false;
}

function showConfirm(orderId, email, total, ship, items, discount, waUrl, emailOk) {
  document.getElementById('waConfirmBtn').href = waUrl;

  // Order reference in card header
  document.getElementById('cord-id-val').textContent = '#' + orderId;

  // Remember for the "Ik heb 't verstuurd" confirm button, and reset its state
  // (the confirm screen is reused across orders).
  kbeLastOrderId = orderId;
  const sentBtn = document.getElementById('waSentBtn');
  const sentDone = document.getElementById('waSentDone');
  if (sentBtn) { sentBtn.disabled = false; sentBtn.hidden = false; }
  if (sentDone) sentDone.hidden = true;

  // Subtitle — honest: the order is not final until the WhatsApp is sent AND paid.
  // (emailOk: true = mail sent, false = failed, undefined = still sending in background)
  const csub = document.getElementById('csub');
  csub.className = 'csub' + (emailOk === false && email ? ' err' : '');
  if (email && emailOk === true) {
    csub.innerHTML = 'Bevestigingsmail naar <strong>' + kbeCartEscape(email) + '</strong> verstuurd. <strong>Verstuur je bestelling in WhatsApp</strong> — daarna krijg je een Tikkie om te betalen.';
  } else if (email && emailOk === false) {
    csub.innerHTML = 'Bestelling geregistreerd. <strong>Verstuur \'m in WhatsApp</strong> en betaal daarna de Tikkie. Mail niet gelukt? App ons gerust.';
  } else {
    csub.innerHTML = 'We hebben WhatsApp geopend met je bestelling. <strong>Verstuur het bericht</strong> — daarna krijg je een Tikkie om te betalen. Je bestelling is pas definitief na betaling.';
  }

  // Order items in card body
  const ccard = document.getElementById('ccard');
  let html = '';
  items.forEach(i => {
    const print = i.printing_option === 'custom'
      ? (i.print_name || '') + (i.print_number ? ' #' + i.print_number : '') + (i.print_badges ? ' · ' + i.print_badges : '')
      : '';
    html += `<div class="cord-item">
      <div class="cord-item-name">
        ${i.qty > 1 ? '<strong>' + Number(i.qty) + '×</strong> ' : ''}${kbeCartEscape(i.name)}
        <small>${i.version==='player'?'Player · ':''}Maat: ${kbeCartEscape(i.size)}${print ? ' · ' + kbeCartEscape(print) : ''}</small>
      </div>
      <span style="white-space:nowrap;font-weight:600">${kbeCartMoney((i.price * i.qty))}</span>
    </div>`;
  });
  if (discount > 0) {
    html += `<div class="cord-meta" style="color:var(--accent);font-weight:600"><span>Korting</span><span>−${kbeCartMoney(discount)}</span></div>`;
  }
  html += `<div class="cord-meta"><span>Verzending</span><span>${ship === 0 ? '<strong style="color:var(--accent)">GRATIS</strong>' : kbeCartMoney(ship)}</span></div>`;
  ccard.innerHTML = html;

  // Total row
  document.getElementById('cord-total-row').innerHTML =
    `<span>Totaal</span><span>${kbeCartMoney(total)}</span>`;

  // Show screen, scroll to top
  const screen = document.getElementById('cscreen');
  screen.classList.add('on');
  screen.scrollTop = 0;
}

async function ensureCheckoutCsrf() {
  if (window.__checkoutCsrf) return window.__checkoutCsrf;
  const r = await fetch('api/checkout_csrf.php', { credentials: 'same-origin' });
  const j = await r.json();
  if (!r.ok || !j || !j.ok || !j.csrf) throw new Error('csrf');
  window.__checkoutCsrf = j.csrf;
  return j.csrf;
}

async function placeOrder() {
  if (!kbeShowCheckoutErrors()) return;
  if (window.__checkoutOrderInFlight) return;
  const cart = kbeCheckoutHost.lines(), appliedCoupon = kbeCheckoutHost.coupon();
  const name   = document.getElementById('fName').value.trim();
  const phone  = document.getElementById('fPhone').value.trim();
  const street = document.getElementById('fStreet').value.trim();
  const email  = document.getElementById('fEmail').value.trim();
  const notes  = document.getElementById('fNotes').value.trim();

  const focusField = (id) => { const f = document.getElementById(id); if (f) { try { f.focus(); f.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (_) {} } };
  if (!name || !phone || !street) {
    kbeCheckoutHost.toast('⚠️ Vul alle verplichte velden in');
    focusField(!name ? 'fName' : (!phone ? 'fPhone' : 'fStreet'));
    return;
  }
  if (!email || !email.includes('@')) {
    kbeCheckoutHost.toast('⚠️ Voer een geldig e-mailadres in');
    focusField('fEmail');
    return;
  }

  const country = getCheckoutCountry();
  const zip  = document.getElementById('fZip').value.trim();
  const city = document.getElementById('fCity').value.trim();
  const addrErr = checkoutAddressClientOk(street, zip, city);
  if (addrErr) {
    kbeCheckoutHost.toast('⚠️ ' + addrErr);
    return;
  }

  const {subtotal:sub, discount, shipping:ship, total} = kbeCartTotals(cart, CONFIG, appliedCoupon);

  const btn = document.getElementById('msub');
  const btnSvg = `<svg viewBox="0 0 24 24" style="width:20px;height:20px;fill:#fff"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg> Verstuur naar WhatsApp`;
  btn.disabled = true;
  btn.textContent = 'Bestelling plaatsen…';

  let orderRes = null;
  try {
    window.__checkoutOrderInFlight = true;
    const csrf = await ensureCheckoutCsrf();
    const hpEl = document.getElementById('checkoutHpWebsite');
    const website = hpEl ? String(hpEl.value || '') : '';
    const req = await fetch('place-order.php', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrf
      },
      body: JSON.stringify({
        name, email, phone, street, zip, city, country, notes,
        csrf_token: csrf,
        idempotency_key: checkoutIdempotencyKey(),
        website,
        coupon_code: appliedCoupon ? appliedCoupon.code : null,
        items: cart.map(i => ({
          product_id: i.id,
          name: i.name,
          size: i.size,
          qty: i.qty,
          price: i.price,
          version: i.version === 'player' ? 'player' : 'fan',
          printing_option: i.printing_option || 'none',
          print_name: i.print_name || null,
          print_number: i.print_number || null,
          print_badges: i.print_badges || null
        }))
      })
    });
    orderRes = await req.json();
    if (!req.ok || !orderRes.success) {
      if (req.status === 403) window.__checkoutCsrf = null;
      kbeCheckoutHost.toast('⚠️ ' + (orderRes.error || 'Bestelling mislukt'));
      btn.disabled = false;
      btn.innerHTML = btnSvg;
      return;
    }
    window.__checkoutIdempotencyKey = null;
  } catch (_) {
    kbeCheckoutHost.toast('⚠️ Kan nu geen bestelling plaatsen');
    btn.disabled = false;
    btn.innerHTML = btnSvg;
    return;
  } finally {
    window.__checkoutOrderInFlight = false;
  }

  const snap = JSON.parse(JSON.stringify(cart));

  // Use server-verified totals (server recalculates everything — never trust client totals)
  const orderId     = orderRes.order_id || ('KD-' + Date.now().toString().slice(-6));
  const verDiscount = orderRes.discount  ?? discount;
  const verShip     = orderRes.shipping  ?? ship;
  const verTotal    = orderRes.total     ?? total;

  // WhatsApp message (uses snap = cart before clearing)
  const countryLabels = { nl: 'Nederland', be: 'België', de: 'Duitsland', fr: 'Frankrijk' };
  const addrLine = country !== 'nl'
    ? `${street}, ${zip} ${city} (${countryLabels[country] || country})`
    : `${street}, ${zip} ${city}`;
  let msg = `🛒 *NIEUWE BESTELLING — KitsByElbaa*\nBestelling: *${orderId}*\n\n*Klant*\nNaam: ${name}\nTel: ${phone}\nAdres: ${addrLine}\nE-mail: ${email}`;
  if (notes) msg += `\nOpmerkingen: ${notes}`;
  msg += `\n\n*Artikelen*\n`;
  snap.forEach(i => {
    const extra = i.printing_option==='custom'
      ? ' · ' + (i.print_name||'') + (i.print_number ? ' #' + i.print_number : '') + (i.print_badges ? ' (' + i.print_badges + ')' : '')
      : '';
    const seasonStr = i.season ? ` · Seizoen ${i.season}` : '';
    msg += `• ${i.qty}× ${i.name} (${i.version==='player' ? '*PLAYER* · ' : ''}${i.size}${extra}${seasonStr}) — ${kbeCartMoney((i.price * i.qty))}\n`;
  });
  if (verDiscount > 0) msg += `\nKorting (${orderRes.coupon_applied?.toUpperCase() || 'code'}): -${kbeCartMoney(verDiscount)}`;
  msg += `\nVerzending: ${verShip === 0 ? 'GRATIS' : kbeCartMoney(verShip)}\n*Totaal: ${kbeCartMoney(verTotal)}*\n\n_Stuur een Tikkie. Bedankt!_`;

  const waUrl = 'https://wa.me/' + kbeWaDigits() + '?text=' + encodeURIComponent(msg);
  window.open(waUrl, '_blank');

  // Clear cart only after server confirms success
  kbeCheckoutHost.clear();
  closeModal();
  showConfirm(orderId, email, verTotal, verShip, snap, verDiscount, waUrl, undefined);

  // Bevestigingsmail is al door de server verstuurd (place-order.php); hier alleen tonen hoe het ging.
  const csub = document.getElementById('csub');
  if (csub && email) {
    if (orderRes.order_email_sent) {
      csub.className = 'csub';
      csub.innerHTML = 'Bevestigingsmail naar <strong>' + kbeCartEscape(email) + '</strong> verstuurd. <strong>Verstuur je bestelling in WhatsApp</strong> — daarna krijg je een Tikkie om te betalen.';
    } else {
      csub.className = 'csub err';
      csub.textContent = 'Je bestelling is ontvangen, maar de bevestigingsmail kon niet worden verstuurd. Bewaar je bestelnummer en neem bij vragen contact op via WhatsApp.';
    }
  }

  btn.disabled = false;
  btn.innerHTML = `<svg viewBox="0 0 24 24" style="width:20px;height:20px;fill:#fff"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg> Verstuur naar WhatsApp`;
}

// Land-keuze → passende voorbeeld-postcode/plaats
(function () {
  const country = document.getElementById('fCountry');
  if (!country) return;
  country.addEventListener('change', syncCheckoutPlaceholders);
  syncCheckoutPlaceholders();
})();
