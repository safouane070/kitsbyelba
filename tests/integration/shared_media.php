<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(403); exit; }
$root=dirname(__DIR__,2);$cfg=require $root.'/config.php';$pdo=kits_pdo($cfg);
$pdo->exec('CREATE TEMPORARY TABLE products (id INT PRIMARY KEY,image TEXT,image2 TEXT,image3 TEXT)');
$name='audit_shared_'.bin2hex(random_bytes(6)).'.webp';$path=$root.'/uploads/products/'.$name;
file_put_contents($path,'disposable integration fixture');
try {
    $q=$pdo->prepare('INSERT INTO products VALUES(?,?,NULL,NULL)');$q->execute([1,$name]);$q->execute([2,$name]);
    $act='delete_product';$d=['id'=>2];ob_start();include $root.'/includes/admin_api.php';$result=json_decode(ob_get_clean(),true);
    if(empty($result['ok']) || !is_file($path) || (int)$pdo->query('SELECT COUNT(*) FROM products WHERE id=1')->fetchColumn()!==1)throw new RuntimeException('Deleting a copied product removed the shared image.');
    echo "SHARED_MEDIA_PRESERVED\n";
} finally { if(is_file($path))unlink($path); }
