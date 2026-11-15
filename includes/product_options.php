<?php
declare(strict_types=1);

/** Catalog values are authoritative; legacy names remain compatible. */
function kits_product_print_mode(array $product): string
{
    $mode = (string)($product['print_mode'] ?? 'auto');
    if (in_array($mode, ['fixed', 'custom', 'none'], true)) return $mode;
    return preg_match('/#\s*\d{1,2}\s*$/u', (string)($product['name'] ?? '')) ? 'fixed' : 'optional';
}
function kits_product_print_fee(array $product, float $default): float
{
    $fee = $product['custom_print_price'] ?? null;
    return $fee !== null && $fee !== '' ? max(0.0, (float)$fee) : max(0.0, $default);
}
function kits_product_option_fields(array $data): array
{
    $mode = (string)($data['print_mode'] ?? 'auto');
    if (!in_array($mode, ['auto','fixed','custom','none'], true)) throw new InvalidArgumentException('Kies een geldige bedrukking.');
    $group = trim((string)($data['kit_group'] ?? ''));
    $label = trim((string)($data['variant_label'] ?? ''));
    if (mb_strlen($group) > 160 || mb_strlen($label) > 80) throw new InvalidArgumentException('Shirtgroep of uitvoeringsnaam is te lang.');
    if ($mode === 'fixed' && $label === '') throw new InvalidArgumentException('Vul de speler en het nummer in, bijvoorbeeld Pedri #20.');
    $fee = $data['custom_print_price'] ?? null;
    if ($fee !== null && $fee !== '') {
        if (!is_numeric($fee) || !is_finite((float)$fee) || (float)$fee < 0 || (float)$fee > 9999) throw new InvalidArgumentException('Vul een geldig bedrag voor de bedrukking in.');
        $fee = round((float)$fee, 2);
    } else $fee = null;
    return ['kit_group'=>$group ?: null, 'variant_label'=>$label ?: null, 'print_mode'=>$mode, 'custom_print_price'=>$fee];
}
/** Reject impossible combinations before a checkout can reserve stock or send mail. */
function kits_product_print_error(array $product, array $item): ?string
{
    $mode = kits_product_print_mode($product);
    $hasNameOrNumber = trim((string)($item['print_name'] ?? '')) !== '' || trim((string)($item['print_number'] ?? '')) !== '';
    if (in_array($mode, ['fixed','none'], true) && $hasNameOrNumber) return 'Deze uitvoering heeft een vaste bedrukking. Kies een uitvoering voor eigen naam en nummer.';
    if ($mode === 'custom' && (($item['printing_option'] ?? 'none') !== 'custom' || !$hasNameOrNumber)) return 'Vul je eigen naam en/of nummer in voor dit shirt.';
    return null;
}

/** Fingerprint the exact stock snapshot displayed to an administrator. */
function kits_product_stock_token(array $p): string
{
    return md5((string)($p['stock_sizes'] ?? '').'|'.(string)($p['player_stock_sizes'] ?? '').'|'.(int)($p['stock'] ?? 0));
}
