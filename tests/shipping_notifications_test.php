<?php
declare(strict_types=1);
require_once __DIR__ . '/../includes/shipping_notifications.php';
test('tracking: code normaliseren en veilige volledige HTTPS-links behouden', function () {
 assert_eq('3STEST123456',kits_normalize_tracking(' 3s test123456 '));
 assert_eq('https://example.com/track?id=123',kits_normalize_tracking('https://example.com/track?id=123'));
 foreach(['javascript:alert(1)','http://example.com/track','https://user:pass@example.com/track',"3S1234\r\nBcc:test@example.com"] as $bad){$threw=false;try{kits_normalize_tracking($bad);}catch(InvalidArgumentException $e){$threw=true;}assert_true($threw);}
});
test('tracking: PostNL-link bevat code, postcode, land en consumenttype', function () {
 $url=kits_tracking_url(['tracking_number'=>'3STEST123456','zip'=>'1234 AB','country'=>'NL']);
 parse_str((string)parse_url($url,PHP_URL_QUERY),$q);
 assert_eq('3STEST123456',$q['B']);assert_eq('1234AB',$q['P']);assert_eq('NL',$q['D']);assert_eq('C',$q['T']);
});
test('trackingmail: expliciete verzendmelding, zonder onjuiste betaal- of bestelbevestiging', function () {
 $params=kits_shipping_mail_params(['email'=>'example@example.com','customer_name'=>'Klant','order_id'=>'KD-TEST','tracking_number'=>'3STEST123456','zip'=>'1234AB'],['public_site_url'=>'https://kitsbyelbaa.nl']);
 assert_eq('KD-TEST',$params['order_id']);assert_true(str_contains($params['tracking_url'],'3STEST123456'));
 require_once __DIR__ . '/../includes/transactional_mail.php';
 $m=kits_transactional_content($params,'shipping');assert_true(str_contains($m['subject'],'KD-TEST'));assert_false(str_contains($m['html'],'Betaling ontvangen'));
});
