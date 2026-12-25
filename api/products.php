<?php
declare(strict_types=1);

header('Content-Type: application/json');
header('Cache-Control: public, max-age=60, stale-while-revalidate=300');

$cfg = require __DIR__ . '/../config.php';
require_once __DIR__ . '/../includes/cors.php';
kits_emit_cors_headers($cfg, false);

$isDetail = strtolower(trim((string)($_GET['view'] ?? 'list'))) === 'detail';
// 30 s onthouden: de hosting staat maar weinig databaseverbindingen tegelijk toe.
$cacheDir  = __DIR__ . '/../includes/cache'; // eigen map, niet via het web bereikbaar; de tijdelijke map is op gedeelde hosting niet te vertrouwen
$cacheFile = $cacheDir . '/products_' . md5(__DIR__ . ($cfg['db_name'] ?? '')) . ($isDetail ? '_detail' : '_list') . '.json';
$cacheAge  = is_file($cacheFile) ? time() - (int)filemtime($cacheFile) : PHP_INT_MAX;
if ($cacheAge >= 0 && $cacheAge < 30) {
    readfile($cacheFile);
    exit;
}

try {
    $pdo = kits_pdo($cfg);
    $select = $isDetail
        ? "id, name, kit_group, variant_label, print_mode, custom_print_price, version, league, cat, emoji, price, player_price, badge, cat_cover, image, image2, image3, image_order, stock, stock_sizes, player_stock_sizes, in_voorraad,
           kits_path, description, fit_info, size_advice, material_info, shipping_info, returns_info, personalization_policy, care_instructions"
        : "id, name, kit_group, variant_label, print_mode, custom_print_price, version, league, cat, emoji, price, player_price, badge, cat_cover, image, image2, image3, image_order, stock, stock_sizes, player_stock_sizes, in_voorraad";
    $sql = "SELECT {$select} FROM products WHERE active = 1 ORDER BY sort_order, id";
    try {
        $rows = $pdo->query($sql)->fetchAll(PDO::FETCH_ASSOC);
    } catch (PDOException $e) {
        // Schema-controle kost ~8 information_schema-queries: alleen draaien als er echt een kolom mist.
        if ($e->getCode() !== '42S22') throw $e;
        require_once __DIR__ . '/schema_products.php';
        ensure_products_kits_path_column($pdo);
        $rows = $pdo->query($sql)->fetchAll(PDO::FETCH_ASSOC);
    }
    require_once __DIR__ . '/../includes/catalog_signals.php';
    // Cast types so JS receives numbers, not strings
    foreach ($rows as &$r) {
        $r['id']        = (int)$r['id'];
        $r['image_order'] = kits_photo_order($r);
        $r['price']     = (float)$r['price'];
        $r['stock']     = (int)$r['stock'];
        $r['cat_cover']   = (int)$r['cat_cover'];
        $r['in_voorraad'] = (int)$r['in_voorraad'];
        // Decode stock_sizes JSON into an object (null if not set)
        $r['stock_sizes'] = $r['stock_sizes'] ? json_decode($r['stock_sizes'], true) : null;
        // Player-versie: prijs (null = zelfde als fan) + per-maat voorraad
        $r['player_price'] = isset($r['player_price']) && $r['player_price'] !== null ? (float)$r['player_price'] : null;
        $r['player_stock_sizes'] = !empty($r['player_stock_sizes']) ? json_decode((string)$r['player_stock_sizes'], true) : null;
    }
    unset($r);
    // "Populair" volgt de echte verkoop, niet een handmatig vinkje (dat stond op bijna alles).
    $rows = kits_apply_popular_badges($rows, kits_popular_product_ids($pdo));
    $json = (string)json_encode(array_values($rows));
    if ($rows && (is_dir($cacheDir) || @mkdir($cacheDir, 0700, true))) {
        $tmp = $cacheFile . '.' . getmypid();
        if (@file_put_contents($tmp, $json) !== false) { @rename($tmp, $cacheFile); }
    }
    echo $json;
} catch (Throwable $e) {
    error_log('[products] ' . $e->getMessage());
    // Database even weg: liever een lijst van hooguit een uur oud dan een lege winkel (bestellen controleert de voorraad zelf).
    if ($cacheAge >= 0 && $cacheAge < 3600) {
        readfile($cacheFile);
        exit;
    }
    http_response_code(503);
    header('Retry-After: 120');
    echo json_encode([]);
}
