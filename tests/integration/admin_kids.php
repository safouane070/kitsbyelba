<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(403); exit; }
$root=dirname(__DIR__,2);
$cfg=require $root.'/config.php';
require_once $root.'/includes/product_options.php';
// No transport can run from this test, even when a size becomes available.
function kits_mail_try_restock(...$args) { return ['attempted'=>false,'sent'=>0,'failed'=>0]; }
$pdo=kits_pdo($cfg);
$sample=$pdo->query('SELECT * FROM products LIMIT 1')->fetch(PDO::FETCH_ASSOC);
if (!$sample) throw new RuntimeException('No schema fixture');
$ddl=$pdo->query('SHOW CREATE TABLE products')->fetch(PDO::FETCH_NUM)[1];
$pdo->exec(preg_replace('/^CREATE TABLE/', 'CREATE TEMPORARY TABLE', $ddl));
$cols=array_keys($sample);
$pdo->prepare('INSERT INTO products ('.implode(',',$cols).') VALUES ('.implode(',',array_fill(0,count($cols),'?')).')')->execute(array_values($sample));
$id=(int)$sample['id'];
$pdo->prepare('UPDATE products SET version=?,cat=?,stock_sizes=?,player_stock_sizes=NULL,stock=3 WHERE id=?')->execute(['fan','kids','{"16":1,"18":2,"20":0}',$id]);
function currentProduct($pdo,$id) { $q=$pdo->prepare('SELECT * FROM products WHERE id=?');$q->execute([$id]);return $q->fetch(PDO::FETCH_ASSOC); }
$current=currentProduct($pdo,$id);
$d=$current;$d['stock_token']=kits_product_stock_token($current);$d['sort']=$current['sort_order'];$d['stock_sizes']=['16'=>2,'18'=>3,'20'=>0];
$act='save_product';ob_start();include $root.'/includes/admin_api.php';$out=json_decode(ob_get_clean(),true);
$row=currentProduct($pdo,$id);$sizes=json_decode($row['stock_sizes'],true);
if (empty($out['ok']) || $sizes[16]!==2 || $sizes[18]!==3 || $sizes[20]!==0 || (int)$row['stock']!==5) throw new RuntimeException('Kids save failed');
echo "PASS kids save retains numeric quantities and known sold-out size; total 5\n";
$d=['id'=>$id,'stock_token'=>kits_product_stock_token($row),'stock_sizes'=>['16'=>0,'18'=>1,'20'=>4]];$act='quick_restock';
ob_start();include $root.'/includes/admin_api.php';$out=json_decode(ob_get_clean(),true);
$row=currentProduct($pdo,$id);$sizes=json_decode($row['stock_sizes'],true);
if (empty($out['ok']) || $sizes[16]!==0 || $sizes[20]!==4 || (int)$row['stock']!==5) throw new RuntimeException('Kids restock failed');
echo "PASS kids quick restock retains numeric sizes; total 5\n";
$d['stock_sizes']=['16'=>50];ob_start();include $root.'/includes/admin_api.php';$out=json_decode(ob_get_clean(),true);
if (!empty($out['ok']) || (int)currentProduct($pdo,$id)['stock']!==5) throw new RuntimeException('Stale restock accepted');
echo "PASS stale kids restock rejected\n";
echo "TEMPORARY_TABLE_ONLY_NO_MAIL\n";
