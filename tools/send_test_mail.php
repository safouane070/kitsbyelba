<?php
declare(strict_types=1);

/**
 * Stuurt één voorbeeld-bestelmail om de Hostinger-mailinstellingen te testen:
 *   php tools/send_test_mail.php jij@voorbeeld.nl
 */
if (PHP_SAPI !== 'cli') {
    http_response_code(403);
    exit('Forbidden');
}
$to = $argv[1] ?? '';
if (!filter_var($to, FILTER_VALIDATE_EMAIL)) {
    fwrite(STDERR, "Gebruik: php tools/send_test_mail.php jij@voorbeeld.nl\n");
    exit(2);
}
$cfg = require __DIR__ . '/../config.php';
require_once __DIR__ . '/../includes/transactional_mail.php';

$p = kits_order_mail_params($cfg, 'TEST-' . date('His'), ['name' => 'Test', 'email' => $to, 'street' => 'Teststraat 1', 'zip' => '1234 AB', 'city' => 'Amsterdam'],
    [['name' => 'Testshirt', 'size' => 'M', 'price' => 37.5, 'qty' => 1]], 0, 4.99, 42.49, '');
unset($p['bcc']); // test alleen naar het opgegeven adres
$err = kits_send_mail($cfg, $p, 'order');
echo $err === null ? "Verstuurd naar $to (kijk ook in spam).\n" : "Mislukt: $err\n";
exit($err === null ? 0 : 1);
