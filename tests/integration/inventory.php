<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(403); exit; }
$root=dirname(__DIR__, 2);
$cfg=require $root.'/config.php';
$pdo=kits_pdo($cfg);
require_once $root.'/includes/order_stock.php';
// Connection-local temporary tables shadow live names; no shop data is changed.
$pdo->exec('CREATE TEMPORARY TABLE products (id INT PRIMARY KEY, name VARCHAR(80), stock INT, stock_sizes TEXT, player_stock_sizes TEXT) ENGINE=InnoDB');
$pdo->exec('CREATE TEMPORARY TABLE orders (id INT PRIMARY KEY, status VARCHAR(20)) ENGINE=InnoDB');
$pdo->exec('CREATE TEMPORARY TABLE order_items (order_id INT, product_id INT, size VARCHAR(10), version VARCHAR(10), quantity INT) ENGINE=InnoDB');
$failed=0;
function check_case(string $name, callable $fn): void { global $failed;try{$fn();echo "PASS $name\n";}catch(Throwable $e){$failed++;echo "FAIL $name: ".$e->getMessage()."\n";}}
function expect_value($want,$got):void {if($want!==$got)throw new RuntimeException('expected '.json_encode($want).', got '.json_encode($got));}
function fixtures(PDO $pdo):void {$pdo->exec('DELETE FROM order_items');$pdo->exec('DELETE FROM orders');$pdo->exec('DELETE FROM products');$pdo->exec("INSERT INTO products VALUES(1,'Fixture',3,'{\"S\":3}','{\"M\":0}')");$pdo->exec("INSERT INTO orders VALUES(1,'paid')");}
check_case('checkout rejects a missing size instead of consuming other sizes',function()use($pdo,$root){
 fixtures($pdo);$data=['items'=>[['id'=>1,'qty'=>1,'size'=>'L','version'=>'fan']]];
 $src=file_get_contents($root.'/place-order.php');$start=strpos($src,'    $stockStmt       =');$end=strpos($src,'    // Link to user account',$start);$code=substr($src,$start,$end-$start);$rejected=false;
 $pdo->beginTransaction();try{eval($code);}catch(Exception $e){$rejected=($e->getMessage()==='Niet genoeg voorraad in maat L voor Fixture');}finally{$pdo->rollBack();}expect_value(true,$rejected);
});
check_case('cancelling Player stock restores Player rather than Fan',function()use($pdo){fixtures($pdo);$pdo->exec("INSERT INTO order_items VALUES(1,1,'M','player',2)");kits_restock_order_items($pdo,1);$p=$pdo->query('SELECT * FROM products WHERE id=1')->fetch();expect_value(2,json_decode($p['player_stock_sizes'],true)['M']);expect_value(3,(int)$p['stock']);});
check_case('XXL alias restores the actual 2XL bucket',function()use($pdo){fixtures($pdo);$pdo->exec("UPDATE products SET stock_sizes='{\"2XL\":0}' WHERE id=1");$pdo->exec("INSERT INTO order_items VALUES(1,1,'XXL','fan',1)");kits_restock_order_items($pdo,1);$p=$pdo->query('SELECT * FROM products WHERE id=1')->fetch();expect_value(1,json_decode($p['stock_sizes'],true)['2XL']);});
check_case('cancel cannot reopen without reserving released stock',function()use($pdo,$root,$cfg){fixtures($pdo);$pdo->exec("INSERT INTO order_items VALUES(1,1,'S','fan',1)");foreach(['cancelled','paid','cancelled'] as $s){$d=['id'=>1,'status'=>$s];$act='update_status';ob_start();include $root.'/includes/admin_api.php';ob_end_clean();}expect_value(4,(int)$pdo->query('SELECT stock FROM products WHERE id=1')->fetchColumn());});
exit($failed?1:0);
