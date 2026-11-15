<?php
declare(strict_types=1);

function kits_normalize_tracking(string $value): string
{
    $value = trim($value);
    if ($value === '') return '';
    if (strlen($value) > 500 || preg_match('/[\x00-\x1f<>"\']/', $value)) throw new InvalidArgumentException('Vul een geldige trackingcode of volledige HTTPS-link in (maximaal 500 tekens).');
    if (preg_match('#^https://#i', $value)) {
        $parts = parse_url($value);
        if (!filter_var($value, FILTER_VALIDATE_URL) || empty($parts['host']) || isset($parts['user']) || isset($parts['pass'])) throw new InvalidArgumentException('De trackinglink is niet geldig.');
        return $value;
    }
    $value = strtoupper(preg_replace('/\s+/', '', $value));
    if (!preg_match('/^[A-Z0-9][A-Z0-9-]{5,63}$/', $value)) throw new InvalidArgumentException('Gebruik een trackingcode of een volledige HTTPS-link.');
    return $value;
}
function kits_tracking_url(array $order): string
{
    $value = kits_normalize_tracking((string)($order['tracking_number'] ?? ''));
    if ($value === '') return '';
    if (str_starts_with(strtolower($value),'https://')) return $value;
    return 'https://www.postnl.nl/tracktrace/?' . http_build_query([
        'B'=>$value, 'P'=>preg_replace('/\s+/', '', strtoupper((string)($order['zip'] ?? ''))),
        'D'=>strtoupper((string)($order['country'] ?? 'NL')), 'L'=>'NL', 'T'=>'C'
    ], '', '&', PHP_QUERY_RFC3986);
}
function kits_shipping_mail_params(array $order, array $cfg): array
{
    return [
        'email'=>$order['email'], 'customer_name'=>$order['customer_name'] ?? '',
        'order_id'=>$order['order_id'], 'tracking_number'=>$order['tracking_number'],
        'tracking_url'=>kits_tracking_url($order), 'site_url'=>rtrim((string)($cfg['public_site_url'] ?? ''),'/'),
    ];
}
/** Test transport is injectable; production credentials never enter the browser. */
function kits_send_shipping_mail(array $order, array $cfg): ?string
{
    require_once __DIR__ . '/transactional_mail.php';
    return kits_send_mail($cfg, kits_shipping_mail_params($order, $cfg), 'shipping');
}
function kits_shipping_mail_is_current(array $order): bool
{
    if(empty($order['tracking_number']) || empty($order['shipping_email_hash']))return false;
    $hash=hash('sha256',json_encode([(string)$order['tracking_number'],$order['email'],$order['zip'],$order['country'] ?? 'NL']));
    return hash_equals((string)$order['shipping_email_hash'],$hash);
}
/** Save is independent of mail delivery: a failed send must not lose tracking data. */
function kits_save_tracking_and_notify(PDO $pdo, array $cfg, int $id, string $raw, ?callable $transport = null): array
{
    $tracking=kits_normalize_tracking($raw);
    $owns = !$pdo->inTransaction();
    if($owns)$pdo->beginTransaction();
    try {
        $q=$pdo->prepare('SELECT * FROM orders WHERE id=? FOR UPDATE');$q->execute([$id]);$order=$q->fetch(PDO::FETCH_ASSOC);
        if(!$order)throw new InvalidArgumentException('Bestelling niet gevonden.');
        $pdo->prepare('UPDATE orders SET tracking_number=? WHERE id=?')->execute([$tracking ?: null,$id]);
        $order['tracking_number']=$tracking;
        $response=['ok'=>true,'tracking_number'=>$tracking,'tracking_url'=>kits_tracking_url($order),'mail_status'=>'not_requested'];
        $hash=hash('sha256',json_encode([$tracking,$order['email'],$order['zip'],$order['country'] ?? 'NL']));
        if($tracking==='') $response['mail_status']='cleared';
        elseif($order['status']==='cancelled') $response['mail_status']='cancelled';
        elseif(empty($cfg['shipping_mail_enabled'])) $response['mail_status']='not_configured';
        elseif(!filter_var($order['email'],FILTER_VALIDATE_EMAIL)) $response['mail_status']='invalid_email';
        elseif(($order['shipping_email_hash'] ?? '')===$hash) $response['mail_status']='already_sent';
        elseif(!empty($order['shipping_email_pending_at']) && strtotime($order['shipping_email_pending_at'])>time()-90) $response['mail_status']='sending';
        else {
            $pdo->prepare('UPDATE orders SET shipping_email_pending_at=NOW() WHERE id=?')->execute([$id]);
            $response['mail_status']='ready';
        }
        if($owns)$pdo->commit();
    } catch(Throwable $e){if($owns && $pdo->inTransaction())$pdo->rollBack();throw $e;}
    if($response['mail_status']!=='ready')return $response;
    try {$error=$transport ? $transport($order,$cfg) : kits_send_shipping_mail($order,$cfg);}
    catch(Throwable $e){$error='De maildienst kon niet worden bereikt.';}
    if($error===null){
        $pdo->prepare('UPDATE orders SET shipping_email_hash=?, shipping_email_sent_at=NOW(), shipping_email_pending_at=NULL WHERE id=?')->execute([$hash,$id]);
        $response['mail_status']='sent';
    }else{
        $pdo->prepare('UPDATE orders SET shipping_email_pending_at=NULL WHERE id=?')->execute([$id]);
        $response['mail_status']='failed';$response['mail_error']=$error;
    }
    return $response;
}
