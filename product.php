<?php
declare(strict_types=1);
$cfg = require __DIR__ . '/config.php';
header('X-Frame-Options: SAMEORIGIN');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: strict-origin-when-cross-origin');

$publicBase = rtrim((string)($cfg['public_site_url'] ?? ''), '/');
$seoTitle = 'Voetbaltenue | KitsByElbaa';
$seoDesc = 'Voetbalshirts en tenues bij KitsByElbaa. Snelle levering, veilig afrekenen en bedrukking met naam & nummer.';
$seoImage = '';
$seoCanonical = $publicBase !== '' ? $publicBase . '/product.php' : '';
$seoPrice = null;
$seoName = '';
$pdpDescFull = '';
$pdpImgSrc = '';
$pdpStock = ['', '']; // pas gevuld als het product bestaat (anders geen valse 'Op voorraad' op een 404)
$slugQ = isset($_GET['slug']) ? (string)$_GET['slug'] : '';
$pdpId = 0;
if ($slugQ !== '' && preg_match('/^(\d+)/', $slugQ, $m)) { $pdpId = (int)$m[1]; }
elseif (isset($_GET['id']) && ctype_digit((string)$_GET['id'])) { $pdpId = (int)$_GET['id']; }
$contactEmail = 'info@kitsbyelbaa.nl';
$pdpWaDigits = preg_replace('/\D/', '', (string)($cfg['whatsapp'] ?? '31684446255')) ?: '31684446255';
$pdpWaDisplay = '+31 6 84446255';
$pdpWaHref = $pdpWaDigits !== '' ? 'https://wa.me/' . $pdpWaDigits : '';

