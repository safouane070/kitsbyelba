<?php
declare(strict_types=1);

/**
 * Alle shopmails (bestelling, bevestigd, betaald, verzonden, weer op voorraad):
 * HTML opbouwen in PHP en versturen via de SMTP-server van Hostinger met een
 * mailbox op het eigen domein (SPF/DKIM kloppen → geen spam-map).
 */

function kits_product_image_web_path(string $file): string
{
    $file = trim(str_replace('\\', '/', $file));
    while (stripos($file, 'uploads/products/') === 0) {
        $file = substr($file, strlen('uploads/products/'));
    }
    $file = ltrim($file, '/');
    if ($file === '' || preg_match('#^https?://#i', $file)) {
        return $file;
    }
    if (stripos($file, 'kits/') === 0) {
        return implode('/', array_map('rawurlencode', explode('/', $file)));
    }
    $prefix = 'uploads/products/';
    if (str_contains($file, '/')) {
        return $prefix . implode('/', array_map('rawurlencode', explode('/', $file)));
    }

    return $prefix . rawurlencode($file);
}

function kits_absolute_site_url(array $cfg, string $relativePath): string
{
    $base = rtrim((string)($cfg['public_site_url'] ?? ''), '/');
    $rel  = ltrim($relativePath, '/');

    return $base === '' ? '/' . $rel : $base . '/' . $rel;
}

function kits_store_product_slug(int $id, string $name): string
{
    $tail = preg_replace('/[^a-z0-9]+/', '-', strtolower($name)) ?? '';

    return $id . '-' . (trim($tail, '-') ?: 'kit');
}

/** Eerste productfoto als absolute URL (mailclients kennen geen relatieve paden). */
function kits_mail_image_url(array $cfg, array $row): string
{
    $file = (string)($row['image'] ?? '') ?: (string)($row['image2'] ?? '') ?: (string)($row['image3'] ?? '');
    $path = $file !== '' ? kits_product_image_web_path($file) : '';

    return ($path !== '' && !preg_match('#^https?://#i', $path)) ? kits_absolute_site_url($cfg, $path) : $path;
}

/**
 * Mailvelden voor een bestelling (klantmail na bestellen en admin-updates).
 *
 * @param list<array<string, mixed>> $items Orderregels (name, price, qty|quantity, size, version, printing_* …)
 */
function kits_order_mail_params(array $cfg, string $orderId, array $data, array $items, float $discount, float $shipping, float $total, string $couponApplied): array
{
    $eur = static fn(float $v): string => '€' . number_format($v, 2, ',', '.');
    $orders = [];
    foreach ($items as $i) {
        $qty = (int)($i['qty'] ?? $i['quantity'] ?? 1);
        $extra = '';
        if (strtolower(trim((string)($i['printing_option'] ?? 'none'))) === 'custom') {
            $num = trim((string)($i['print_number'] ?? ''));
            $bad = trim((string)($i['print_badges'] ?? ''));
            $extra = ' · ' . trim((string)($i['print_name'] ?? '')) . ($num !== '' ? ' #' . $num : '') . ($bad !== '' ? ' (' . $bad . ')' : '');
        }
        $ver = strtolower(trim((string)($i['version'] ?? 'fan'))) === 'player' ? 'Player' : 'Fan';
        $orders[] = [
            'name'      => (string)($i['name'] ?? '') . ' (' . $ver . ' · ' . (string)($i['size'] ?? '') . $extra . ')',
            'units'     => $qty,
            'price'     => $eur((float)($i['price'] ?? 0) * $qty),
            'image_url' => kits_mail_image_url($cfg, $i),
        ];
    }
    $street = trim((string)($data['street'] ?? ''));
    $place = trim(trim((string)($data['zip'] ?? '')) . ' ' . trim((string)($data['city'] ?? '')));
    $email = trim((string)($data['email'] ?? ''));
    $p = [
        'order_id'         => $orderId,
        'email'            => $email,
        'customer_name'    => trim((string)($data['name'] ?? '')),
        'customer_address' => trim($street . ($street !== '' && $place !== '' ? ', ' : '') . $place),
        'customer_phone'   => trim((string)($data['phone'] ?? '')),
        'customer_notes'   => trim((string)($data['notes'] ?? '')),
        'orders'           => $orders,
        'shipping'         => $shipping == 0.0 ? 'GRATIS' : $eur($shipping),
        'total'            => $eur($total),
        'discount'         => $discount > 0 ? $eur($discount) : '',
        'coupon_code'      => $couponApplied,
        'site_url'         => rtrim((string)($cfg['public_site_url'] ?? ''), '/'),
    ];
    $bcc = trim((string)($cfg['notify_bcc_email'] ?? ''));
    if ($bcc !== '' && strcasecmp($email, $bcc) !== 0) {
        $p['bcc'] = $bcc;
    }

    return $p;
}

