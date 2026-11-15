<?php
/** No config, real database, network or shop data writes. */
declare(strict_types=1);
require __DIR__.'/../includes/transactional_mail.php';
require __DIR__.'/../api/kits_library.php';
require __DIR__.'/../api/schema_products.php';
function check(bool $ok, string $msg): void { if (!$ok) throw new RuntimeException($msg); }
foreach (['front.jpg','back.jpg','detail.webp'] as $f) check(kits_product_image_web_path(kits_webPath('La Liga/Barcelona/Kit',$f)) === 'kits/La%20Liga/Barcelona/Kit/'.$f, 'Imported '.$f);
foreach (['uploads/products/kit 1.jpg'=>'uploads/products/kit%201.jpg','kit.jpg'=>'uploads/products/kit.jpg','https://example.test/image.jpg'=>'https://example.test/image.jpg',''=>''] as $input=>$expected) check(kits_product_image_web_path($input)===$expected,'Existing image '.$input);
class SchemaStatement extends PDOStatement {
    private SchemaFixture $db; private string $sql; private array $args=[];
    public function __construct(SchemaFixture $db,string $sql){$this->db=$db;$this->sql=$sql;}
    public function execute(?array $params=null): bool {$this->args=$params??[];return true;}
    public function fetchColumn(int $column=0): mixed {
        if(str_contains($this->sql,'DATABASE()'))return 'fixture';
        if(str_contains($this->sql,'STATISTICS'))return 1;
        return isset($this->db->columns[$this->args[2]??''])?1:0;
    }
}
class SchemaFixture extends PDO {
    public array $columns=[];public int $changes=0;
    public function __construct(){}
    public function query(string $query,?int $fetchMode=null,mixed ...$fetchModeArgs): PDOStatement|false{return new SchemaStatement($this,$query);}
    public function prepare(string $query,array $options=[]): PDOStatement|false{return new SchemaStatement($this,$query);}
    public function exec(string $statement): int|false {
        check((bool)preg_match('/^ALTER TABLE products ADD COLUMN (\w+) /',$statement,$m),'Unexpected DDL');
        check(!isset($this->columns[$m[1]]),'Duplicate column');$this->columns[$m[1]]=$statement;$this->changes++;return 0;
    }
}
$db=new SchemaFixture();ensure_products_kits_path_column($db);
check(isset($db->columns['version'],$db->columns['cat_cover']),'Required upgrade columns');
check(str_contains($db->columns['version'],"DEFAULT ''")&&str_contains($db->columns['cat_cover'],'DEFAULT 0'),'Defaults');
$count=$db->changes;ensure_products_kits_path_column($db);check($db->changes===$count,'Second run idempotent');
$sql=file_get_contents(__DIR__.'/../database.sql');
check((bool)preg_match('/CREATE TABLE IF NOT EXISTS products \((.*?)\) ENGINE/s',$sql,$p),'Product DDL');
foreach(['version','cat_cover','stock_sizes','player_stock_sizes','player_price','in_voorraad','kit_group','variant_label','print_mode','custom_print_price'] as $c)check((bool)preg_match('/^\s*'.$c.'\s+/m',$p[1]),'Fresh product column '.$c);
check((bool)preg_match('/CREATE TABLE IF NOT EXISTS order_items \((.*?)\) ENGINE/s',$sql,$i),'Items DDL');
check((bool)preg_match('/^\s*version\s+/m',$i[1]),'Fresh checkout version');
echo "PASS: imported/upload/external image URLs; fresh schema columns; upgrade and second-run idempotency (no real DB).\n";
