<?php
declare(strict_types=1);

require_once __DIR__ . '/../includes/catalog_signals.php';

test('cache: onthouden, verversen na verlopen, oude versie bij storing, en daarna pas een fout', function (): void {
    $dir = sys_get_temp_dir() . '/kbe_sc_' . uniqid();
    $n = 0;
    $load = function () use (&$n): array { return [++$n]; };
    $down = function (): never { throw new RuntimeException('database vol'); };
    assert_eq([1], kits_cached('x', $load, $dir));
    assert_eq([1], kits_cached('x', $load, $dir), 'uit de cache');
    kits_cache_expire($dir);
    assert_eq([2], kits_cached('x', $load, $dir), 'na een wijziging vers');
    kits_cache_expire($dir);
    assert_eq([2], kits_cached('x', $down, $dir), 'storing: vorige versie');
    touch("$dir/x.json", time() - KITS_CACHE_MAX_STALE - 1);
    $failed = false;
    try { kits_cached('x', $down, $dir); } catch (RuntimeException $e) { $failed = true; }
    assert_true($failed, 'te oud: fout doorgeven');
    touch("$dir/x.json", time() + 600);
    assert_eq([3], kits_cached('x', $load, $dir), 'datum in de toekomst telt niet');
    array_map('unlink', glob("$dir/*"));
    rmdir($dir);
});