/**
 * Weer-op-voorraad-mails. Verwijdert alleen meldingen waarvan de mail echt verstuurd is.
 *
 * @return array{attempted:bool, sent:int, failed:int}
 */
function kits_mail_try_restock(PDO $pdo, array $cfg, int $productId, array $restockedSizes): array
{
    $sizes = array_values(array_filter(array_map(static fn($s): string => trim((string)$s), $restockedSizes), static fn(string $s): bool => $s !== ''));
    if ($sizes === [] || kits_mail_config_error($cfg) !== null) {
        return ['attempted' => false, 'sent' => 0, 'failed' => 0];
    }
    $ph = implode(',', array_fill(0, count($sizes), '?'));
    $stmt = $pdo->prepare("SELECT email, size FROM stock_notifications WHERE product_id=? AND size IN ($ph)");
    $stmt->execute(array_merge([$productId], $sizes));
    $notifications = $stmt->fetchAll(PDO::FETCH_ASSOC);
    if (!$notifications) {
        return ['attempted' => true, 'sent' => 0, 'failed' => 0];
    }

    $pstmt = $pdo->prepare('SELECT id, name, image, image2, image3 FROM products WHERE id=? LIMIT 1');
    $pstmt->execute([$productId]);
    $prod = $pstmt->fetch(PDO::FETCH_ASSOC) ?: [];
    $name = (string)($prod['name'] ?? ('Product #' . $productId));
    $base = [
        'product_name'  => $name,
        'product_url'   => kits_absolute_site_url($cfg, 'product.php?slug=' . rawurlencode(kits_store_product_slug($productId, $name))),
        'product_image' => kits_mail_image_url($cfg, $prod),
        'site_url'      => rtrim((string)($cfg['public_site_url'] ?? ''), '/'),
    ];
    $delOne = $pdo->prepare('DELETE FROM stock_notifications WHERE product_id = ? AND email = ? AND size = ?');
    $sent = $failed = 0;
    foreach ($notifications as $n) {
        $to = trim((string)($n['email'] ?? ''));
        $sz = trim((string)($n['size'] ?? ''));
        $err = kits_send_mail($cfg, $base + ['email' => $to, 'size' => $sz], 'restock');
        if ($err === null) {
            $sent++;
            $delOne->execute([$productId, strtolower($to), $sz]);
        } else {
            $failed++;
            if (function_exists('kits_log')) {
                kits_log('warning', 'restock_mail_failed', ['email' => $to, 'error' => $err]);
            }
        }
    }

    return ['attempted' => true, 'sent' => $sent, 'failed' => $failed];
}

