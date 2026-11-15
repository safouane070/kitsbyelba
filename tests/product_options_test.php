<?php
declare(strict_types=1);
require_once __DIR__ . '/../includes/product_options.php';
test('bedrukking: legacy spelersnaam blijft vast, blanco blijft optioneel', function () {
 assert_eq('fixed', kits_product_print_mode(['name'=>'Spanje Pedri #20']));
 assert_eq('optional', kits_product_print_mode(['name'=>'Spanje Thuistenue']));
 assert_eq('custom', kits_product_print_mode(['name'=>'Spanje Pedri #20','print_mode'=>'custom']));
});
test('bedrukking: prijs per shirt, nul inbegrepen en standaardfallback', function () {
 assert_eq(7.5,kits_product_print_fee(['custom_print_price'=>7.5],5));
 assert_eq(0.0,kits_product_print_fee(['custom_print_price'=>0],5));
 assert_eq(5.0,kits_product_print_fee(['custom_print_price'=>null],5));
});
test('bedrukking: checkout weigert tweede naam op vaste speler en ontbrekende eigen naam', function () {
 assert_true(kits_product_print_error(['name'=>'Spanje Pedri #20'],['printing_option'=>'custom','print_name'=>'Elbaa']) !== null);
 assert_eq(null,kits_product_print_error(['name'=>'Spanje Pedri #20'],['printing_option'=>'none']));
 assert_true(kits_product_print_error(['print_mode'=>'custom'],['printing_option'=>'none']) !== null);
 assert_eq(null,kits_product_print_error(['print_mode'=>'custom'],['printing_option'=>'custom','print_name'=>'Elbaa']));
 assert_true(kits_product_print_error(['print_mode'=>'none'],['printing_option'=>'custom','print_number'=>'10']) !== null);
});
test('admin: options valideren label en negatieve/ongeldige toeslag', function () {
 foreach ([['print_mode'=>'invalid'],['print_mode'=>'fixed'],['custom_print_price'=>-1],['custom_print_price'=>'oops']] as $input) {
  $threw=false;try{kits_product_option_fields($input);}catch(InvalidArgumentException $e){$threw=true;}assert_true($threw);
 }
 $f=kits_product_option_fields(['kit_group'=>' Spanje thuis ','print_mode'=>'fixed','variant_label'=>'Pedri #20','custom_print_price'=>'0']);
 assert_eq('Spanje thuis',$f['kit_group']); assert_eq(0.0,$f['custom_print_price']);
});
