<?php
declare(strict_types=1);

header('Content-Type: application/json');
header('Cache-Control: public, max-age=60, stale-while-revalidate=300');

$cfg = require __DIR__ . '/../config.php';
require_once __DIR__ . '/../includes/cors.php';
require_once __DIR__ . '/../includes/catalog_signals.php';
kits_emit_cors_headers($cfg, false);

try {
    $rows = kits_cached_products($cfg);
    if (strtolower(trim((string)($_GET['view'] ?? 'list'))) !== 'detail') {
        $detailOnly = array_flip(['kits_path', 'description', 'fit_info', 'size_advice', 'material_info', 'shipping_info', 'returns_info', 'personalization_policy', 'care_instructions']);
        $rows = array_map(static fn(array $r): array => array_diff_key($r, $detailOnly), $rows);
    }
    echo json_encode($rows);
} catch (Throwable $e) {
    error_log('[products] ' . $e->getMessage());
    http_response_code(503);
    header('Retry-After: 120');
    echo json_encode([]);
}