if ($pdpId > 0) {
    try {
        for ($try = 0; empty($pdoSeo); $try++) {
            // Te veel verbindingen tegelijk is meestal na een fractie van een seconde voorbij.
            try { $pdoSeo = kits_pdo($cfg); } catch (PDOException $e) { if ($try === 3) { throw $e; } usleep(200000); }
        }
        require_once __DIR__ . '/includes/catalog_signals.php';
        $st = $pdoSeo->prepare('SELECT id, name, description, image, image2, image3, image_order, price, stock, stock_sizes, in_voorraad, fit_info, size_advice, material_info, shipping_info, care_instructions FROM products WHERE id = ? AND active = 1 LIMIT 1');
        $st->execute([$pdpId]);
        $row = $st->fetch(PDO::FETCH_ASSOC);
        if ($row) {
            $seoName = (string)$row['name'];
            $seoTitle = $seoName . ' | KitsByElbaa';
            // standaard reclametekst niet tonen (zelfde regel als js/cart-shared.js)
            $plain = trim((string)preg_replace('/Het [^.]*tenue straalt.*?vertegenwoordigen\./su', '', strip_tags((string)($row['description'] ?? ''))));
            $pdpDescFull = $plain;
            if ($plain !== '') {
                $seoDesc = mb_strlen($plain) > 160 ? mb_substr($plain, 0, 157) . '…' : $plain;
            }
            // Zelfde keuze als productFaces() in js/product-classify.js: spelersshirt = rug (tweede foto) eerst.
            $slots = [1 => (string)($row['image'] ?? ''), 2 => (string)($row['image2'] ?? ''), 3 => (string)($row['image3'] ?? '')];
            $faces = [];
            foreach (explode(',', kits_photo_order($row)) as $n) {
                if (!empty($slots[(int)$n])) { $faces[] = $slots[(int)$n]; }
            }
            if (!$faces) { $faces = array_values(array_filter($slots)); }
            $main = (preg_match('/#\s*\d{1,2}\s*$/', $seoName) && isset($faces[1])) ? $faces[1] : ($faces[0] ?? '');
            $img = trim(ltrim(str_replace('\\', '/', $main), '/'));
            if ($img !== '') {
                if (preg_match('#^https?://#i', $img)) {
                    $pdpImgSrc = $seoImage = $img;
                } else {
                    // Zelfde pad als productImgSrc() in js/product-page.js: bestanden staan in uploads/products/.
                    while (stripos($img, 'uploads/products/') === 0) { $img = substr($img, 17); }
                    $pdpImgSrc = 'uploads/products/' . implode('/', array_map('rawurlencode', explode('/', $img)));
                    if ($publicBase !== '') { $seoImage = $publicBase . '/' . $pdpImgSrc; }
                    // Zelfde keuze als pdpShow(): vrijstaande versie als die bestaat.
                    $cut = 'uploads/products/cut/' . pathinfo($img, PATHINFO_FILENAME) . '.webp';
                    if (is_file(__DIR__ . '/' . $cut)) { $pdpImgSrc = $cut . '?v=5'; }
                }
            }
            if ($publicBase !== '') {
                // Canonical altijd de nette slug-URL (ook als men via ?id= binnenkomt) → geen dubbele URL's voor 1 product.
                $__pslug = $pdpId . '-' . trim((string)preg_replace('/[^a-z0-9]+/', '-', strtolower($seoName)), '-');
                $seoCanonical = $publicBase . '/product.php?slug=' . rawurlencode($__pslug);
            }
            $seoPrice = (float)$row['price'];
            // Zelfde voorraadregel als getPdpStockState() in js/product-page.js (Fan-versie = standaard).
            $ss = json_decode((string)($row['stock_sizes'] ?? ''), true);
            $pdpUnits = is_array($ss) ? array_sum(array_map(static fn($q) => max(0, (int)$q), $ss)) : max(0, (int)($row['stock'] ?? 0));
            if ($pdpUnits <= 0) { $pdpStock = ['out', 'Niet op voorraad']; }
            elseif ((int)($row['in_voorraad'] ?? 0) !== 1) { $pdpStock = ['slow', 'Nabestelling — levering 7–12 werkdagen']; }
            elseif ($pdpUnits <= 5) { $pdpStock = ['low', 'Nog ' . $pdpUnits . ' op voorraad']; }
            else { $pdpStock = ['ok', 'Op voorraad']; }
        }
    } catch (Throwable $e) {
        $pdpDbError = true; // DB tijdelijk weg: geen 404 geven, pagina probeert het client-side
        $seoCanonical = '';
        http_response_code(503); // zoekmachines komen terug en bewaren de oude versie
        header('Retry-After: 120');
    }
}
// Onbekend of uitgeschakeld product: echte 404 + noindex, zodat Google oude links opruimt
// (voorheen 200 met het eerste product uit de lijst → verkeerd shirt + dubbele content).
$pdpGone = $seoName === '' && empty($pdpDbError);
if ($pdpGone) {
    http_response_code(404);
    $seoTitle = 'Shirt niet meer beschikbaar | KitsByElbaa';
}
?>
<!DOCTYPE html>
<html lang="nl">
<head>
<meta charset="UTF-8">
<link rel="icon" href="favicon.ico" sizes="any">
<link rel="icon" type="image/png" href="images/icon-192.png" sizes="192x192">
<link rel="apple-touch-icon" href="images/apple-touch-icon.png">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#f9faf7">
<title><?= htmlspecialchars($seoTitle, ENT_QUOTES, 'UTF-8') ?></title>
<?php if ($pdpGone): ?><meta name="robots" content="noindex"><?php endif; ?>
<meta name="description" content="<?= htmlspecialchars($seoDesc, ENT_QUOTES, 'UTF-8') ?>">
<?php if ($seoCanonical !== ''): ?>
<link rel="canonical" href="<?= htmlspecialchars($seoCanonical, ENT_QUOTES, 'UTF-8') ?>">
<meta property="og:type" content="product">
<meta property="og:title" content="<?= htmlspecialchars($seoTitle, ENT_QUOTES, 'UTF-8') ?>">
<meta property="og:description" content="<?= htmlspecialchars($seoDesc, ENT_QUOTES, 'UTF-8') ?>">
<meta property="og:url" content="<?= htmlspecialchars($seoCanonical, ENT_QUOTES, 'UTF-8') ?>">
<?php if ($seoImage !== ''): ?><meta property="og:image" content="<?= htmlspecialchars($seoImage, ENT_QUOTES, 'UTF-8') ?>"><?php endif; ?>
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="<?= htmlspecialchars($seoTitle, ENT_QUOTES, 'UTF-8') ?>">
<meta name="twitter:description" content="<?= htmlspecialchars($seoDesc, ENT_QUOTES, 'UTF-8') ?>">
<?php endif; ?>
<?php if ($seoName !== '' && $seoPrice !== null && $seoCanonical !== ''): ?>
<?php
$pdpFast = in_array($pdpStock[0], ['ok', 'low'], true);
$ldProduct = [
    '@context' => 'https://schema.org',
    '@type' => 'Product',
    'name' => $seoName,
    'description' => $seoDesc,
    'brand' => ['@type' => 'Brand', 'name' => 'KitsByElbaa'],
    'offers' => [
        '@type' => 'Offer',
        'priceCurrency' => 'EUR',
        'price' => round($seoPrice, 2),
        'availability' => $pdpStock[0] === 'out' ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
        'url' => $seoCanonical,
        'shippingDetails' => [
            '@type' => 'OfferShippingDetails',
            'shippingRate' => [
                '@type' => 'MonetaryAmount',
                'value' => round($seoPrice, 2) >= (float)$cfg['free_shipping_from'] ? 0 : round((float)$cfg['shipping_cost'], 2),
                'currency' => 'EUR',
            ],
            'shippingDestination' => ['@type' => 'DefinedRegion', 'addressCountry' => 'NL'],
            // Levertijd zoals op de site: op voorraad 1–2 werkdagen, nabestelling 7–12 werkdagen.
            'deliveryTime' => [
                '@type' => 'ShippingDeliveryTime',
                'handlingTime' => ['@type' => 'QuantitativeValue', 'minValue' => $pdpFast ? 0 : 6, 'maxValue' => $pdpFast ? 1 : 10, 'unitCode' => 'DAY'],
                'transitTime' => ['@type' => 'QuantitativeValue', 'minValue' => 1, 'maxValue' => $pdpFast ? 1 : 2, 'unitCode' => 'DAY'],
            ],
        ],
    ],
];
if ($seoImage !== '') {
    $ldProduct['image'] = [$seoImage];
}
?>
<script type="application/ld+json"><?= json_encode($ldProduct, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?></script>
<?php endif; ?>
<link rel="preload" href="fonts/manrope-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="fonts/space-grotesk-latin.woff2" as="font" type="font/woff2" crossorigin>
<?php require_once __DIR__ . '/includes/asset.php'; ?><link rel="stylesheet" href="<?= kits_asset('css/fonts.css') ?>">
<?php require_once __DIR__ . '/includes/asset.php'; ?>
<link rel="stylesheet" href="<?= kits_asset('css/product.css') ?>">
<link rel="stylesheet" href="<?= kits_asset('css/checkout-confirm.css') ?>" media="print" onload="this.media='all'">
<link rel="stylesheet" href="<?= kits_asset('css/footer.css') ?>" media="print" onload="this.media='all'">
<link rel="stylesheet" href="<?= kits_asset('css/app.css') ?>">
<link rel="stylesheet" href="<?= kits_asset('css/responsive-global.css') ?>">
<link rel="stylesheet" href="<?= kits_asset('css/cart-shared.css') ?>" media="print" onload="this.media='all'">
<script defer src="<?= kits_asset('js/kbe-ios-helpers.js') ?>"></script>
</head>
<body<?= $pdpGone ? ' data-pdp-gone="1"' : '' ?>>
<?php include __DIR__ . '/includes/announce.php'; ?>
<?php $navCartOnclick = 'openPdpCart()'; $navCartNumId = 'cartNProduct'; $navSearch = true; include __DIR__ . '/includes/nav.php'; ?>
<main>
<?php include __DIR__ . '/includes/nav-search.php'; ?>
<div class="wrap">
  <div class="top"><a class="back" id="backLink" href="index.html#shop">← Terug naar shop</a></div>

  <div class="grid">
    <div class="gallery">
      <div class="main-img-box" id="mainBox">
        <button type="button" class="garr prev" onclick="shiftImg(-1)" aria-label="Vorige productafbeelding">‹</button>
        <img class="main-img" id="mainImg" role="button" tabindex="0" aria-label="Productafbeelding vergroten" aria-haspopup="dialog" aria-controls="lightbox"<?php if ($pdpImgSrc !== ''): ?> src="<?= htmlspecialchars($pdpImgSrc, ENT_QUOTES, 'UTF-8') ?>" fetchpriority="high"<?php endif; ?> alt="<?= htmlspecialchars($seoName !== '' ? $seoName . ' — voetbalshirt' : 'Voetbalshirt', ENT_QUOTES, 'UTF-8') ?>">
        <button type="button" class="garr next" onclick="shiftImg(1)" aria-label="Volgende productafbeelding">›</button>
        <button type="button" class="pdp-wish-btn" id="pdpWishBtn" onclick="togglePdpWishlist()" aria-pressed="false" aria-label="Toevoegen aan wishlist" title="Wishlist">♥</button>
      </div>
      <p class="pdp-wish-fb" id="pdpWishFb" hidden></p>
      <div class="thumbs" id="thumbs"></div>
    </div>
    <div class="info">
      <h1 id="pName"><?= $seoName !== '' ? htmlspecialchars($seoName, ENT_QUOTES, 'UTF-8') : 'Laden…' ?></h1>
      <div class="price" id="pPrice"><?= $seoPrice !== null ? '€' . number_format($seoPrice, 2, ',', '') : '' ?></div>
      <p class="stock-note <?= $pdpStock[0] ?>" id="pStock"><?= htmlspecialchars($pdpStock[1], ENT_QUOTES, 'UTF-8') ?></p>
      <p id="pdpLeverNote" class="pdp-lever-note" hidden></p>

      <section class="kit-choices" id="kitChoices" hidden aria-labelledby="kitChoiceTitle">
        <h2 id="kitChoiceTitle">Kies je bedrukking</h2>
        <div id="kitPlayerChoices" class="kit-player-choices"></div>
      </section>
      <div class="lbl" id="versieLbl" hidden>Uitvoering van het shirt</div>
      <div class="versie-row" id="versieRow" hidden></div>
      <div class="lbl lbl-row"><span>Maat</span><button type="button" class="sg-link" onclick="document.getElementById('sizeGuideDlg').showModal()">Maattabel</button></div>
      <div class="sizes" id="sizes"></div>
      <div class="kit-print-included" id="kitPrintIncluded" hidden></div>
      <a id="kitCustomRequest" class="kit-custom-request" hidden target="_blank" rel="noopener">Eigen naam en nummer? Vraag naar de mogelijkheden</a>
      <div id="kidsJerseyChartPdp" class="kids-jersey-pdp" hidden>
        <div class="maten-table-wrap">
          <div class="kids-maten-banner">
            <h2 class="kids-maten-title">Maattabel kids jersey</h2>
            <p class="kids-maten-remark">Let op: door rek in de stof kan de afwijking ongeveer 1–2 cm zijn.</p>
          </div>
          <div class="kids-maten-scroll">
            <table class="maten-table" aria-label="Maattabel">
              <thead>
                <tr>
                  <th>Maat</th>
                  <th>16</th><th>18</th><th>20</th><th>22</th><th>24</th><th>26</th><th>28</th>
                </tr>
              </thead>
              <tbody>
                <tr><td>Leeftijd</td><td>2-3</td><td>4-5</td><td>5-6</td><td>7-8</td><td>8-9</td><td>10-11</td><td>12-13</td></tr>
                <tr><td>Lichaamslengte (cm)</td><td>95-105</td><td>105-115</td><td>115-125</td><td>125-135</td><td>135-145</td><td>145-155</td><td>155-165</td></tr>
                <tr><td>Lengte shirt (cm)</td><td>44</td><td>47</td><td>50</td><td>53</td><td>56</td><td>59</td><td>62</td></tr>
                <tr><td>½ borst (cm)</td><td>35</td><td>37</td><td>39</td><td>41</td><td>43</td><td>45</td><td>47</td></tr>
                <tr><td>Lengte short (cm)</td><td>32</td><td>34</td><td>36</td><td>38</td><td>39</td><td>40</td><td>43</td></tr>
                <tr><td>½ taille (cm)</td><td>20-37</td><td>21-39</td><td>22-41</td><td>23-42</td><td>24-44</td><td>25-47</td><td>26-50</td></tr>
              </tbody>
            </table>
            <p class="maten-scroll-hint" aria-hidden="true">← Veeg voor alle maten →</p>
          </div>
        </div>
      </div>
      <div class="stock-notify-panel" id="stockNotifyPanel">
        <div class="stock-notify-hint" id="stockNotifyHint"></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          <input type="email" class="inp" id="stockNotifyEmail" aria-label="E-mailadres voor voorraadmelding" placeholder="jij@voorbeeld.nl" autocomplete="email" style="flex:1;min-width:200px">
          <button type="button" class="cta" style="padding:10px 18px;font-size:12px" onclick="submitStockNotify()">Melding sturen</button>
        </div>
        <p class="stock-notify-fb" id="stockNotifyFb"></p>
      </div>

      <div id="customPrintFields">
      <p id="anotherShirtNotice" class="pdp-repeat-notice" hidden role="status"></p>
      <p id="pPrintCost" class="pdp-print-cost"></p>
      <label class="lbl" for="printName">Naam op de rug (max. 15 tekens)</label>
      <input class="inp" id="printName" placeholder="bijv. PALMER" maxlength="15" autocomplete="off">
      <label class="lbl" for="printNumber">Nummer (1–99)</label>
      <input class="inp" id="printNumber" placeholder="bijv. 10" maxlength="2" inputmode="numeric" pattern="[0-9]*" autocomplete="off">
      </div>
      <label class="lbl" for="printBadges">Badges (optioneel)</label>
      <select class="inp" id="printBadges">
        <option value="">Geen badge</option>
      </select>

      <p id="kitSelectionSummary" class="kit-selection-summary" aria-live="polite"></p>
      <p id="pOrderPrice" class="pdp-order-price" aria-live="polite" aria-atomic="true"></p>
      <div class="qtyrow">
        <div class="qty"><button type="button" id="qtyMinus" onclick="chgQty(-1)" aria-label="Aantal verlagen">−</button><span id="qtyV" aria-live="polite">1</span><button type="button" id="qtyPlus" onclick="chgQty(1)" aria-label="Aantal verhogen">+</button></div><p class="qty-max" id="qtyMax" hidden></p>
        <button type="button" class="cta" id="addBtn" onclick="addToCart()">In winkelwagen</button>
      </div>
      <p id="samePrintHint" class="pdp-same-print-hint" hidden>Deze shirts krijgen dezelfde naam en hetzelfde nummer. Voor verschillende namen: kies aantal 1, voeg dit shirt toe en kies in je mand “Nog één met andere naam”.</p>

      <div class="pdp-trust-row" aria-label="Levering en service">
        <span>Verzending vanaf €<?= (int)$cfg['free_shipping_from'] ?> gratis (NL)</span>
        <span>·</span>
        <a href="faq.php">Veelgestelde vragen</a>
        <?php if ($pdpWaHref !== ''): ?>
        <span>·</span>
        <a href="<?php echo htmlspecialchars($pdpWaHref, ENT_QUOTES, 'UTF-8'); ?>" target="_blank" rel="noopener">WhatsApp</a>
        <?php endif; ?>
      </div>
    </div>
  </div>

  <div class="sections">
    <section class="sec kit-info-detail"<?= $pdpDescFull === '' ? ' hidden' : '' ?>><h2><?= str_starts_with($pdpDescFull, 'Wassen') ? 'Wasvoorschrift' : 'Productomschrijving' ?></h2><p id="sDesc"><?= $pdpDescFull !== '' ? htmlspecialchars($pdpDescFull, ENT_QUOTES, 'UTF-8') : '' ?></p></section>
<?php
    // Zelfde terugvalteksten als kbeProductDetails() in js/cart-shared.js
    $pdpInfo = static fn(string $k): string => trim((string)($row[$k] ?? ''));
    $pdpShip = $pdpInfo('shipping_info');
    if ($pdpShip === '' && !empty($row)) {
        $pdpShip = (int)$row['in_voorraad'] === 1 ? 'Dit shirt is op voorraad. Levering: 1–2 werkdagen.' : 'Dit shirt is een nabestelling. Levering: 7–12 werkdagen.';
    }
    $pdpSections = [
        'sFit' => ['Pasvorm', $pdpInfo('fit_info')],
        'sSizeAdvice' => ['Maatadvies', $pdpInfo('size_advice') ?: 'Twijfel je over je maat? De maattabel geeft per maat de lengte en het gewicht.'],
        'sMaterial' => ['Materiaal', $pdpInfo('material_info')],
        'sShipping' => ['Verzending', $pdpShip],
        'sCare' => ['Verzorging', $pdpInfo('care_instructions')],
    ];
    foreach ($pdpSections as $pdpKey => [$pdpHead, $pdpText]): ?>
    <section class="sec kit-info-detail"<?= $pdpText === '' ? ' hidden' : '' ?>><h2><?= $pdpHead ?></h2><p id="<?= $pdpKey ?>"><?= htmlspecialchars($pdpText, ENT_QUOTES, 'UTF-8') ?></p><?php if ($pdpKey === 'sSizeAdvice'): ?><p><a href="maattabel.php">Bekijk de maattabel</a> · <a href="faq.php">Levertijd en vragen</a></p><?php endif; ?></section>
<?php endforeach; ?>
  </div>

  <div class="reco">
    <h2 class="reco-h">Misschien ook leuk</h2>
    <div class="reco-strip">
      <button type="button" class="reco-arr reco-arr-prev" id="recoPrev" aria-label="Vorige producten">‹</button>
      <div class="reco-viewport" id="recoViewport">
        <div class="reco-track" id="reco"></div>
      </div>
      <button type="button" class="reco-arr reco-arr-next" id="recoNext" aria-label="Volgende producten">›</button>
    </div>
  </div>
</div>

<div class="sticky">
  <button type="button" class="cta" id="stickyAddBtn" onclick="document.getElementById('addBtn').click()">In winkelwagen</button>
  <button type="button" class="cta cta-wa" id="stickyWaBtn" onclick="openStickyWhatsApp()"><svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/></svg>WhatsApp</button>
</div>

<div class="pdp-cart-bg" id="pcbg" onclick="closePdpCart()"></div>
<aside class="pdp-cart kbe-cart" id="pcart">
  <div class="pdp-cart-head">
    <span class="pdp-cart-title" id="pcartTitle">Winkelwagen · 0</span>
    <button type="button" class="pdp-cart-close" onclick="closePdpCart()" aria-label="Sluiten">✕</button>
  </div>
  <div class="kbe-cart-scroll"><div class="pdp-cart-body" id="pcartBody"><div class="pdp-empty">Je winkelwagen is leeg.<br><button type="button" class="pdp-empty-cta" onclick="closePdpCart()">Terug naar winkelen</button></div></div><div class="kbe-cart-details" id="pdpCartDetails"><div id="pdpShipProgress"></div><div class="kbe-cart-money"><div class="pdp-total"><span>Subtotaal</span><span id="pcartTotal">€0,00</span></div><div class="pdp-discount" id="pcDiscount" style="display:none"><span id="pcDiscountLabel">Korting</span><span id="pcDiscountAmt">-€0,00</span></div><div class="pdp-total"><span>Verzending</span><span id="pcartShipping">€0,00</span></div></div><details class="kbe-cart-coupon" id="pdpCartCoupon"><summary>Kortingscode toevoegen</summary><div class="pdp-coupon">
      <div class="pdp-coupon-row">
        <input id="pcCouponInput" placeholder="Kortingscode" aria-label="Kortingscode">
        <button type="button" onclick="applyPdpCoupon()">Toepassen</button>
      </div>
      <div class="pdp-coupon-fb" id="pcCouponFb"></div>
      <button type="button" id="pcCouponRemoveBtn" class="pdp-coupon-remove" onclick="removePdpCoupon()">Korting wijzigen of verwijderen</button>
    </div></details><div class="cart-actions"><button type="button" class="cart-continue-btn" onclick="closePdpCart()">Verder winkelen</button><button type="button" class="cart-clear-btn" onclick="pdpClearCart()">Leegmaken</button></div></div></div>
  <div class="pdp-cart-foot"><div class="pdp-total cart-grand-total"><span>Totaal</span><span id="pcartGrandTotal">€0,00</span></div><button type="button" class="pdp-check" onclick="goToCart()">Verder met bestellen</button><p class="cart-checkout-note">Je betaalt daarna met een Tikkie via WhatsApp.</p></div>
</aside>

<div class="lightbox" id="lightbox" role="dialog" aria-modal="true" aria-label="Productafbeeldingen" aria-hidden="true" onclick="closeLightbox()">
  <button type="button" class="lb-arr prev" onclick="event.stopPropagation();shiftImg(-1);openLightbox()" aria-label="Vorige afbeelding">‹</button>
  <button type="button" class="lb-arr next" onclick="event.stopPropagation();shiftImg(1);openLightbox()" aria-label="Volgende afbeelding">›</button>
  <button type="button" class="close" onclick="closeLightbox();event.stopPropagation()" aria-label="Lightbox sluiten">✕</button>
  <img id="lbImg" alt="Vergrote afbeelding" onclick="event.stopPropagation()">
</div>

<dialog class="sg-dialog" id="sizeGuideDlg" aria-labelledby="sgTitle">
  <div class="sg-dialog-head">
    <h2 id="sgTitle">Maattabel</h2>
    <form method="dialog"><button class="sg-close" aria-label="Maattabel sluiten">✕</button></form>
  </div>
  <?php include __DIR__ . '/includes/sizeguide.php'; ?>
</dialog>

</main>
<?php include __DIR__ . '/includes/footer.php'; // shared 4-column footer, identical to the rest of the site ?>

<?php include __DIR__ . '/includes/checkout.php'; ?>

<script>
let CONFIG = {
  whatsapp:'<?= htmlspecialchars($pdpWaDigits, ENT_QUOTES, 'UTF-8') ?>',
  customPrintingPrice: <?= (float)$cfg['custom_printing_price'] ?>,
  freeShippingFrom: <?= (float)$cfg['free_shipping_from'] ?>,
  shippingCost: <?= (float)$cfg['shipping_cost'] ?>,
  badgeExtraPrice: <?= (float)($cfg['badge_extra_price'] ?? 3) ?>
};
</script>
<script src="<?= kits_asset('js/product-page.js') ?>"></script>
<script src="<?= kits_asset('js/checkout.js') ?>"></script>
<script src="<?= kits_asset('js/nav-search.js') ?>"></script>
</body>
</html>









