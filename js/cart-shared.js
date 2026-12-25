/* One presentation and price calculation for product, catalogue and checkout. */
function kbeCartMoney(value) {
  return '€' + (Number(value) || 0).toFixed(2).replace('.', ',');
}
function kbeCartEscape(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function kbeCartTotals(lines, config, coupon = null) {
  const cents = n => Math.round((Number(n) || 0) * 100);
  const subtotalCents = lines.reduce((sum, item) => sum + cents(item.price) * Math.max(0, Number(item.qty) || 0), 0);
  const value = Math.max(0, Number(coupon?.value) || 0);
  const discountCents = coupon ? Math.min(subtotalCents, coupon.type === 'percent' ? Math.round(subtotalCents * Math.min(100, value) / 100) : cents(value)) : 0;
  // Matches includes/pricing.php: the free threshold uses the subtotal before discount.
  const threshold = Number.isFinite(Number(config.freeShippingFrom)) ? Math.max(0, Number(config.freeShippingFrom)) : 40;
  const shippingCents = !lines.length || subtotalCents >= cents(threshold) ? 0 : Math.max(0, cents(config.shippingCost));
  return {subtotal:subtotalCents / 100, discount:discountCents / 100, shipping:shippingCents / 100, total:(subtotalCents - discountCents + shippingCents) / 100, remaining:Math.max(0, cents(threshold) - subtotalCents) / 100};
}
/** "Nog €x tot gratis verzending" (of: bereikt). Bedragen uit kbeCartTotals, zodat de drempel overal gelijk telt. */
function kbeShipProgressHtml(amounts, config) {
  const threshold = Math.max(0, Number(config.freeShippingFrom) || 40);
  if (!threshold || amounts.subtotal <= 0) return '';
  if (amounts.remaining <= 0) return '<p class="ship-free-msg">Je bestelling wordt gratis verzonden</p>';
  const pct = Math.min(100, Math.round(amounts.subtotal / threshold * 100));
  return `<div class="ship-progress"><p class="sp-text">Nog <strong>${kbeCartMoney(amounts.remaining)}</strong> tot gratis verzending</p><div class="sp-bar" role="progressbar" aria-label="Voortgang naar gratis verzending" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><div class="sp-fill" style="width:${pct}%"></div></div></div>`;
}
function kbeCartLinesHtml(lines, products, controls) {
  const esc = kbeCartEscape;
  return lines.map((item, index) => {
    const product = products.find(p => Number(p.id) === Number(item.id));
    const slug = String(item.id) + '-' + String(item.name || '').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
    const href = 'product.php?slug=' + encodeURIComponent(slug);
    const image = item.image || item.image2 || item.image3;
    const picture = image ? `<img src="${esc(kitCutoutSrc(controls.image(image)))}" data-full="${esc(controls.image(image))}" onerror="this.onerror=null;this.src=this.dataset.full" alt="${esc(item.name)}" loading="lazy" decoding="async">` : '<span>Foto volgt</span>';
    const availableSizes = product ? kitAvailableSizes([product], item.version || 'fan') : [];
    const sizes = [...new Set([String(item.size || ''), ...availableSizes])].filter(Boolean);
    const options = sizes.map(size => `<option value="${esc(size)}"${size === String(item.size) ? ' selected' : ''}>${esc(size)}</option>`).join('');
    const print = item.printing_option === 'custom' ? [item.print_name, item.print_number ? '#' + item.print_number : '', item.print_badges].filter(Boolean).join(' · ') : '';
    const anotherHref = kitAnotherNameHref(product, item);
    const another = !anotherHref ? '' : controls.another
      ? `<button type="button" class="kbe-cart-link" onclick="${controls.another}(${index})">Nog één met andere naam</button>`
      : `<a class="kbe-cart-link" href="${esc(anotherHref)}">Nog één met andere naam</a>`;
    return `<article class="kbe-cart-item">
      <a class="kbe-cart-photo" href="${href}" aria-label="${esc(item.name)} bekijken">${picture}</a>
      <div class="kbe-cart-item-info">
        <div class="kbe-cart-item-heading"><a class="kbe-cart-item-name" href="${href}">${esc(item.name)}</a><strong class="kbe-cart-line-price">${kbeCartMoney(Number(item.price) * Number(item.qty))}</strong></div>
        ${item.version === 'player' ? '<p class="kbe-cart-meta">Player-uitvoering</p>' : ''}
        ${print ? `<p class="kbe-cart-print">${esc(print)}</p>` : ''}
        <div class="kbe-cart-controls"><label class="kbe-cart-size">Maat <select aria-label="Maat voor ${esc(item.name)}" onchange="${controls.size}(${index},this.value)">${options}</select></label><div class="kbe-cart-quantity"><button type="button" onclick="${controls.quantity}(${index},-1)" aria-label="Aantal verlagen">−</button><span>${Number(item.qty) || 1}</span><button type="button" onclick="${controls.quantity}(${index},1)" aria-label="Aantal verhogen">+</button></div></div>
        <div class="kbe-cart-item-actions">${another}<button type="button" class="kbe-cart-remove" onclick="${controls.remove}(${index})" aria-label="Verwijderen" title="Shirt verwijderen"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7M14 10v7"/></svg></button></div>
      </div>
    </article>`;
  }).join('');
}
function kbeProductDetails(product, version = 'fan') {
  const clean = value => String(value || '').trim();
  const stock = version === 'player' && product.player_stock_sizes && Object.keys(product.player_stock_sizes).length ? product.player_stock_sizes : product.stock_sizes;
  const available = stock && typeof stock === 'object' ? Object.values(stock).some(q => Number(q) > 0) : Number(product.stock) > 0;
  const delivery = !available ? 'Deze uitvoering is momenteel uitverkocht.' : Number(product.in_voorraad) === 1 ? 'Dit shirt is op voorraad. Levering: 1–2 werkdagen.' : 'Dit shirt is een nabestelling. Levering: 7–12 werkdagen.';
  const specificShipping = clean(product.shipping_info);
  return {
    sDesc:clean(String(product.description || '').replace(/Het [^.]*tenue straalt[\s\S]*?vertegenwoordigen\./, '')), sFit:clean(product.fit_info), sSizeAdvice:clean(product.size_advice) || 'Twijfel je over je maat? De maattabel geeft per maat de lengte en het gewicht.', sMaterial:clean(product.material_info),
    sShipping:available ? (specificShipping || delivery) : delivery,
    sCare:clean(product.care_instructions)
  };
}

function kbeCartEmptyHtml(close) {
  return '<div class="kbe-cart-empty"><p>Je winkelwagen is leeg.</p><button type="button" onclick="' + close + '()">Verder winkelen</button></div>';
}

function kbeCheckoutSummaryHtml(lines, config, coupon) {
  const money = kbeCartMoney, esc = kbeCartEscape;
  const total = kbeCartTotals(lines, config, coupon);
  return '<h3>Jouw bestelling</h3><div class="checkout-summary-items">' + lines.map(item => {
    const printing = item.printing_option === 'custom' ? [item.print_name,item.print_number ? '#' + item.print_number : '',item.print_badges].filter(Boolean).join(' · ') : '';
    return `<div class="checkout-summary-item"><div><strong>${esc(item.name)}</strong><p>${Number(item.qty)} × maat ${esc(item.size)}${item.version === 'player' ? ' · Player' : ''}</p>${printing ? `<p>${esc(printing)}</p>` : ''}</div><span>${money(item.price * item.qty)}</span></div>`;
  }).join('') + `</div><div class="checkout-money-row"><span>Subtotaal</span><span>${money(total.subtotal)}</span></div>${total.discount ? `<div class="checkout-money-row"><span>Korting</span><span>−${money(total.discount)}</span></div>` : ''}<div class="checkout-money-row"><span>Verzending</span><span>${total.shipping ? money(total.shipping) : 'Gratis'}</span></div><div class="checkout-money-row checkout-money-total"><span>Totaal</span><strong>${money(total.total)}</strong></div>`;
}
function kbeCheckoutErrors(values) {
  const errors = {};
  const value = key => String(values[key] || '').trim();
  if (!value('fName')) errors.fName = 'Vul je volledige naam in.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value('fEmail'))) errors.fEmail = 'Vul een geldig e-mailadres in.';
  if (!value('fPhone')) errors.fPhone = 'Vul je WhatsApp-nummer in.';
  if (!/\p{L}/u.test(value('fStreet')) || !/\d/.test(value('fStreet'))) errors.fStreet = 'Vul je straat en huisnummer in.';
  if (value('fZip').length < 2 || !/\d/.test(value('fZip')) || !/^[\p{L}\p{N}\s\-.]+$/u.test(value('fZip'))) errors.fZip = 'Controleer je postcode.';
  if (value('fCity').length < 2 || !/\p{L}/u.test(value('fCity'))) errors.fCity = 'Vul je plaats in.';
  return errors;
}
function kbeShowCheckoutErrors() {
  const ids = ['fName','fEmail','fPhone','fStreet','fZip','fCity'];
  const values = Object.fromEntries(ids.map(id => [id,document.getElementById(id)?.value || '']));
  const errors = kbeCheckoutErrors(values);
  ids.forEach(id => {
    const field = document.getElementById(id), message = document.getElementById(id + 'Error');
    if (field) field.setAttribute('aria-invalid', String(!!errors[id]));
    if (message) { message.hidden = !errors[id]; message.textContent = errors[id] || ''; }
  });
  const summary = document.getElementById('checkoutError');
  if (summary) { summary.hidden = !Object.keys(errors).length; summary.textContent = 'Controleer de gemarkeerde velden.'; }
  const first = Object.keys(errors)[0];
  if (first) { document.getElementById(first)?.focus(); return false; }
  return true;
}

if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('input', event => {
    const field = event.target;
    if (!field?.id || !field.closest?.('#kbeCheckoutForm')) return;
    field.removeAttribute('aria-invalid');
    const message = document.getElementById(field.id + 'Error');
    if (message) message.hidden = true;
  });
}
