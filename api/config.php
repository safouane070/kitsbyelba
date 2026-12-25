<?php
header('Content-Type: application/json');

$cfg = require __DIR__ . '/../config.php';
require_once __DIR__ . '/../includes/cors.php';
kits_emit_cors_headers($cfg, false);

$promoDefaults = [
    'promoBanner'     => '10% KORTING — code <strong>KITSBYELBA</strong>',
    'promoFaqAnswer'  => 'Ja! Gebruik code <strong>KITSBYELBA</strong> bij het afrekenen voor <strong>10% korting</strong> op je bestelling.',
];
try {
    require_once __DIR__ . '/../includes/catalog_signals.php';
    $s = kits_cached_settings($cfg);
    $promoDefaults = [
        'promoBanner'     => $s['promo_banner'],
        'promoFaqAnswer'  => $s['promo_faq_answer'],
    ];
} catch (Throwable $e) {
    // DB unavailable — fall back to built-in defaults above
}

// Only expose what the frontend needs (never expose db credentials or admin email)
echo json_encode(array_merge([
    'whatsapp'        => $cfg['whatsapp'],
    'season'          => $cfg['season'],
    'freeShippingFrom'=> (float)$cfg['free_shipping_from'],
    'shippingCost'    => (float)$cfg['shipping_cost'],
    'customPrintingPrice' => (float)$cfg['custom_printing_price'],
    'badgeExtraPrice'     => (float)($cfg['badge_extra_price'] ?? 3),
    'publicSiteUrl'   => rtrim((string)($cfg['public_site_url'] ?? ''), '/'),
], $promoDefaults));
