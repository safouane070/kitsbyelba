<?php
/**
 * Auto-migrate: ensure products.kits_path exists (stores created before this column).
 * Safe to call on every request; no-ops when already applied.
 */
function ensure_products_kits_path_column(PDO $pdo): void
{
    $db = $pdo->query('SELECT DATABASE()')->fetchColumn();
    if ($db === false || $db === null) {
        return;
    }
    $schema = (string)$db;

    $chk = $pdo->prepare(
        'SELECT COUNT(*) FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?'
    );
    $chk->execute([$schema, 'products', 'kits_path']);
    if ((int)$chk->fetchColumn() === 0) {
        $pdo->exec('ALTER TABLE products ADD COLUMN kits_path VARCHAR(512) DEFAULT NULL');
    }

    $idx = $pdo->prepare(
        'SELECT COUNT(*) FROM information_schema.STATISTICS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND INDEX_NAME = ?'
    );
    $idx->execute([$schema, 'products', 'uq_products_kits_path']);
    if ((int)$idx->fetchColumn() === 0) {
        try {
            $pdo->exec('ALTER TABLE products ADD UNIQUE KEY uq_products_kits_path (kits_path)');
        } catch (Throwable $e) {
            // Non-null duplicate kits_path values must be resolved before the index can be added.
        }
    }

    // Migrate: per-size stock JSON column
    $chk->execute([$schema, 'products', 'stock_sizes']);
    if ((int)$chk->fetchColumn() === 0) {
        $pdo->exec('ALTER TABLE products ADD COLUMN stock_sizes TEXT DEFAULT NULL COMMENT \'JSON per-size stock: {"XS":0,"S":5,"M":3,"L":0,"XL":8,"XXL":2}\'');
    }

    // Migrate: manual voorraad flag (snelle levering 1-2 dagen)
    $chk->execute([$schema, 'products', 'in_voorraad']);
    if ((int)$chk->fetchColumn() === 0) {
        try {
            $pdo->exec('ALTER TABLE products ADD COLUMN in_voorraad TINYINT(1) NOT NULL DEFAULT 0');
        } catch (Throwable $e) {
            // Column already exists or cannot be added
        }
    }

    // Migrate: Player-versie prijs + per-maat voorraad. Fan blijft de basis (price / stock_sizes);
    // een product biedt beide versies aan. player_price NULL = val terug op fan price.
    $chk->execute([$schema, 'products', 'player_price']);
    if ((int)$chk->fetchColumn() === 0) {
        try {
            $pdo->exec('ALTER TABLE products ADD COLUMN player_price DECIMAL(10,2) DEFAULT NULL COMMENT \'Player-versie prijs; NULL = zelfde als fan price\'');
        } catch (Throwable $e) {
            // Column already exists or cannot be added
        }
    }
    $chk->execute([$schema, 'products', 'player_stock_sizes']);
    if ((int)$chk->fetchColumn() === 0) {
        try {
            $pdo->exec('ALTER TABLE products ADD COLUMN player_stock_sizes TEXT DEFAULT NULL COMMENT \'JSON per-size player stock: {"S":5,"M":3,...}\'');
        } catch (Throwable $e) {
            // Column already exists or cannot be added
        }
    }

    // Nullable metadata: existing catalog and product IDs stay intact.
    foreach ([
        'version' => "VARCHAR(10) NOT NULL DEFAULT ''",
        'cat_cover' => 'TINYINT(1) NOT NULL DEFAULT 0',
        'kit_group' => 'VARCHAR(160) DEFAULT NULL',
        'variant_label' => 'VARCHAR(80) DEFAULT NULL',
        'print_mode' => "VARCHAR(12) NOT NULL DEFAULT 'auto'",
        'custom_print_price' => 'DECIMAL(10,2) DEFAULT NULL',
    ] as $column => $definition) {
        $chk->execute([$schema, 'products', $column]);
        if ((int)$chk->fetchColumn() === 0) $pdo->exec("ALTER TABLE products ADD COLUMN $column $definition");
    }
}
