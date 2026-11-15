<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(403); exit; }
$root=dirname(__DIR__,2);$cfg=require $root.'/config.php';require_once $root.'/includes/product_options.php';$pdo=kits_pdo($cfg);
// Connection-local shadows: the actual shop tables and customers remain untouched.
$sample=$pdo->query('SELECT * FROM products LIMIT 1')->fetch(PDO::FETCH_ASSOC);
if (!$sample) throw new RuntimeException('No source schema fixture');
$ddl=$pdo->query('SHOW CREATE TABLE products')->fetch(PDO::FETCH_NUM)[1];$pdo->exec(preg_replace('/^CREATE TABLE/', 'CREATE TEMPORARY TABLE', $ddl));
$cols=array_keys($sample);$pdo->prepare('INSERT INTO products ('.implode(',',$cols).') VALUES ('.implode(',',array_fill(0,count($cols),'?')).')')->execute(array_values($sample));
$id=(int)$sample['id'];
$pdo->prepare('UPDATE products SET stock_sizes=?,player_stock_sizes=NULL,stock=1 WHERE id=?')->execute(['{"M":1}',$id]);
$q=$pdo->prepare('SELECT * FROM products WHERE id=?');$q->execute([$id]);$snapshot=$q->fetch(PDO::FETCH_ASSOC);
$d=$snapshot;$d['stock_token']=kits_product_stock_token($snapshot);$d['stock_sizes']=['M'=>1];$d['sort']=$snapshot['sort_order'];$d['description']='stale description';
// A checkout reserves the last M after the editor was opened.
$pdo->prepare('UPDATE products SET stock_sizes=?,stock=0 WHERE id=?')->execute(['{"M":0}',$id]);
$act='save_product';ob_start();include $root.'/includes/admin_api.php';$out=json_decode(ob_get_clean(),true);
$row=$pdo->query('SELECT stock,description FROM products')->fetch(PDO::FETCH_ASSOC);
if (!empty($out['ok']) || (int)$row['stock']!==0 || $row['description']==='stale description') throw new RuntimeException('Stale edit restored sold stock');
echo "PASS stale product save rejected without restoring stock\n";
$act='quick_restock';$d=['id'=>$id,'stock_sizes'=>['M'=>1],'stock_token'=>kits_product_stock_token($snapshot)];ob_start();include $root.'/includes/admin_api.php';$out=json_decode(ob_get_clean(),true);
if (!empty($out['ok']) || (int)$pdo->query('SELECT stock FROM products')->fetchColumn()!==0) throw new RuntimeException('Stale quick restock accepted');
echo "PASS stale quick restock rejected\n";
$q->execute([$id]);$current=$q->fetch(PDO::FETCH_ASSOC);
$d=$current;$d['stock_token']=kits_product_stock_token($current);$d['stock_sizes']=['M'=>0];$d['sort']=$current['sort_order'];$d['description']='safe current description';$act='save_product';
ob_start();include $root.'/includes/admin_api.php';$out=json_decode(ob_get_clean(),true);
if (empty($out['ok']) || (int)$pdo->query('SELECT stock FROM products')->fetchColumn()!==0) throw new RuntimeException('Fresh editor should save');
echo "PASS fresh save preserves reserved stock\n";
