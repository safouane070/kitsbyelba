<?php
declare(strict_types=1);
http_response_code(404);
$cfg = require __DIR__ . '/config.php';

$infoTitle = 'Pagina niet gevonden | KitsByElbaa';
$infoDesc = 'Deze pagina bestaat niet (meer).';
$infoPath = '';
$infoNoindex = true;

include __DIR__ . '/includes/info_top.php';
?>
  <h1>Deze pagina bestaat niet</h1>
  <p class="info-lede">Misschien is het shirt uitverkocht of is de link veranderd.</p>

  <div class="info-cta">
    <p><strong>Zoek je een shirt?</strong>Bekijk wat er nu in de shop staat.</p>
    <a class="info-wa info-shop" href="shirts">Naar de shirts</a>
  </div>
<?php include __DIR__ . '/includes/info_bottom.php'; ?>
