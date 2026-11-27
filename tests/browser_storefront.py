"""Playwright regression pass against XAMPP; never creates orders or sends messages.

Run: py tests/browser_storefront.py
Requires: pip install playwright && playwright install chromium webkit
"""
import asyncio
import json
import os
import re
from pathlib import Path
from playwright.async_api import async_playwright, expect

BASE = os.environ.get('KITS_TEST_BASE_URL', 'http://localhost/kitsbyelba').rstrip('/')
OUT = Path(os.environ.get('KITS_TEST_OUTPUT_DIR',
                         str(Path(__file__).resolve().parents[1] / '.impeccable' / 'qa')))
PAGES = ['', 'shop.html', 'shirts', 'sets', 'hemdsetjes', 'retro', 'kids',
         'voorraad', 'wishlist.php', 'account.php', 'faq.php', 'maattabel.php']


async def run_profile(pw, name, engine, options):
    browser = await getattr(pw, engine).launch()
    context = await browser.new_context(**options)
    order_calls = []
    order_success = False

    async def guard(route):
        nonlocal order_success
        req = route.request
        if 'wa.me/' in req.url:
            await route.abort()
        elif req.method == 'POST':
            if req.url.endswith('/place-order.php'):
                order_calls.append(req.post_data_json)
                if order_success:
                    await route.fulfill(json={'success': True, 'order_id': 'QA-TEST', 'total': 44.95,
                                             'shipping': 4.95, 'discount': 0, 'order_email_sent': True})
                else:
                    await route.fulfill(status=503, json={'ok': False, 'error': 'Test: probeer opnieuw.'})
            elif '/api/auth.php' in req.url:
                await route.fulfill(json={'ok': False, 'user': None})
            elif '/api/coupon_validate.php' in req.url:
                await route.fulfill(json={'ok': False, 'error': 'Ongeldige kortingscode.'})
            else:
                await route.fulfill(status=503, json={'ok': False, 'error': 'Geblokkeerd door QA-test.'})
        elif req.is_navigation_request() and BASE.startswith('http://'):
            # WebKit upgrades localhost subresources to HTTPS under this production
            # directive. Remove only that directive in the test response, not the app.
            response = await route.fetch()
            headers = dict(response.headers)
            headers['content-security-policy'] = headers.get('content-security-policy', '').replace('upgrade-insecure-requests', '')
            await route.fulfill(response=response, headers=headers)
        else:
            await route.continue_()

    await context.route('**/*', guard)
    # Keep the final WhatsApp handoff local; no external message or navigation.
    await context.add_init_script('window.open = (url) => { window.__qaWhatsApp = url; return null; };')
    page = await context.new_page()
    page.set_default_timeout(8000)
    errors, failed, checks = [], [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('response', lambda r: failed.append({'status': r.status, 'url': r.url})
            if r.status >= 400 and not r.url.endswith('/place-order.php') else None)

    async def check(label, fn):
        if os.environ.get('KITS_TEST_CHECK') and os.environ['KITS_TEST_CHECK'] not in label:
            return
        try:
            await fn()
            checks.append({'check': label, 'ok': True})
        except Exception as exc:
            checks.append({'check': label, 'ok': False, 'error': str(exc)[:1200]})
            await page.screenshot(path=str(OUT / f'{name}-failure-{len(checks)}.png'))

    async def inspect(path):
        response = await page.goto(BASE + '/' + path)
        assert response.status == 200, response.status
        await page.locator('h1').first.wait_for()
        await page.evaluate('document.fonts.ready')
        await page.wait_for_timeout(250)
        state = await page.evaluate('''() => ({
          overflow: document.documentElement.scrollWidth - innerWidth,
          duplicateIds: [...document.querySelectorAll('[id]')].map(e=>e.id).filter((id,i,a)=>a.indexOf(id)!==i),
          missingAlt: [...document.images].filter(i=>!i.hasAttribute('alt')).map(i=>i.src),
          phpError: /Fatal error|Parse error|Warning:|Notice:/.test(document.body.innerText)
        })''')
        assert state['overflow'] <= 1, state
        assert not state['duplicateIds'] and not state['missingAlt'] and not state['phpError'], state
        if path in ['', 'shop.html']:
            await page.screenshot(path=str(OUT / f'{name}-{path or "home"}.png'))

    for path in PAGES:
        await check('page: /' + path, lambda path=path: inspect(path))

    async def menu():
        await page.goto(BASE + '/')
        if await page.locator('#ham').is_visible():
            await page.locator('#ham').click()
            await expect(page.locator('#ham')).to_have_attribute('aria-expanded', 'true')
            await page.keyboard.press('Escape')
            await expect(page.locator('#ham')).to_have_attribute('aria-expanded', 'false')
            await page.locator('#ham').click()
            await page.locator('#ham').click()
            await expect(page.locator('#ham')).to_have_attribute('aria-expanded', 'false')
    await check('menu: toggle and Escape', menu)

    async def search():
        await page.locator('button.nav-search').click()
        await page.locator('#navSearchInput').fill('zzzznietbestaand')
        await expect(page.locator('#navSearchModal')).to_contain_text('Niet gevonden')
        await page.locator('#navSearchInput').fill('Barcelona')
        await expect(page.locator('#navSearchModal .nav-search-item').first).to_be_visible()
        await page.keyboard.press('Escape')
        await expect(page.locator('#navSearchModal')).not_to_have_class('nav-search-modal on')
    await check('search: results, empty state, Escape', search)

    async def slow_search():
        ready = asyncio.Event()

        async def delay(route):
            response = await route.fetch()
            await ready.wait()
            await route.fulfill(response=response)

        pattern = '**/api/products.php*'
        await context.route(pattern, delay)
        try:
            for path in ['', 'shop.html']:
                ready.clear()
                await page.goto(BASE + '/' + path)
                await page.locator('button.nav-search').click()
                await page.locator('#navSearchInput').fill('Barcelona')
                ready.set()
                await expect(page.locator('#navSearchModal .nav-search-item').first).to_be_visible()
                await page.keyboard.press('Escape')
        finally:
            ready.set()
            await context.unroute(pattern, delay)
    await check('search updates after a delayed catalog response', slow_search)

    async def filters():
        await page.goto(BASE + '/shop.html')
        await page.locator('#grid .pwish-btn').first.wait_for()
        await page.locator('#shopSort').select_option('price_asc')
        await page.locator('#grid .pwish-btn').first.click()
        assert await page.evaluate('JSON.parse(localStorage.getItem("kbe_wishlist_main")).length') > 0
        await page.goto(BASE + '/wishlist.php')
        await expect(page.locator('#grid .pwish-btn').first).to_be_visible()
        await page.locator('#grid .pwish-btn').first.click()
        await expect(page.locator('#grid')).to_contain_text('Je wishlist is nog leeg')
    await check('shop: sort and wishlist persistence/removal', filters)

    async def filter_panel():
        await page.goto(BASE + '/shop.html')
        await page.locator('#grid .pcard').first.wait_for()
        if await page.locator('#shopViewListBtn').is_visible():
            await page.locator('#shopViewListBtn').click()
            await expect(page.locator('#grid')).to_have_class(re.compile('pgrid-view-list'))
            await page.locator('#shopViewGridBtn').click()
        mobile = await page.locator('.shop-mobile-filter-btn').is_visible()
        if mobile:
            await page.locator('.shop-mobile-filter-btn').click()
            assert await page.evaluate('document.getElementById("shopRefineWrap").contains(document.activeElement)'), 'Filter drawer did not receive keyboard focus'
            await page.locator('#shopDrawerApply').focus()
            await page.keyboard.press('Tab')
            assert await page.evaluate('document.getElementById("shopRefineWrap").contains(document.activeElement)'), 'Tab escaped the filter drawer'
        elif not await page.locator('#shopSize').is_visible():
            await page.locator('#shopRefineToggle').click()
        await page.locator('#shopSize').select_option('M')
        await expect(page.locator('#grid .pcard').first).to_be_visible()
        assert await page.evaluate('currentSizeFilter') == 'M'
        if mobile:
            await page.keyboard.press('Escape')
            await expect(page.locator('.shop-mobile-filter-btn')).to_be_focused()
            await page.locator('.shop-mobile-filter-btn').click()
            await page.locator('#shopDrawerReset').click()
            await page.locator('#shopDrawerApply').click()
            await page.locator('.nav-cart').click()
            await expect(page.locator('#cpanel')).to_have_class(re.compile(r'\bon\b'))
            await page.keyboard.press('Escape')
    await check('filters: size, view, mobile keyboard focus and reset', filter_panel)

    async def checkout():
        nonlocal order_success
        products = await (await context.request.get(BASE + '/api/products.php?view=detail')).json()
        products = products if isinstance(products, list) else products.get('products', products.get('data', []))
        product = next(p for p in products if any(float(v or 0) > 0 for v in (p.get('stock_sizes') or {}).values()))
        await page.goto(BASE + '/product.php?id=' + str(product['id']))
        await page.locator('#sizes .sz:not(.out)').first.wait_for()
        await page.screenshot(path=str(OUT / f'{name}-product.png'))
        await page.locator('.sg-link').click()
        await expect(page.locator('#sizeGuideDlg')).to_be_visible()
        await page.locator('.sg-close').click()
        await page.locator('#mainImg').click()
        await expect(page.locator('#lightbox')).to_have_attribute('aria-hidden', 'false')
        await page.keyboard.press('Escape')
        await expect(page.locator('#lightbox')).to_have_attribute('aria-hidden', 'true')
        await page.locator('#sizes .sz:not(.out)').first.click()
        await page.locator('#addBtn').click()
        await expect(page.locator('#pcart')).to_have_class(re.compile(r'\bon\b'))
        await page.reload()
        await page.locator('.nav-cart').click()
        await expect(page.locator('#pcartBody')).to_contain_text(product['name'])
        await page.locator('.pdp-check').click()
        await page.locator('#msub').click()
        await expect(page.locator('#fName')).to_have_attribute('aria-invalid', 'true')
        assert not order_calls, 'Invalid form submitted an order'
        for id_, value in {'fName':'QA Test', 'fEmail':'qa@example.invalid', 'fPhone':'0612345678',
                           'fStreet':'Teststraat 12', 'fZip':'1234 AB', 'fCity':'Amsterdam'}.items():
            await page.locator('#' + id_).fill(value)
        await page.screenshot(path=str(OUT / f'{name}-checkout.png'))
        await page.locator('#msub').click()
        await expect(page.locator('#msub')).to_be_enabled()
        assert len(order_calls) == 1
        assert await page.evaluate('JSON.parse(localStorage.getItem("kbe_cart_main")).length') > 0, 'Failed order lost cart'
        order_success = True
        await page.locator('#msub').click()
        await expect(page.locator('#cscreen')).to_have_class(re.compile(r'\bon\b'))
        assert len(order_calls) == 2
        assert not await page.evaluate('JSON.parse(localStorage.getItem("kbe_cart_main"))'), 'Successful order retained cart'
        assert await page.evaluate('window.__qaWhatsApp.startsWith("https://wa.me/")')
    await check('product: gallery, sizes, cart, checkout validation/error/retry/success', checkout)

    async def unavailable_catalog():
        catalog = await (await context.request.get(BASE + '/api/products.php')).json()
        product_id = catalog[0]['id']
        saved = [{'id': 999999, 'name': 'QA bewaard shirt', 'size': 'M', 'qty': 1,
                  'price': 37.5, 'stock': 1, 'version': 'fan'}]
        await page.evaluate('(cart) => localStorage.setItem("kbe_cart_main", JSON.stringify(cart))', saved)

        async def offline(route):
            await route.abort('failed')

        pattern = '**/api/products.php*'
        await context.route(pattern, offline)
        try:
            for path in ['', 'shop.html']:
                await page.goto(BASE + '/' + path)
                await expect(page.locator('.toast').first).to_contain_text('Shirts laden lukt even niet')
                assert await page.evaluate('JSON.parse(localStorage.getItem("kbe_cart_main"))') == saved
            await page.goto(BASE + '/product.php?id=' + str(product_id))
            await expect(page.locator('#pName')).to_contain_text('Kon het shirt niet laden')
            assert await page.evaluate('JSON.parse(localStorage.getItem("kbe_cart_main"))') == saved
        finally:
            await context.unroute(pattern, offline)
            await page.evaluate('localStorage.removeItem("kbe_cart_main")')
    await check('catalog network failure preserves the saved cart', unavailable_catalog)
    await browser.close()
    return {'profile': name, 'checks': checks, 'pageErrors': errors, 'httpErrors': failed}


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as pw:
        profiles = [('desktop', 'chromium', {'viewport': {'width': 1440, 'height': 1000}}),
                    ('android', 'chromium', dict(pw.devices['Pixel 7'])),
                    ('iphone', 'webkit', dict(pw.devices['iPhone 13'])),
                    ('tablet', 'chromium', {'viewport': {'width': 768, 'height': 1024}, 'has_touch': True})]
        results = []
        for args in profiles:
            if os.environ.get('KITS_TEST_PROFILE') and args[0] != os.environ['KITS_TEST_PROFILE']:
                continue
            results.append(await run_profile(pw, *args))
            (OUT / f'{args[0]}-results.json').write_text(json.dumps(results[-1], indent=2), encoding='utf-8')
            (OUT / 'results.json').write_text(json.dumps(results, indent=2), encoding='utf-8')
            r = results[-1]
            print(r['profile'], sum(c['ok'] for c in r['checks']), '/', len(r['checks']),
                  'page errors:', len(r['pageErrors']), 'HTTP errors:', len(r['httpErrors']), flush=True)
        failures = [c for r in results for c in r['checks'] if not c['ok']]
        for r in results:
            for c in r['checks']:
                if not c['ok']:
                    print(r['profile'], c['check'], c['error'].encode('ascii', 'replace').decode())
        raise SystemExit(1 if failures or any(r['pageErrors'] or r['httpErrors'] for r in results) else 0)


if __name__ == '__main__':
    asyncio.run(main())
