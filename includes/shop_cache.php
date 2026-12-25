<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/site_settings.php';
require_once __DIR__ . '/catalog_signals.php';

/**
 * Kort onthouden van gegevens die elke bezoeker opvraagt, zodat de weinige databaseverbindingen
 * van de hosting vrij blijven voor bestellingen. Map is niet via het web bereikbaar (.htaccess).
 */
const KITS_CACHE_DIR = __DIR__ . '/cache';
const KITS_CACHE_TTL = 30;        // seconden
const KITS_CACHE_MAX_STALE = 3600; // zo oud mag het zijn als de database even weg is

/** Verbinden met een paar korte pogingen: een volle database is meestal na een fractie van een seconde weer vrij. */
function kits_pdo_retry(array $cfg, int $tries = 5): PDO
{
    for ($i = 1; ; $i++) {
        try {
            return kits_pdo($cfg);
        } catch (PDOException $e) {
            if ($i >= $tries) throw $e;
            usleep(random_int(100, 300) * 1000);
        }
    }
}

/** Waarde uit de cache, of vers via $load. Eén verzoek ververst; de rest krijgt zolang de vorige versie. */
function kits_cached(string $key, callable $load, string $dir = KITS_CACHE_DIR): mixed
{
    $file = $dir . '/' . $key . '.json';
    $read = static function (int $maxAge) use ($file): mixed {
        clearstatcache(true, $file);
        $age = is_file($file) ? time() - (int)filemtime($file) : -1;
        return $age >= 0 && $age < $maxAge ? json_decode((string)file_get_contents($file), true) : null;
    };
    $hit = $read(KITS_CACHE_TTL);
    if ($hit !== null) return $hit;

    if (!is_dir($dir)) @mkdir($dir, 0700, true);
    $stale = $read(KITS_CACHE_MAX_STALE);
    $lock = @fopen($file . '.lock', 'c');
    if ($lock && !flock($lock, $stale === null ? LOCK_EX : LOCK_EX | LOCK_NB)) return $stale;
    try {
        $hit = $read(KITS_CACHE_TTL); // intussen door een ander verzoek ververst
        if ($hit !== null) return $hit;
        $value = $load();
        $tmp = $file . '.' . getmypid();
        if (@file_put_contents($tmp, json_encode($value, JSON_THROW_ON_ERROR)) !== false && !@rename($tmp, $file)) @unlink($tmp);
        return $value;
    } catch (Throwable $e) {
        error_log('[cache ' . $key . '] ' . $e->getMessage());
        if ($stale !== null) return $stale;
        throw $e;
    } finally {
        if ($lock) fclose($lock);
    }
}

/** Na een wijziging in het beheer: volgende bezoeker krijgt verse gegevens (oude versie blijft als reserve). */
function kits_cache_expire(string $dir = KITS_CACHE_DIR): void
{
    foreach (glob($dir . '/*.json') ?: [] as $f) @touch($f, time() - KITS_CACHE_TTL - 1);
}

/** @return array<string,string> */
function kits_cached_settings(array $cfg): array
{
    return kits_cached('settings', static fn() => kits_load_site_settings(kits_pdo_retry($cfg)));
}

/** Alle actieve producten met alle velden, zoals api/products.php ze uitlevert. @return list<array<string,mixed>> */
function kits_cached_products(array $cfg): array
{
    return kits_cached('products', static function () use ($cfg): array {
        $pdo = kits_pdo_retry($cfg);
        $sql = 'SELECT id, name, kit_group, variant_label, print_mode, custom_print_price, version, league, cat, emoji, price, player_price, badge, cat_cover, image, image2, image3, image_order, stock, stock_sizes, player_stock_sizes, in_voorraad,
                       kits_path, description, fit_info, size_advice, material_info, shipping_info, returns_info, personalization_policy, care_instructions
                  FROM products WHERE active = 1 ORDER BY sort_order, id';
        try {
            $rows = $pdo->query($sql)->fetchAll(PDO::FETCH_ASSOC);
        } catch (PDOException $e) {
            // Schema-controle kost ~8 information_schema-queries: alleen draaien als er echt een kolom mist.
            if ($e->getCode() !== '42S22') throw $e;
            require_once __DIR__ . '/../api/schema_products.php';
            ensure_products_kits_path_column($pdo);
            $rows = $pdo->query($sql)->fetchAll(PDO::FETCH_ASSOC);
        }
        // Cast types so JS receives numbers, not strings
        foreach ($rows as &$r) {
            $r['id']          = (int)$r['id'];
            $r['image_order'] = kits_photo_order($r);
            $r['price']       = (float)$r['price'];
            $r['stock']       = (int)$r['stock'];
            $r['cat_cover']   = (int)$r['cat_cover'];
            $r['in_voorraad'] = (int)$r['in_voorraad'];
            // null = geen maten ingesteld
            $r['stock_sizes'] = $r['stock_sizes'] ? json_decode($r['stock_sizes'], true) : null;
            // Player-versie: prijs (null = zelfde als fan) + per-maat voorraad
            $r['player_price'] = $r['player_price'] !== null ? (float)$r['player_price'] : null;
            $r['player_stock_sizes'] = !empty($r['player_stock_sizes']) ? json_decode((string)$r['player_stock_sizes'], true) : null;
        }
        unset($r);
        // "Populair" volgt de echte verkoop, niet een handmatig vinkje (dat stond op bijna alles).
        return array_values(kits_apply_popular_badges($rows, kits_popular_product_ids($pdo)));
    });
}
