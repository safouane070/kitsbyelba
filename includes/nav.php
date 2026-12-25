<?php
/**
 * Shared top nav + league mega-menu — SINGLE source of truth.
 * Included by index.html, shop.html, product.php, account.php (and, via
 * shop.html, every category page). Edit here → changes on every page.
 *
 * Set these before including (all optional):
 *   $navActive      string  active item: '' | shirts|sets|hemdsetjes|retro|kids|voorraad|wishlist|account
 *   $navHomePrefix  string  '' on the homepage (local #anchors, logo -> '#');
 *                           'index.html' everywhere else. Default 'index.html'.
 *   $navSearch      bool    render the search button (page must also have the
 *                           search modal markup + JS). Default false.
 *   $navCartOnclick string  cart-button onclick. Default 'openCart()'.
 *   $navCartNumId   string  id of the cart-count span. Default 'cartN'.
 *   $navClass       string  extra class on <nav> (e.g. 'site-nav'). Default ''.
 */
$__hp        = isset($navHomePrefix) ? (string)$navHomePrefix : 'index.html';
$__active    = isset($navActive) ? (string)$navActive : '';
$__logoHref  = $__hp === '' ? 'index.html' : $__hp;     // logo -> home (nooit een dode '#'-link)
$__cartClick = isset($navCartOnclick) ? (string)$navCartOnclick : 'openCart()';
$__cartNum   = isset($navCartNumId) ? (string)$navCartNumId : 'cartN';
// Default naar 'site-nav' zodat de responsive nav-regels (mobiele hamburger in
// responsive-global.css: .site-nav .ham/.nav-links) OVERAL werken — ook op pagina's die
// vergeten $navClass te zetten (was de bug op product.php: geen hamburger op mobiel).
$__navClass  = (isset($navClass) && trim((string)$navClass) !== '') ? trim((string)$navClass) : 'site-nav';
$__showSearch = !empty($navSearch);
$__esc = static fn($s) => htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');

$__cats = [
  'shirts'     => 'Shirts',
  'sets'       => 'Sets',
  'hemdsetjes' => 'Hemdsetjes',
  'retro'      => 'Retro',
  'kids'       => 'Kids',
];
$__leagues = [
  'laliga'     => 'La Liga',
  'premier'    => 'Premier League',
  'bundesliga' => 'Bundesliga',
  'seriea'     => 'Serie A',
  'eredivisie' => 'Eredivisie',
  'ligue1'     => 'Ligue 1',
  'national'   => 'Landen',
  'overig'     => 'Overig',
];
?>
<!-- Skip-link: eerste tabstop, springt naar de hoofdinhoud (#main hieronder). -->
<a class="skip-link" href="#main">Direct naar de inhoud</a>
<!-- NAV (via includes/nav.php) -->
<nav<?= $__navClass !== '' ? ' class="' . $__esc($__navClass) . '"' : '' ?>>
  <div class="nav-top">
    <input type="checkbox" id="kbeNavToggle" class="kbe-nav-toggle-input" autocomplete="off" tabindex="-1" aria-hidden="true">
    <a class="logo" href="<?= $__esc($__logoHref) ?>">
      <picture><source srcset="images/logo-nav.webp" type="image/webp"><img class="logo-img" src="images/logo-nav.png" alt="KitsByElbaa logo" width="183" height="160" decoding="async"></picture>
      <span class="logo-text">KitsByElbaa</span>
    </a>
    <ul class="nav-links" id="navLinks">
<?php foreach ($__cats as $__slug => $__label): ?>
      <li class="has-mega"><a class="top-link<?= $__active === $__slug ? ' active' : '' ?>" href="<?= $__slug ?>" id="navType-<?= $__slug ?>"><?= $__label ?></a>
        <div class="nav-mega">
          <?php foreach ($__leagues as $__lslug => $__llabel): ?><a href="<?= $__slug ?>?league=<?= $__lslug ?>"><?= $__llabel ?></a><?php endforeach; ?>
        </div>
      </li>
<?php endforeach; ?>
      <li><a href="voorraad" id="navType-voorraad"<?= $__active === 'voorraad' ? ' class="active"' : '' ?>>Voorraad</a></li>
      <li class="nav-wish-li"><a href="wishlist.php"<?= $__active === 'wishlist' ? ' class="active"' : '' ?>>Wishlist</a></li>
      <?php /* Uit de nav gehaald op verzoek (balk te vol): Maattabel (maattabel.php) en FAQ (faq.php)
             staan als eigen pagina in de footer; Inloggen/registreren voorlopig
             verborgen (account.php blijft gewoon bestaan, alleen geen nav-ingang). Terugzetten =
             hier weer 3 <li>-links plaatsen: maattabel.php, faq.php, account.php. */ ?>
    </ul>
    <button type="button" id="kbeMenuBackdrop" class="kbe-menu-backdrop" hidden tabindex="-1" aria-label="Menu sluiten"></button>
    <div class="nav-right">
      <button type="button" class="ham" id="ham" aria-label="Menu openen" aria-expanded="false" aria-controls="navLinks"><span></span><span></span><span></span></button>
<?php if ($__showSearch): ?>
      <button type="button" class="nav-search" onclick="openNavSearch()" aria-label="Zoeken"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.5" y2="16.5"/></svg></button>
<?php endif; ?>
      <a class="nav-search nav-wish" href="wishlist.php" aria-label="Wishlist"<?= $__active === 'wishlist' ? ' aria-current="page"' : '' ?>><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20s-7-4.35-7-10a4 4 0 0 1 7-2.65A4 4 0 0 1 19 10c0 5.65-7 10-7 10z"/></svg></a>
      <button type="button" class="nav-cart" onclick="<?= $__esc($__cartClick) ?>" aria-label="Winkelwagen" title="Winkelwagen — aantal artikelen">
        <span class="nav-cart-ico" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="8" width="15" height="13" rx="2"/><path d="M8.5 8V6.5a3.5 3.5 0 0 1 7 0V8"/></svg></span><span class="nav-cart-label">Winkelwagen</span><span class="nav-cart-num" id="<?= $__esc($__cartNum) ?>" data-n="0" title="Aantal in winkelwagen">0</span>
      </button>
    </div>
  </div>
</nav>
<!-- Doel van de skip-link: begin van de hoofdinhoud, direct na de nav. -->
<div id="main" tabindex="-1"></div>
<!-- Verbergt league-links zonder producten uit de mega-menu (voorkomt lege pagina's). -->
<?php require_once __DIR__ . '/asset.php'; ?><script src="<?= kits_asset('js/product-classify.js') ?>"></script><script src="<?= kits_asset('js/cart-shared.js') ?>"></script><script defer src="<?= kits_asset('js/nav-menu.js') ?>"></script><script defer src="<?= kits_asset('js/nav-mega.js') ?>"></script>
<?php
unset(
  $navActive, $navHomePrefix, $navSearch, $navCartOnclick, $navCartNumId, $navClass,
  $__hp, $__active, $__logoHref, $__cartClick, $__cartNum, $__navClass, $__showSearch,
  $__esc, $__cats, $__leagues, $__slug, $__label, $__lslug, $__llabel
);
?>
<script type="speculationrules">{"prefetch":[{"where":{"href_matches":["/*product.php?*","/*shirts","/*sets","/*hemdsetjes","/*retro","/*voorraad"]},"eagerness":"moderate"}]}</script>