/** Onderwerp + HTML. Alle klantinvoer wordt ge-escaped; alleen http(s)-links/afbeeldingen. */
function kits_transactional_content(array $p, string $kind): array
{
    if (!in_array($kind, ['order', 'paid', 'confirmed', 'shipping', 'restock'], true)) {
        throw new InvalidArgumentException('Onbekend mailtype.');
    }
    $e = static fn($s): string => htmlspecialchars((string)$s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
    $url = static function ($s) use ($e): string {
        $s = trim((string)$s);
        return preg_match('#^https?://#i', $s) && filter_var($s, FILTER_VALIDATE_URL) ? $e($s) : '';
    };
    $site = $url($p['site_url'] ?? '') ?: 'https://kitsbyelbaa.nl';
    $id = (string)($p['order_id'] ?? '');
    $name = trim((string)($p['customer_name'] ?? ''));
    $muted = 'color:#5c574f;';
    $btn = static fn(string $href, string $label): string => '<table role="presentation" cellspacing="0" cellpadding="0" border="0"><tr><td bgcolor="#1c1a17" style="background:#1c1a17;border-radius:6px;"><a href="' . $href . '" style="display:inline-block;padding:14px 22px;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;">' . $label . '</a></td></tr></table>';

    $eyebrow = ['order' => 'Bedankt voor je bestelling', 'paid' => 'Betaling ontvangen', 'confirmed' => 'Bestelling bevestigd', 'shipping' => 'Onderweg naar jou', 'restock' => 'Weer op voorraad'][$kind];
    $subject = match ($kind) {
        'order'     => 'Bestelling ' . $id . ' ontvangen',
        'paid'      => 'Betaling ontvangen voor bestelling ' . $id,
        'confirmed' => 'Bestelling ' . $id . ' bevestigd',
        'shipping'  => 'Track & trace voor bestelling ' . $id,
        'restock'   => 'Weer op voorraad: ' . ($p['product_name'] ?? '') . ' · maat ' . ($p['size'] ?? ''),
    };
    $strip = match ($kind) {
        'order'   => 'Levering: op voorraad 1–2 werkdagen, nabestelling 7–12 werkdagen. We nemen contact met je op via WhatsApp voor de betaling (Tikkie).',
        'shipping', 'restock' => '',
        default   => 'Je ontvangt updates per mail of WhatsApp zodra er iets verandert.',
    };
    $intro = match ($kind) {
        'order'     => 'Hieronder staat je bestelling in het kort. We sturen je via WhatsApp een Tikkie om te betalen.',
        'paid'      => '<strong>Je betaling is gelukt.</strong> We maken je bestelling klaar en sturen je de track &amp; trace zodra hij onderweg is.',
        'confirmed' => '<strong>Je bestelling staat bij ons goed.</strong> We nemen contact met je op om de betaling en levering af te ronden.',
        'shipping'  => 'Je bestelling is klaargemaakt en onderweg. Met de knop hieronder volg je je pakket.',
        'restock'   => 'Goed nieuws: het tenue dat je wilde is weer beschikbaar.',
    };

    $body = '<p style="margin:0 0 8px;">Hoi' . ($name !== '' ? ' ' . $e($name) : '') . ',</p><p style="margin:0;' . $muted . '">' . $intro . '</p>';

    if ($kind === 'shipping') {
        $link = $url($p['tracking_url'] ?? '');
        if ($link === '') {
            throw new InvalidArgumentException('Trackinglink ontbreekt.');
        }
        $body .= '<div style="margin:22px 0 0;">' . $btn($link, 'Volg je pakket &rarr;') . '</div>'
            . '<p style="margin:22px 0 4px;font-size:13px;font-weight:600;' . $muted . '">Track &amp; trace</p>'
            . '<p style="margin:0 0 16px;font-size:13px;overflow-wrap:anywhere;word-break:break-all;">' . $e($p['tracking_number'] ?? '') . '</p>'
            . '<p style="margin:0;padding:14px 16px;background:#f5f3ef;border-radius:6px;font-size:13px;' . $muted . '">Nog geen bezorginformatie? Het kan even duren voordat de vervoerder de eerste scan laat zien.</p>';
    } elseif ($kind === 'restock') {
        $img = $url($p['product_image'] ?? '');
        $body .= '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:20px 0 22px;border:1px solid #e6e2db;border-radius:8px;background:#faf9f6;"><tr>'
            . ($img !== '' ? '<td width="110" valign="top" style="padding:16px;"><img src="' . $img . '" alt="" width="92" style="display:block;width:92px;max-width:100%;height:auto;border-radius:6px;"></td>' : '')
            . '<td valign="top" style="padding:16px;"><div style="font-size:17px;font-weight:700;margin:0 0 6px;">' . $e($p['product_name'] ?? '') . '</div>'
            . '<div style="font-size:14px;' . $muted . '">Maat <strong>' . $e($p['size'] ?? '') . '</strong> is weer op voorraad.</div>'
            . '<p style="font-size:13px;color:#7a746b;margin:10px 0 0;">Maten zijn vaak snel weg, dus wacht niet te lang.</p></td></tr></table>';
        $link = $url($p['product_url'] ?? '');
        if ($link !== '') {
            $body .= $btn($link, 'Bekijk het shirt');
        }
    } else {
        foreach (['customer_address' => 'Verzendadres', 'customer_phone' => 'Telefoon', 'customer_notes' => 'Jouw opmerking'] as $k => $label) {
            if (trim((string)($p[$k] ?? '')) !== '') {
                $body .= '<p style="margin:14px 0 0;font-size:13px;' . $muted . '"><strong style="color:#1c1a17;">' . $label . '</strong><br>' . $e($p[$k]) . '</p>';
            }
        }
        $body .= '<div style="margin:24px 0 0;font-size:13px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#2d5a27;border-bottom:2px solid #1c1a17;padding-bottom:8px;">Jouw artikelen</div>';
        foreach ($p['orders'] ?? [] as $i) {
            $img = $url($i['image_url'] ?? '');
            $body .= '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="border-bottom:1px solid #e8e4dc;"><tr>'
                . '<td width="84" valign="top" style="padding:14px 12px 14px 0;">' . ($img !== '' ? '<img src="' . $img . '" alt="" width="72" style="display:block;width:72px;height:auto;border-radius:4px;background:#f5f3ef;">' : '<div style="width:72px;height:72px;background:#eeeae2;border-radius:4px;"></div>') . '</td>'
                . '<td valign="top" style="padding:14px 8px;"><div style="font-weight:600;">' . $e($i['name'] ?? '') . '</div><div style="font-size:13px;color:#6b6760;margin-top:6px;">Aantal ' . $e($i['units'] ?? 1) . '</div></td>'
                . '<td valign="top" align="right" style="padding:14px 0 14px 8px;white-space:nowrap;"><strong>' . $e($i['price'] ?? '') . '</strong></td></tr></table>';
        }
        $row = static fn(string $l, string $v, string $style = ''): string => '<tr><td align="right" style="padding:6px 8px;font-size:14px;' . $style . '">' . $l . '</td><td align="right" style="padding:6px 0 6px 12px;white-space:nowrap;font-size:14px;' . $style . '">' . $v . '</td></tr>';
        $body .= '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-top:8px;">';
        if (!empty($p['discount'])) {
            $body .= $row('Korting' . (!empty($p['coupon_code']) ? ' (' . $e($p['coupon_code']) . ')' : ''), '−' . $e($p['discount']), 'color:#2d5a27;');
        }
        $body .= $row('Verzending', $e($p['shipping'] ?? ''), $muted)
            . '<tr><td align="right" style="padding:14px 8px 6px;border-top:2px solid #1c1a17;font-size:15px;"><strong>' . ($kind === 'paid' ? 'Totaal betaald' : 'Totaal') . '</strong></td>'
            . '<td align="right" style="padding:14px 0 6px 12px;border-top:2px solid #1c1a17;white-space:nowrap;font-size:16px;"><strong>' . $e($p['total'] ?? '') . '</strong></td></tr></table>';
    }
    $body .= '<p style="margin:24px 0 0;font-size:13px;' . $muted . '">Vragen? Antwoord gerust op deze mail.</p>';

    $headBg = in_array($kind, ['paid', 'confirmed'], true) ? '#2d5a27' : '#1c1a17';
    $foot = $kind === 'restock'
        ? 'Je ontvangt dit omdat je een melding wilde als dit shirt weer op voorraad is.'
        : 'Je ontvangt dit als update over je bestelling bij KitsByElbaa.';
    $html = '<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' . $e($subject) . '</title></head>'
        . '<body style="margin:0;padding:0;background:#f0efe9;">'
        . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#f0efe9;"><tr><td align="center" style="padding:24px 12px;font-family:\'Segoe UI\',Arial,sans-serif;font-size:15px;line-height:1.55;color:#1c1a17;">'
        . '<table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:8px;overflow:hidden;">'
        . '<tr><td style="background:' . $headBg . ';padding:22px 24px;"><a href="' . $site . '" style="text-decoration:none;"><img src="' . $site . '/images/logo-nav.png" alt="KitsByElbaa" width="80" style="display:block;width:80px;height:auto;border:0;"></a>'
        . '<p style="margin:14px 0 0;font-size:11px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:#d4ab38;">' . $eyebrow . '</p></td></tr>'
        . ($id !== '' ? '<tr><td style="padding:16px 24px 14px;background:#f5f3ef;border-bottom:1px solid #e8e4dc;"><div style="font-size:15px;font-weight:700;">Bestelling ' . $e($id) . '</div>' . ($strip !== '' ? '<div style="font-size:12px;line-height:1.55;margin-top:6px;' . $muted . '">' . $strip . '</div>' : '') . '</td></tr>' : '')
        . '<tr><td style="padding:24px;">' . $body . '</td></tr></table>'
        . '<p style="max-width:600px;margin:0;padding:18px 16px 28px;font-size:12px;line-height:1.6;color:#8a857b;text-align:center;">' . $foot . '<br><a href="' . $site . '" style="color:#2d5a27;">kitsbyelbaa.nl</a></p>'
        . '</td></tr></table></body></html>';

    return ['subject' => $subject . ' | KitsByElbaa', 'html' => $html];
}

function kits_mail_config_error(array $cfg): ?string
{
    if (!filter_var((string)($cfg['mail_sender_email'] ?? ''), FILTER_VALIDATE_EMAIL) || trim((string)($cfg['mail_smtp_password'] ?? '')) === '') {
        return 'Mail is nog niet ingesteld (KITS_MAIL_SENDER_EMAIL en KITS_MAIL_SMTP_PASSWORD in .env).';
    }

    return null;
}

/** Volledig MIME-bericht. Adressen zijn vooraf gevalideerd; onderwerp wordt gecodeerd → geen header-injectie. */
function kits_mail_message(string $from, string $to, string $replyTo, string $subject, string $html): string
{
    $domain = substr(strrchr($from, '@') ?: '@kitsbyelbaa.nl', 1);
    $headers = [
        'Date: ' . date(DATE_RFC2822),
        'From: KitsByElbaa <' . $from . '>',
        'To: <' . $to . '>',
        'Subject: =?UTF-8?B?' . base64_encode($subject) . '?=',
        'Message-ID: <' . bin2hex(random_bytes(12)) . '@' . $domain . '>',
        'MIME-Version: 1.0',
        'Content-Type: text/html; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
    ];
    if ($replyTo !== '') {
        $headers[] = 'Reply-To: <' . $replyTo . '>';
    }

    // base64-regels beginnen nooit met "." → geen dot-stuffing nodig in SMTP DATA
    return implode("\r\n", $headers) . "\r\n\r\n" . rtrim(chunk_split(base64_encode($html), 76, "\r\n"));
}

/**
 * Verstuurt één mail via SMTP over SSL (Hostinger: smtp.hostinger.com:465).
 * ponytail: alleen impliciete TLS op 465; voor STARTTLS/587 is extra code nodig.
 *
 * @param list<string> $recipients eerste = klant, rest = BCC (staan niet in de headers)
 */
function kits_smtp_send(array $cfg, array $recipients, string $message): ?string
{
    $from = (string)$cfg['mail_sender_email'];
    $host = (string)($cfg['mail_smtp_host'] ?? 'smtp.hostinger.com');
    $port = (int)($cfg['mail_smtp_port'] ?? 465);
    $fp = @stream_socket_client('ssl://' . $host . ':' . $port, $errno, $errstr, 15);
    if (!$fp) {
        return 'Kan de mailserver niet bereiken (' . $errstr . ').';
    }
    stream_set_timeout($fp, 20);
    $step = static function (?string $line, int $expect) use ($fp): ?string {
        if ($line !== null) {
            fwrite($fp, $line . "\r\n");
        }
        $reply = '';
        while (($l = fgets($fp, 1024)) !== false) {
            $reply .= $l;
            if (!isset($l[3]) || $l[3] === ' ') {
                break;
            }
        }
        return (int)substr($reply, 0, 3) === $expect ? null : 'Mailserver weigerde: ' . trim($reply);
    };
    $plan = [[null, 220], ['EHLO ' . substr(strrchr($from, '@') ?: '@localhost', 1), 250], ['AUTH LOGIN', 334],
        [base64_encode($from), 334], [base64_encode((string)$cfg['mail_smtp_password']), 235], ['MAIL FROM:<' . $from . '>', 250]];
    foreach ($recipients as $r) {
        $plan[] = ['RCPT TO:<' . $r . '>', 250];
    }
    $plan[] = ['DATA', 354];
    $plan[] = [$message . "\r\n.", 250];
    $err = null;
    foreach ($plan as [$line, $code]) {
        if (($err = $step($line, $code)) !== null) {
            break;
        }
    }
    fwrite($fp, "QUIT\r\n");
    fclose($fp);

    return $err;
}

/** null = mailserver heeft de mail geaccepteerd; anders een Nederlandse foutmelding. */
function kits_send_mail(array $cfg, array $p, string $kind): ?string
{
    if (($err = kits_mail_config_error($cfg)) !== null) {
        return $err;
    }
    $to = trim((string)($p['email'] ?? ''));
    if (!filter_var($to, FILTER_VALIDATE_EMAIL)) {
        return 'Ongeldig e-mailadres.';
    }
    $content = kits_transactional_content($p, $kind);
    $recipients = [$to];
    $bcc = trim((string)($p['bcc'] ?? ''));
    if (filter_var($bcc, FILTER_VALIDATE_EMAIL) && strcasecmp($bcc, $to) !== 0) {
        $recipients[] = $bcc;
    }
    $reply = trim((string)($cfg['notify_bcc_email'] ?? ''));
    $message = kits_mail_message((string)$cfg['mail_sender_email'], $to, filter_var($reply, FILTER_VALIDATE_EMAIL) ? $reply : '', $content['subject'], $content['html']);

    return kits_smtp_send($cfg, $recipients, $message);
}
