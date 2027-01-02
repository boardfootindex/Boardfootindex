"""Run from repo root with Playwright and CHROMIUM_PATH set if needed."""
import os
from playwright.sync_api import sync_playwright

base = 'calculators/cutlist-optimizer/'
def handle(route):
    if route.request.resource_type == 'document':
        route.fulfill(path=base+'index.html')
    elif route.request.url.endswith('engine.mjs'):
        route.fulfill(path=base+'engine.mjs', content_type='text/javascript')
    else:
        route.abort()

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'))
    page = browser.new_page(**pw.devices['iPhone 13'])
    page.set_default_timeout(4000)
    page.route('**/*', handle)
    def start(host='boardfootindex.com'):
        page.goto('https://'+host+'/'+base)
        page.wait_for_selector('#results')
        page.evaluate("window.print=()=>{}; window.dataLayer ||= []; window.gtag ||= (...a)=>dataLayer.push(a)")
    def events():
        rows = page.evaluate("Array.from(dataLayer,a=>Array.from(a)).filter(a=>a[0]==='event')")
        assert 'PRIVATE_LABEL' not in str(rows)
        return [a[1] for a in rows]
    def funnel():
        return [s[15:] for s in events() if s.startswith('cutlist_funnel_')]
    def submit():
        page.click('[type=submit]')
    start()
    page.click('#see-plan')
    page.click('[data-mode=small_shop]')
    page.locator('.name').first.fill('PRIVATE_LABEL')
    submit()
    page.click('#print')
    assert funnel()==['view'] and 'cutlist_plan_generated' not in events(), events()
    start()
    page.click('#own-plan')
    submit()
    assert 'cutlist_validation_error' in events()
    page.fill('.w','12')
    page.fill('.h','16')
    submit()
    submit()
    page.click('[data-mode=small_shop]')
    page.click('#print')
    page.evaluate("window.dispatchEvent(new Event('afterprint'))")
    page.click('#print')
    full=['view','start','input','plan','print']
    assert funnel()==full and events().count('cutlist_plan_generated')==1,events()
    start('www.boardfootindex.com')
    page.locator('.w').first.fill('22')
    submit()
    assert funnel()==full[:-1],events()
    start()
    page.locator('.q').first.fill('12')
    submit()
    assert funnel()==full[:3],events()
    start('preview.invalid')
    page.locator('.w').first.fill('22')
    submit()
    page.click('#print')
    assert not events(),events()
    print('Mobile checks passed')
    browser.close()
