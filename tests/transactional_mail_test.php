<?php
declare(strict_types=1);
require_once __DIR__.'/../includes/transactional_mail.php';

test('bestelmails behouden artikelen, bedrukking, korting en totaal en escapen klantinvoer',function(){
    $p=['order_id'=>'KD-123456','customer_name'=>'<script>alert(1)</script>','orders'=>[['name'=>'Spanje Yamal · M · Eigen naam SAF #7','units'=>2,'price'=>'€75,00','image_url'=>'javascript:alert(1)']],'shipping'=>'GRATIS','total'=>'€67,50','discount'=>'€7,50','coupon_code'=>'KITSBYELBA'];
    foreach(['order','paid','confirmed'] as $kind){$m=kits_transactional_content($p,$kind);assert_true(str_contains($m['html'],'SAF #7'));assert_true(str_contains($m['html'],'67,50'));assert_true(str_contains($m['html'],'KITSBYELBA'));assert_false(str_contains($m['html'],'<script>'));assert_false(str_contains($m['html'],'javascript:'));}
    assert_true(str_contains(kits_transactional_content($p,'paid')['html'],'Totaal betaald'));
});
test('kits_order_mail_params: regels, bedrukking, gratis verzending en bcc',function(){
    $p=kits_order_mail_params(['public_site_url'=>'https://kitsbyelbaa.nl','notify_bcc_email'=>'shop@example.com'],'KD-1',['name'=>'Sam','email'=>'klant@example.com','street'=>'Straat 1','zip'=>'1234AB','city'=>'Utrecht'],
        [['name'=>'Spanje','size'=>'M','price'=>40,'qty'=>2,'version'=>'player','printing_option'=>'custom','print_name'=>'SAF','print_number'=>'7','image'=>'kit.jpg']],0,0,80,'');
    assert_eq('Spanje (Player · M · SAF #7)',$p['orders'][0]['name']);assert_eq('€80,00',$p['orders'][0]['price']);
    assert_eq('https://kitsbyelbaa.nl/uploads/products/kit.jpg',$p['orders'][0]['image_url']);
    assert_eq('GRATIS',$p['shipping']);assert_eq('Straat 1, 1234AB Utrecht',$p['customer_address']);assert_eq('shop@example.com',$p['bcc']);
});
test('verzendmail bevat trackingknop maar geen onterechte betaalbevestiging',function(){
    $m=kits_transactional_content(['order_id'=>'KD-123456','tracking_number'=>'3STEST123','tracking_url'=>'https://www.postnl.nl/tracktrace/?B=3STEST123&P=1234AB'],'shipping');
    assert_true(str_contains($m['html'],'Volg je pakket'));assert_true(str_contains($m['html'],'eerste scan'));assert_false(str_contains($m['html'],'betaling is gelukt'));assert_true(str_contains($m['html'],'&amp;P='));
    assert_true(str_contains($m['html'],'alt="KitsByElbaa"'), 'verzendmail moet het echte logo bevatten');
});
test('voorraadmailonderwerp benoemt shirt en maat',function(){
    $m=kits_transactional_content(['product_name'=>'Marokko','size'=>'XL','product_url'=>'https://kitsbyelbaa.nl/product.php?slug=1'],'restock');
    assert_true(str_contains($m['subject'],'Marokko · maat XL'));assert_true(str_contains($m['html'],'Bekijk het shirt'));
});
test('zonder mailbox-instellingen wordt er niets verstuurd en komt er een duidelijke fout',function(){
    assert_true(kits_send_mail([],['email'=>'klant@example.com'],'order')!==null);
    assert_true(kits_send_mail(['mail_sender_email'=>'info@kitsbyelbaa.nl'],['email'=>'klant@example.com'],'order')!==null);
    assert_eq('Ongeldig e-mailadres.',kits_send_mail(['mail_sender_email'=>'info@kitsbyelbaa.nl','mail_smtp_password'=>'x'],['email'=>"a@b.nl\r\nBcc: x@y.nl"],'order'));
});
test('MIME-bericht: onderwerp gecodeerd (geen header-injectie), body base64, geen BCC-header',function(){
    $msg=kits_mail_message('info@kitsbyelbaa.nl','klant@example.com','shop@example.com',"Test\r\nBcc: evil@example.com",'<p>Hoi é</p>');
    [$head,$body]=explode("\r\n\r\n",$msg,2);
    assert_false(str_contains($head,'evil@'));assert_false(stripos($head,"\r\nBcc:")!==false);
    assert_true(str_contains($head,'Reply-To: <shop@example.com>'));
    assert_eq('<p>Hoi é</p>',base64_decode(str_replace("\r\n",'',$body)));
});
