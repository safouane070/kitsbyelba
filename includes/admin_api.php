<?php
// Admin AJAX-acties (X-Action header). Wordt alleen vanuit admin.php geladen,
// na login- en CSRF-check; draait in dezelfde scope ($pdo, $cfg, $d, $act).
if (!isset($act, $d, $pdo)) { http_response_code(403); exit; }
require_once __DIR__ . '/catalog_signals.php';
register_shutdown_function('kits_cache_expire'); // wijziging in het beheer is meteen zichtbaar in de winkel

    switch ($act) {

        case 'stats':
            // Self-healing: cancel + restock orders that were never confirmed/paid.
            // Runs here (dashboard load) so no cron is needed.
            kits_expire_stale_pending_orders($pdo, (int)($cfg['pending_order_ttl_hours'] ?? 96));
            echo json_encode([
                'orders'  => (int)$pdo->query("SELECT COUNT(*) FROM orders")->fetchColumn(),
                'revenue' => (float)$pdo->query("SELECT COALESCE(SUM(total),0) FROM orders WHERE status NOT IN ('cancelled')")->fetchColumn(),
                'pending' => (int)$pdo->query("SELECT COUNT(*) FROM orders WHERE status='pending'")->fetchColumn(),
                'paid'    => (int)$pdo->query("SELECT COUNT(*) FROM orders WHERE status='paid'")->fetchColumn(),
            ]);
            break;

        case 'orders':
            $status = $d['status'] ?? 'all';
            $sql    = "SELECT * FROM orders";
            $args   = [];
            if ($status !== 'all') { $sql .= " WHERE status=?"; $args[] = $status; }
            $sql .= " ORDER BY created_at DESC";
            $stmt = $pdo->prepare($sql); $stmt->execute($args);
            $orders = $stmt->fetchAll(PDO::FETCH_ASSOC);
            $ids = array_map(static fn($o) => (int)$o['id'], $orders);
            $byOrder = [];
            if ($ids) {
                $ph = implode(',', array_fill(0, count($ids), '?'));
                $itemsStmt = $pdo->prepare("SELECT oi.order_id, oi.product_id, oi.name, oi.size, oi.version, oi.quantity, oi.price, oi.printing_option, oi.print_name, oi.print_number, oi.print_badges, p.image AS product_image FROM order_items oi LEFT JOIN products p ON p.id=oi.product_id WHERE oi.order_id IN ($ph) ORDER BY oi.id");
                $itemsStmt->execute($ids);
                foreach ($itemsStmt->fetchAll(PDO::FETCH_ASSOC) as $item) $byOrder[(int)$item['order_id']][] = $item;
            }
            require_once __DIR__ . '/shipping_notifications.php';
            foreach ($orders as &$order) {
                $order['items'] = $byOrder[(int)$order['id']] ?? [];
                $order['shipping_email_current'] = kits_shipping_mail_is_current($order);
            }
            unset($order);
            echo json_encode($orders);
            break;

        case 'order_detail':
            $stmt = $pdo->prepare("SELECT * FROM orders WHERE id=?");
            $stmt->execute([(int)($d['id'] ?? 0)]);
            $o = $stmt->fetch();
            if (!$o) { echo 'null'; break; }
            $stmt2 = $pdo->prepare(
                'SELECT oi.id, oi.order_id, oi.product_id, oi.name, oi.size, oi.version, oi.quantity, oi.price,
                        oi.printing_option, oi.print_name, oi.print_number, oi.print_badges,
                        p.image AS product_image, p.image2 AS product_image2, p.league AS product_league
                 FROM order_items oi
                 LEFT JOIN products p ON p.id = oi.product_id
                 WHERE oi.order_id = ?'
            );
            $stmt2->execute([$o['id']]);
            $o['items'] = $stmt2->fetchAll();
            require_once __DIR__ . '/shipping_notifications.php';
            $o['shipping_email_current'] = kits_shipping_mail_is_current($o);
            echo json_encode($o);
            break;

        case 'send_order_email':
            require_once __DIR__ . '/transactional_mail.php';
            $q=$pdo->prepare('SELECT * FROM orders WHERE id=?');
            $q->execute([(int)($d['id'] ?? 0)]);$o=$q->fetch(PDO::FETCH_ASSOC);
            if (!$o || !in_array($o['status'], ['confirmed','paid','shipped','delivered'], true)) {
                echo json_encode(['ok'=>false,'error'=>'Bevestig de bestelling of registreer eerst de betaling.']);break;
            }
            $q=$pdo->prepare('SELECT oi.*, p.image, p.image2, p.image3 FROM order_items oi LEFT JOIN products p ON p.id=oi.product_id WHERE oi.order_id=?');
            $q->execute([$o['id']]);$items=$q->fetchAll(PDO::FETCH_ASSOC);
            $params=kits_order_mail_params($cfg,$o['order_id'],array_merge($o,['name'=>$o['customer_name']]),$items,(float)($o['discount'] ?? 0),(float)$o['shipping'],(float)$o['total'],(string)($o['coupon_code'] ?? ''));
            $error=kits_send_mail($cfg,$params,$o['status']==='confirmed'?'confirmed':'paid');
            echo json_encode(['ok'=>$error===null,'error'=>$error]);
            break;

        case 'update_status':
            $allowed = ['pending','confirmed','paid','shipped','delivered','cancelled'];
            $s  = $d['status'] ?? '';
            $id = (int)($d['id'] ?? 0);
            if (!in_array($s, $allowed) || !$id) { echo json_encode(['ok'=>false]); break; }

            $owns = !$pdo->inTransaction();
            if ($owns) $pdo->beginTransaction();
            try {
                $prev = $pdo->prepare('SELECT status FROM orders WHERE id=? FOR UPDATE');
                $prev->execute([$id]);
                $prevStatus = $prev->fetchColumn();
                if (!$prevStatus) throw new InvalidArgumentException('Bestelling niet gevonden.');
                // Released stock may have been sold. A new order must reserve it again.
                if ($prevStatus === 'cancelled' && $s !== 'cancelled') {
                    throw new InvalidArgumentException('Een geannuleerde bestelling kan niet worden heropend. Maak een nieuwe bestelling zodat de voorraad opnieuw wordt gecontroleerd.');
                }
                if ($s === 'cancelled' && $prevStatus !== 'cancelled') kits_restock_order_items($pdo, $id);
                $pdo->prepare('UPDATE orders SET status=? WHERE id=?')->execute([$s, $id]);
                if ($owns) $pdo->commit();
                echo json_encode(['ok' => true]);
            } catch (Throwable $e) {
                if ($owns && $pdo->inTransaction()) $pdo->rollBack();
                echo json_encode(['ok' => false, 'error' => $e instanceof InvalidArgumentException ? $e->getMessage() : 'Status kon niet worden opgeslagen.']);
            }
            break;

        case 'low_stock':
            $all = $pdo->query("SELECT id, name, league, stock, stock_sizes FROM products WHERE active=1 AND in_voorraad=1 ORDER BY stock ASC, name ASC")->fetchAll(PDO::FETCH_ASSOC);
            $rows = [];
            foreach ($all as $r) {
                $total = (int)$r['stock'];
                $ss = !empty($r['stock_sizes']) ? json_decode((string)$r['stock_sizes'], true) : null;
                // A zero in an unused size is not an urgent stock warning.
                $positive = is_array($ss) ? array_filter($ss, static fn($q) => (int)$q > 0) : [];
                $total = is_array($ss) ? array_sum(array_map(static fn($q) => max(0, (int)$q), $ss)) : max(0, $total);
                if ($total > 5) continue;
                $worst = $positive ? min(array_map('intval', $positive)) : 0;
                $hint = '';
                $rows[] = [
                    'id'         => (int)$r['id'],
                    'name'       => $r['name'],
                    'league'     => $r['league'],
                    'stock'      => $total,
                    'worst'      => $worst,
                    'size_hint'  => $hint !== '' ? $hint : null,
                    'stock_sizes'=> $ss ?: (object)[],
                ];
            }
            usort($rows, static function ($a, $b) {
                return [$a['worst'], $a['stock'], $a['name']] <=> [$b['worst'], $b['stock'], $b['name']];
            });
            echo json_encode($rows);
            break;

        case 'products':
            require_once __DIR__ . '/product_options.php';
            $rows = $pdo->query("SELECT * FROM products ORDER BY sort_order, id")->fetchAll();
            foreach ($rows as &$r) { $r['id']=(int)$r['id']; $r['price']=(float)$r['price']; $r['stock_token']=kits_product_stock_token($r); }
            echo json_encode($rows);
            break;

        case 'save_product':
            require_once __DIR__ . '/product_options.php';
            $existingOptions = [];
            if (!empty($d['id'])) {
                $optionsStmt = $pdo->prepare('SELECT kit_group, variant_label, print_mode, custom_print_price FROM products WHERE id=?');
                $optionsStmt->execute([(int)$d['id']]);
                $existingOptions = $optionsStmt->fetch(PDO::FETCH_ASSOC) ?: [];
            }
            try { $optionFields = kits_product_option_fields(array_replace($existingOptions, $d)); }
            catch (InvalidArgumentException $e) { http_response_code(400); echo json_encode(['ok'=>false, 'error'=>$e->getMessage()]); break; }
            if (!is_numeric($d['price'] ?? null) || !is_finite((float)$d['price']) || (float)$d['price'] <= 0) {
                http_response_code(400); echo json_encode(['ok'=>false, 'error'=>'Vul een prijs groter dan nul in.']); break;
            }
            // Zelfde maten als api/stock_notify.php + productpagina (anders geen nabestel-match)
            $validSizes = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', '3XL', '4XL', '16', '18', '20', '22', '24', '26', '28'];
            $sizesInput = $d['stock_sizes'] ?? null;
            $stockSizesJson = null;
            $totalStock = max(0, (int)($d['stock'] ?? 0));
            $restockedSizes = [];
            $oldSizes = [];
            $oldPlayerSizes = [];
            if (!empty($d['id']) && is_array($sizesInput)) {
                $oldStmt = $pdo->prepare('SELECT stock_sizes, player_stock_sizes FROM products WHERE id=?');
                $oldStmt->execute([(int)$d['id']]);
                $oldRow = $oldStmt->fetch(PDO::FETCH_ASSOC);
                $oldSizes = !empty($oldRow['stock_sizes']) ? json_decode((string)$oldRow['stock_sizes'], true) : [];
                $oldPlayerSizes = json_decode((string)($oldRow['player_stock_sizes'] ?? ''), true) ?: [];
                if (!is_array($oldSizes)) {
                    $oldSizes = [];
                }
            }
            if (is_array($sizesInput)) {
                $verIn = in_array($d['version'] ?? '', ['fan', 'player'], true) ? $d['version'] : '';
                $cleaned = [];
                $sum = 0;
                foreach ($validSizes as $sz) {
                    $qty = max(0, (int)($sizesInput[$sz] ?? 0));
                    if ($verIn === 'player' && in_array($sz, ['2XL', '3XL', '4XL'], true)) {
                        $qty = 0;
                    }
                    if (ctype_digit((string)$sz) && $qty === 0 && !array_key_exists($sz, $oldSizes)) continue;
                    $cleaned[$sz] = $qty;
                    $sum += $qty;
                    $oldQ = (int)($oldSizes[$sz] ?? 0);
                    if ($qty > 0 && $oldQ === 0) {
                        $restockedSizes[] = $sz;
                    }
                }
                $stockSizesJson = json_encode($cleaned);
                $totalStock = $sum; // total derived from sizes
            }
            // Player-versie: aparte prijs (nullable) + per-maat voorraad (alleen XS..XXL)
            $playerPrice = null;
            if (isset($d['player_price']) && trim((string)$d['player_price']) !== '') {
                $playerPrice = max(0.0, (float)$d['player_price']);
            }
            $playerStockJson = null;
            if (isset($d['player_stock_sizes']) && is_array($d['player_stock_sizes'])) {
                $pClean = [];
                foreach (['XS', 'S', 'M', 'L', 'XL', 'XXL', '16', '18', '20', '22', '24', '26', '28'] as $sz) {
                    $pClean[$sz] = max(0, (int)($d['player_stock_sizes'][$sz] ?? 0));
                    if (ctype_digit((string)$sz) && $pClean[$sz] === 0 && !array_key_exists($sz, $oldPlayerSizes)) unset($pClean[$sz]);
                }
                $playerStockJson = json_encode($pClean);
            }
            $f = [
                'name'       => trim($d['name'] ?? ''),
                'version'    => in_array($d['version'] ?? '', ['fan', 'player']) ? $d['version'] : '',
                'league'     => trim($d['league'] ?? ''),
                'cat'        => trim($d['cat'] ?? ''),
                'emoji'      => trim($d['emoji'] ?? '👕'),
                'description'=> trim($d['description'] ?? '') ?: null,
                'fit_info'   => trim($d['fit_info'] ?? '') ?: null,
                'size_advice'=> trim($d['size_advice'] ?? '') ?: null,
                'material_info' => trim($d['material_info'] ?? '') ?: null,
                'shipping_info' => trim($d['shipping_info'] ?? '') ?: null,
                'returns_info' => trim($d['returns_info'] ?? '') ?: null,
                'personalization_policy' => trim($d['personalization_policy'] ?? '') ?: null,
                'care_instructions' => trim($d['care_instructions'] ?? '') ?: null,
                'image_order' => preg_match('/^[1-3](,[1-3]){2}$/', trim($d['image_order'] ?? '1,2,3')) ? trim($d['image_order']) : '1,2,3',
                'price'      => (float)($d['price'] ?? 0),
                'badge'      => in_array($d['badge']??'', ['new','hot']) ? $d['badge'] : '',
                'cat_cover'  => (int)(!empty($d['cat_cover'])),
                'active'      => (int)($d['active'] ?? 1),
                'sort_order'  => (int)($d['sort'] ?? 0),
                'stock'       => $totalStock,
                'stock_sizes' => $stockSizesJson,
                'player_price' => $playerPrice,
                'player_stock_sizes' => $playerStockJson,
                'in_voorraad' => (int)(!empty($d['in_voorraad'])),
            ];
            $f = array_merge($f, $optionFields);
            if ($f['print_mode'] === 'fixed' && mb_stripos($f['name'], $f['variant_label']) === false) {
                $suffix = ' ' . $f['variant_label'];
                $f['name'] = mb_substr($f['name'], 0, 160 - mb_strlen($suffix)) . $suffix;
            }
            // Images: set only if the key is present in request.
            // This prevents overwriting on partial edits, while still allowing explicit removal.
            if (array_key_exists('image', $d)) {
                $f['image'] = $d['image'] ?: null;
            }
            if (array_key_exists('image2', $d)) {
                $f['image2'] = $d['image2'] ?: null;
            }
            if (array_key_exists('image3', $d)) {
                $f['image3'] = $d['image3'] ?: null;
            }
            if (!empty($d['id'])) {
                $sets = implode(',', array_map(fn($k) => "$k=?", array_keys($f)));
                $token = (string)($d['stock_token'] ?? '');
                if (!preg_match('/^[a-f0-9]{32}$/', $token)) {
                    http_response_code(409); echo json_encode(['ok'=>false,'error'=>'Open het product opnieuw om de actuele voorraad te laden.']); break;
                }
                $stmt = $pdo->prepare("UPDATE products SET $sets WHERE id=? AND MD5(CONCAT(COALESCE(stock_sizes,''),'|',COALESCE(player_stock_sizes,''),'|',stock))=?");
                $stmt->execute([...array_values($f), (int)$d['id'], $token]);
                if ($stmt->rowCount() === 0) {
                    $check = $pdo->prepare('SELECT stock_sizes, player_stock_sizes, stock FROM products WHERE id=?');
                    $check->execute([(int)$d['id']]); $latest = $check->fetch(PDO::FETCH_ASSOC);
                    if (!$latest || !hash_equals($token, kits_product_stock_token($latest))) {
                        http_response_code(409); echo json_encode(['ok'=>false,'error'=>'De voorraad is intussen gewijzigd. Open het product opnieuw; je wijzigingen zijn niet opgeslagen.']); break;
                    }
                }
                $out = ['ok' => true, 'id' => (int)$d['id']];
                if ($restockedSizes !== []) {
                    $out['restocked_sizes'] = $restockedSizes;
                    $re = kits_mail_try_restock($pdo, $cfg, (int)$d['id'], $restockedSizes);
                    $out['restock_mail'] = $re;
                }
                echo json_encode($out);
            } else {
                $cols = implode(',', array_keys($f));
                $phs  = implode(',', array_fill(0, count($f), '?'));
                $stmt = $pdo->prepare("INSERT INTO products ($cols) VALUES ($phs)");
                $stmt->execute(array_values($f));
                echo json_encode(['ok'=>true, 'id'=>(int)$pdo->lastInsertId()]);
            }
            break;

        case 'duplicate_product':
            $id = (int)($d['id'] ?? 0);
            if (!$id) {
                echo json_encode(['ok' => false]);
                break;
            }
            $src = $pdo->prepare('SELECT * FROM products WHERE id=?');
            $src->execute([$id]);
            $p = $src->fetch(PDO::FETCH_ASSOC);
            if (!$p) {
                echo json_encode(['ok' => false]);
                break;
            }
            $newName = trim((string)$p['name']) . ' (kopie)';
            if (mb_strlen($newName) > 160) {
                $newName = mb_substr($newName, 0, 157) . '…';
            }
            $sort = (int)$p['sort_order'] + 1;
            $ins = $pdo->prepare(
                'INSERT INTO products (name, version, league, cat, emoji, description, fit_info, size_advice, material_info, shipping_info, returns_info, personalization_policy, care_instructions, image_order, stock, price, badge, image, image2, image3, active, sort_order, stock_sizes, player_price, player_stock_sizes, kits_path)
                 VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,NULL)'
            );
            $ins->execute([
                $newName,
                $p['version'],
                $p['league'],
                $p['cat'],
                $p['emoji'],
                $p['description'],
                $p['fit_info'],
                $p['size_advice'],
                $p['material_info'],
                $p['shipping_info'],
                $p['returns_info'],
                $p['personalization_policy'],
                $p['care_instructions'],
                $p['image_order'],
                $p['stock'],
                $p['price'],
                $p['badge'],
                $p['image'],
                $p['image2'],
                $p['image3'],
                $p['active'],
                $sort,
                $p['stock_sizes'],
                $p['player_price'],
                $p['player_stock_sizes'],
            ]);
            $newId = (int)$pdo->lastInsertId();
            $pdo->prepare('UPDATE products SET kit_group=?, variant_label=?, print_mode=?, custom_print_price=?, active=0, in_voorraad=0, stock=0, stock_sizes=?, player_stock_sizes=? WHERE id=?')->execute([
                $p['kit_group'] ?? null, $p['variant_label'] ?? null, $p['print_mode'] ?? 'auto', $p['custom_print_price'] ?? null, '{}', '{}', $newId
            ]);
            echo json_encode(['ok' => true, 'id' => $newId]);
            break;

        case 'set_cat_cover':
            $pid      = (int)($d['product_id'] ?? 0);
            $clearIds = array_map('intval', (array)($d['clear_ids'] ?? []));
            // Clear cover flag for all products of this type (sent from frontend)
            if ($clearIds) {
                $ph = implode(',', array_fill(0, count($clearIds), '?'));
                $pdo->prepare("UPDATE products SET cat_cover=0 WHERE id IN ($ph)")->execute($clearIds);
            }
            if ($pid > 0) {
                $pdo->prepare("UPDATE products SET cat_cover=1 WHERE id=?")->execute([$pid]);
            }
            echo json_encode(['ok' => true]);
            break;

        case 'save_tracking':
            require_once __DIR__ . '/shipping_notifications.php';
            try {
                echo json_encode(kits_save_tracking_and_notify($pdo,$cfg,(int)($d['id'] ?? 0),(string)($d['tracking_number'] ?? '')));
            } catch (InvalidArgumentException $e) {
                http_response_code(400); echo json_encode(['ok'=>false,'error'=>$e->getMessage()]);
            } catch (Throwable $e) {
                http_response_code(500); echo json_encode(['ok'=>false,'error'=>'Track & trace kon niet worden opgeslagen. Probeer opnieuw.']);
            }
            break;

        case 'quick_restock':
            require_once __DIR__ . '/product_options.php';
            $id    = (int)($d['id'] ?? 0);
            $sizes = $d['stock_sizes'] ?? null;
            if (!$id || !is_array($sizes)) { echo json_encode(['ok'=>false]); break; }
            // Get old stock to detect which sizes went from 0 → stocked
            $old = $pdo->prepare('SELECT stock_sizes, player_stock_sizes, stock, version FROM products WHERE id=?');
            $old->execute([$id]);
            $oldRow = $old->fetch(PDO::FETCH_ASSOC);
            $token = (string)($d['stock_token'] ?? '');
            if (!$oldRow || !hash_equals(kits_product_stock_token($oldRow), $token)) {
                http_response_code(409); echo json_encode(['ok'=>false,'error'=>'Voorraad gewijzigd. Vernieuw de productenlijst en open opnieuw.']); break;
            }
            $oldSizes = !empty($oldRow['stock_sizes']) ? json_decode($oldRow['stock_sizes'], true) : [];
            $isPlayerQr = (($oldRow['version'] ?? '') === 'player');
            $validSizes = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', '3XL', '4XL', '16', '18', '20', '22', '24', '26', '28'];
            $cleaned = []; $total = 0; $restocked = [];
            foreach ($validSizes as $sz) {
                $qty = max(0,(int)($sizes[$sz] ?? 0));
                if ($isPlayerQr && in_array($sz, ['2XL', '3XL', '4XL'], true)) {
                    $qty = 0;
                }
                if (ctype_digit((string)$sz) && $qty === 0 && !array_key_exists($sz, $oldSizes)) continue;
                $cleaned[$sz] = $qty; $total += $qty;
                if ($qty > 0 && (int)($oldSizes[$sz] ?? 0) === 0) {
                    $restocked[] = $sz; // this size just came back in stock
                }
            }
            $update = $pdo->prepare("UPDATE products SET stock_sizes=?, stock=? WHERE id=? AND MD5(CONCAT(COALESCE(stock_sizes,''),'|',COALESCE(player_stock_sizes,''),'|',stock))=?");
            $update->execute([json_encode($cleaned), $total, $id, $token]);
            if ($update->rowCount() === 0) {
                $check = $pdo->prepare('SELECT stock_sizes,player_stock_sizes,stock FROM products WHERE id=?');
                $check->execute([$id]); $latest = $check->fetch(PDO::FETCH_ASSOC);
                if (!$latest || !hash_equals($token, kits_product_stock_token($latest))) {
                    http_response_code(409); echo json_encode(['ok'=>false,'error'=>'Voorraad gewijzigd. Vernieuw de productenlijst en open opnieuw.']); break;
                }
            }
            $qr = ['ok' => true, 'stock' => $total, 'restocked_sizes' => $restocked];
            if ($restocked !== []) {
                $qr['restock_mail'] = kits_mail_try_restock($pdo, $cfg, $id, $restocked);
            }
            echo json_encode($qr);
            break;

        case 'toggle_voorraad':
            $id  = (int)($d['id'] ?? 0);
            $val = (int)(!empty($d['in_voorraad']));
            if (!$id) { echo json_encode(['ok'=>false]); break; }
            $pdo->prepare('UPDATE products SET in_voorraad=? WHERE id=?')->execute([$val, $id]);
            echo json_encode(['ok'=>true,'in_voorraad'=>$val]);
            break;

        case 'save_order_note':
            $id = (int)($d['id'] ?? 0);
            if (!$id) {
                echo json_encode(['ok' => false]);
                break;
            }
            $note = isset($d['admin_note']) ? (string)$d['admin_note'] : '';
            if (mb_strlen($note) > 20000) {
                $note = mb_substr($note, 0, 20000);
            }
            $pdo->prepare('UPDATE orders SET admin_note=? WHERE id=?')->execute([$note === '' ? null : $note, $id]);
            echo json_encode(['ok' => true]);
            break;

        case 'delete_product':
            $id = (int)($d['id'] ?? 0);
            // Copies and order history may share these images; retain the files.
            $pdo->prepare("DELETE FROM products WHERE id=?")->execute([$id]);
            echo json_encode(['ok' => true]);
            break;

        case 'coupons':
            // Ensure table exists
            $pdo->exec("CREATE TABLE IF NOT EXISTS coupons (
                id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
                code       VARCHAR(50)  NOT NULL UNIQUE,
                type       ENUM('percent','fixed') NOT NULL DEFAULT 'percent',
                value      DECIMAL(10,2) NOT NULL DEFAULT 10.00,
                active     TINYINT(1)   NOT NULL DEFAULT 1,
                uses_count INT UNSIGNED NOT NULL DEFAULT 0,
                created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
            $rows = $pdo->query("SELECT * FROM coupons ORDER BY created_at DESC")->fetchAll();
            echo json_encode($rows);
            break;

        case 'save_coupon':
            $code   = strtoupper(trim($d['code'] ?? ''));
            $type   = in_array($d['type'] ?? '', ['percent','fixed']) ? $d['type'] : 'percent';
            $value  = max(0.01, min(100, (float)($d['value'] ?? 10)));
            $active = (int)(!empty($d['active']));
            if (mb_strlen($code) < 3 || mb_strlen($code) > 50) {
                echo json_encode(['ok' => false, 'error' => 'Code: 3–50 tekens']);
                break;
            }
            if (!preg_match('/^[A-Z0-9_-]+$/', $code)) {
                echo json_encode(['ok' => false, 'error' => 'Code: alleen letters, cijfers, _ en -']);
                break;
            }
            if (!empty($d['id'])) {
                $pdo->prepare("UPDATE coupons SET code=?,type=?,value=?,active=? WHERE id=?")
                    ->execute([$code, $type, $value, $active, (int)$d['id']]);
                echo json_encode(['ok' => true]);
            } else {
                try {
                    $pdo->prepare("INSERT INTO coupons (code,type,value,active) VALUES (?,?,?,?)")
                        ->execute([$code, $type, $value, $active]);
                    echo json_encode(['ok' => true, 'id' => (int)$pdo->lastInsertId()]);
                } catch (PDOException $ex) {
                    echo json_encode(['ok' => false, 'error' => 'Code bestaat al']);
                }
            }
            break;

        case 'delete_coupon':
            $id = (int)($d['id'] ?? 0);
            if ($id) $pdo->prepare("DELETE FROM coupons WHERE id=?")->execute([$id]);
            echo json_encode(['ok' => true]);
            break;

        case 'site_settings':
            require_once dirname(__DIR__) . '/includes/site_settings.php';
            echo json_encode(kits_load_site_settings($pdo));
            break;

        case 'save_site_settings':
            require_once dirname(__DIR__) . '/includes/site_settings.php';
            $defaults = kits_site_settings_defaults();
            $up = $pdo->prepare('INSERT INTO site_settings (`key`, `value`) VALUES (?, ?) ON DUPLICATE KEY UPDATE `value` = VALUES(`value`)');
            $set = static function (string $key, string $val) use ($up, $defaults): void {
                $v = trim($val);
                if ($v === '') {
                    $v = $defaults[$key] ?? '';
                }
                $up->execute([$key, $v]);
            };
            $set('promo_banner', kits_sanitize_promo_html(trim((string)($d['promo_banner'] ?? ''))));
            $set('promo_faq_answer', kits_sanitize_promo_html(trim((string)($d['promo_faq_answer'] ?? ''))));
            echo json_encode(['ok' => true]);
            break;

        default:
            echo json_encode(['error' => 'Onbekende actie']);
    }
