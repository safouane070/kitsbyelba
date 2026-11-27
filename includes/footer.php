<?php
/**
 * Shared site footer for KitsByElbaa.
 *
 * SINGLE source of truth for the 4-column dark footer — used everywhere.
 * PHP pages include it directly; index.html and shop.html also include it
 * (they run as PHP via the SetHandler rule in .htaccess), and the category
 * pages (shirts/sets/... .php) include shop.html, so this file is the ONLY
 * place the footer markup exists. Edit here and it changes on every page.
 *
 * Optional parameters (set as local variables before including):
 *   $footerHideAlleTenues (bool)  — true on shop.html-equivalent pages to hide the
 *                                   "Alle tenues" link. Default false.
 */
declare(strict_types=1);

$__kbeFooterHideAlleTenues = !empty($footerHideAlleTenues);
?>
<!-- FOOTER (via includes/footer.php) -->
<footer>
  <div class="foot-inner">
    <div class="foot-brand">
      <a class="foot-brand-heading" href="index.html"><img class="foot-emblem" src="images/logo-nav.webp" alt="" width="73" height="64" loading="lazy"><span class="foot-logo">KitsByElbaa</span></a>
      <p>Voetbalshirts van topclubs en landenteams, met jouw naam en nummer.</p>
    </div>
    <div class="foot-col"><h2>Shop</h2><?php if (!$__kbeFooterHideAlleTenues): ?><a href="shop.html">Alle tenues</a><?php endif; ?><a href="shirts">Shirts</a><a href="sets">Sets</a><a href="retro">Retro</a><a href="voorraad">Op voorraad</a></div>
    <div class="foot-col"><h2>Info</h2><a href="maattabel.php">Maattabel</a><a href="faq.php">Veelgestelde vragen</a><a href="wishlist.php">Wishlist</a></div>
    <div class="foot-col foot-contact"><h2>Contact</h2>
      <div class="foot-contact-links">
        <a href="https://wa.me/31684446255" target="_blank" rel="noopener noreferrer"><img class="foot-social-icon" src="images/icons/whatsapp.svg" width="20" height="20" alt="" loading="lazy">WhatsApp</a>
        <a href="mailto:info@kitsbyelbaa.nl"><svg class="foot-mail-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/></svg>E-mail</a>
        <a href="https://www.snapchat.com/add/kitsbyelbaa" target="_blank" rel="noopener noreferrer"><img class="foot-social-icon" src="images/icons/snapchat.svg" width="20" height="20" alt="" loading="lazy">Snapchat</a>
        <a href="https://www.tiktok.com/@kitsbyelba" target="_blank" rel="noopener noreferrer"><img class="foot-social-icon" src="images/icons/tiktok.svg" width="20" height="20" alt="" loading="lazy">TikTok</a>
      </div>
    </div>
  </div>
  <div class="foot-bottom">
    <span>&copy; 2026 KitsByElbaa</span>
    <span>Betalen via Tikkie &middot; Verzending met PostNL</span>
  </div>
</footer>
<?php
unset($__kbeFooterHideAlleTenues);
