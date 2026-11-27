"""Capture mobile storefront and authenticated local admin states for visual QA.

The admin session is a disposable LOCAL PHP fixture. No production login is
created. Every admin mutation is blocked; read actions use the local database.
"""
import asyncio
import json
import os
import subprocess
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / '.impeccable/mobile-review'
BASE = 'http://localhost/kitsbyelba'


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    results = []
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        context = await browser.new_context(viewport={'width': 390, 'height': 844},
                                            is_mobile=True, has_touch=True)
        errors = []
        page = await context.new_page()
        page.on('pageerror', lambda error: errors.append(str(error)))

        async def snap(name, target=None):
            await page.evaluate('document.fonts.ready')
            if target:
                await page.locator(target).scroll_into_view_if_needed()
                await page.wait_for_timeout(150)
                if target == '.reco':
                    await page.wait_for_function('''() => [...document.querySelectorAll('#reco img')]
                      .filter(i=>{const r=i.getBoundingClientRect();return r.top<innerHeight&&r.bottom>0&&r.left<innerWidth&&r.right>0;})
                      .every(i=>i.complete&&i.naturalWidth>0)''')
            await page.screenshot(path=str(OUT / (name + '.png')))
            info = await page.evaluate('''() => ({
              overflow: document.documentElement.scrollWidth-innerWidth,
              scrollY, width: innerWidth, height: innerHeight,
              active: document.querySelector('.view.on')?.id,
              smallInputs: [...document.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]),select,textarea')]
                .filter(e=>e.getClientRects().length && getComputedStyle(e).visibility!=='hidden' && parseFloat(getComputedStyle(e).fontSize)<16)
                .map(e=>({id:e.id,size:getComputedStyle(e).fontSize})),
              dialogs: [...document.querySelectorAll('[role=dialog]')].filter(e=>e.getClientRects().length).map(e=>e.id)
            })''')
            results.append({'capture': name, **info})
            (OUT / 'observations.json').write_text(json.dumps({'states': results, 'errors': errors}, indent=2))
            print(name, 'overflow=', info['overflow'], 'smallInputs=', len(info['smallInputs']), flush=True)

        recommendation_defects = []
        for width in [360, 390, 430, 527, 768]:
            await page.set_viewport_size({'width': width, 'height': 844})
            await page.goto(BASE + '/product.php?slug=506-spanje-uittenue-wk-2026')
            await page.locator('#reco .card').first.wait_for()
            await snap(f'product-{width}-top')
            await snap(f'product-{width}-recommendations', '.reco')
            await page.locator('.reco').screenshot(path=str(OUT / f'product-{width}-recommendations-section.png'))
            if width <= 600:
                # Slider: alleen hele kaarten in beeld (minstens twee), geen halve kaart, en er valt te vegen
                geometry = await page.locator('#recoViewport').evaluate('''el=>{const v=el.getBoundingClientRect();
                  const inView=[...el.querySelectorAll('.card')].map(c=>c.getBoundingClientRect()).filter(r=>r.right>v.left+1&&r.left<v.right-1);
                  return {width:el.clientWidth,scroll:el.scrollWidth,
                    full:inView.filter(r=>r.left>=v.left-1&&r.right<=v.right+1).length,
                    partial:inView.filter(r=>r.left<v.left-1||r.right>v.right+1).length};}''')
                if geometry['full'] < 2 or geometry['partial'] or geometry['scroll'] <= geometry['width']:
                    recommendation_defects.append({'width': width, **geometry})

        # PHP's CLI and Apache use the same local session storage. The generated
        # session is short-lived and destroyed after the read-only UI review.
        session_id = subprocess.check_output([
            'C:/xampp/php/php.exe', '-r',
            'require "includes/session.php"; kits_session_start(); '
            '$_SESSION["admin"]=true; $_SESSION["csrf_token"]=bin2hex(random_bytes(32)); '
            'echo session_id(); session_write_close();'
        ], cwd=ROOT, text=True).strip()
        await context.add_cookies([{'name': 'PHPSESSID', 'value': session_id, 'url': BASE}])
        reads = {'stats', 'orders', 'order_detail', 'low_stock', 'products', 'coupons', 'site_settings'}

        async def protect(route):
            request = route.request
            if request.method != 'POST':
                return await route.continue_()
            action = request.headers.get('x-action', '')
            if action == 'stats':
                # This nominal read endpoint also expires stale orders; mock it.
                return await route.fulfill(json={'orders': 0, 'pending': 0, 'paid': 0, 'revenue': 0})
            if action in reads:
                return await route.continue_()
            await route.fulfill(status=403, json={'ok': False, 'error': 'QA: schrijven geblokkeerd.'})

        await context.route('**/admin.php', protect)
        try:
            await page.set_viewport_size({'width': 390, 'height': 844})
            await page.goto(BASE + '/admin.php')
            await page.locator('#adminMenuToggle').wait_for()
            await page.wait_for_timeout(350)
            await snap('admin-dashboard')
            tabs = await page.locator('.s-nav button.sn').evaluate_all('(els)=>els.map(e=>({id:e.id,text:e.textContent.trim()}))')
            print('ADMIN_TABS', json.dumps(tabs), flush=True)
            for tab in tabs:
                await page.locator('#adminMenuToggle').click()
                await page.locator('#' + tab['id']).click()
                await page.wait_for_timeout(350)
                await snap('admin-' + tab['id'])
            await page.locator('#adminMenuToggle').click()
            await page.locator('#tab-products').click()
            buttons = await page.locator('#view-products button').evaluate_all('(els)=>els.slice(0,12).map(e=>({text:e.textContent.trim(),onclick:e.getAttribute("onclick")}))')
            print('PRODUCT_BUTTONS', json.dumps(buttons), flush=True)
            await page.locator('button[onclick="openProductModal()"]:visible').click()
            await snap('admin-product-create')
        finally:
            subprocess.run(['C:/xampp/php/php.exe', '-r',
                            'session_id($argv[1]); session_start(); $_SESSION=[]; session_destroy();',
                            session_id], cwd=ROOT, check=True, capture_output=True)
        await browser.close()
        if recommendation_defects:
            print('RECOMMENDATION_LAYOUT_FAILURES', json.dumps(recommendation_defects), flush=True)
            raise SystemExit(1)


if __name__ == '__main__':
    asyncio.run(main())
