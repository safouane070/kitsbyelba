<?php
declare(strict_types=1);
$cfg = require __DIR__ . '/config.php';

$eur = static fn($v) => number_format((float)$v, 2, ',', '');
$print = $eur($cfg['custom_printing_price'] ?? 5);
$badge = $eur($cfg['badge_extra_price'] ?? 3);

$infoTitle = 'Voetbalshirts met naam en nummer | KitsByElbaa';
$infoDesc = 'Voetbalshirt met naam en nummer: kies een spelersshirt of je eigen naam voor €' . $print . ' extra. Badge €' . $badge . '. Levering 1–2 of 7–12 werkdagen.';
$infoPath = 'voetbalshirts-met-naam-en-nummer';

include __DIR__ . '/includes/info_top.php';
?>
  <h1>Voetbalshirts met naam en nummer</h1>
  <p class="info-lede">Kies een shirt van je favoriete speler, of laat je eigen naam en nummer zetten.</p>

  <h2>Spelersshirt of eigen naam</h2>
  <p>Bij een <strong>spelersshirt</strong> zitten naam en nummer al in de prijs. Voor <strong>je eigen naam en nummer</strong> kies je een uitvoering die eigen bedrukking aanbiedt. Naam en/of nummer samen is één meerprijs van <strong>€<?= $print ?> per shirt</strong>. Een badge of patch kost <strong>€<?= $badge ?></strong> extra.</p>

  <h2>Levertijd</h2>
  <p>Op voorraad: meestal 1–2 werkdagen. Nabestelling: 7–12 werkdagen.</p>

  <h2>Welke maat?</h2>
  <p>De fan version heeft een ruimere pasvorm voor dagelijks dragen. De player version valt slanker: neem vaak één maat groter. Zie de <a href="maattabel.php">maattabel</a>.</p>

  <h2>Kies je shirt</h2>
  <p><a href="shirts">Shirts</a> · <a href="kids">Kids</a> · <a href="sets">Sets</a> · <a href="voorraad">Direct op voorraad</a> · <a href="faq.php">Veelgestelde vragen</a></p>
<?php include __DIR__ . '/includes/info_bottom.php'; ?>
