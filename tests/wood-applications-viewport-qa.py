import json,re
from pathlib import Path
from playwright.sync_api import sync_playwright
base='http://127.0.0.1:8765'
manifest=json.loads(Path('data/seo-pages.json').read_text())
out=Path('seo-phase3-evidence');out.mkdir(exist_ok=True)
results=[];failures=[]
new=[r for r in manifest if r.startswith('/projects/')]
def read_only(route):
    if route.request.method not in ('GET','HEAD','OPTIONS') or re.search(r'google-analytics\.com|googletagmanager\.com|analytics\.google\.com',route.request.url):return route.abort()
    route.continue_()
with sync_playwright() as p:
    browser=p.chromium.launch()
    for w,h in [(1440,900),(390,844)]:
        ctx=browser.new_context(viewport={'width':w,'height':h},device_scale_factor=1,service_workers='block')
        ctx.route('**/*',read_only)
        page=ctx.new_page()
        errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        for path,seo in manifest.items():
            errors.clear();rec={'route':path,'viewport':[w,h]}
            try:
                resp=page.goto(base+path,wait_until='domcontentloaded',timeout=30000)
                assert resp and resp.status==200
                page.locator('#related-resources').wait_for(state='visible',timeout=5000)
                page.evaluate('Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,2000))])')
                assert page.title()==seo['title']
                assert page.locator('nav[aria-label="Primary Navigation"] a[href="/products/"]').is_visible()
                geom=page.evaluate('''()=>{const s=document.querySelector('#related-resources'),b=s.getBoundingClientRect();return {w:innerWidth,h:innerHeight,doc:document.documentElement.scrollWidth,client:document.documentElement.clientWidth,section:{left:b.left,right:b.right,scroll:s.scrollWidth,client:s.clientWidth},links:[...s.querySelectorAll('a')].map(a=>({href:a.getAttribute('href'),rect:a.getBoundingClientRect().toJSON()}))}}''')
                assert geom['w']==w and geom['h']==h
                assert geom['doc']==geom['client'],geom
                assert geom['section']['left']>=0 and geom['section']['right']<=w+1 and geom['section']['scroll']<=geom['section']['client']+1,geom
                assert [l['href'] for l in geom['links']]==[l['href'] for l in seo['related']['links']]
                assert all(l['rect']['left']>=0 and l['rect']['right']<=w+1 and l['rect']['height']>0 for l in geom['links']),geom
                rec['geometry']={k:v for k,v in geom.items() if k!='links'}
                rec['links']=len(geom['links'])
                slug=path.strip('/').replace('/','-') or 'home'
                if path in new or path=='/resources/':
                    page.screenshot(path=str(out/f'{slug}-{w}x{h}-top.png'),animations='disabled',timeout=15000)
                if path in new:
                    assert page.locator('h1').count()==1
                    assert page.evaluate('''async()=>{const s=getComputedStyle(document.querySelector('.bfi-project-photo')).backgroundImage;const url=s.slice(5,-2);const i=new Image();i.src=url;await i.decode();return i.naturalWidth>=1500&&i.naturalHeight>=1000}''')
                    if path=='/projects/':
                        assert page.locator('.bfi-project-card').count()==5
                        assert page.locator('.bfi-project-card').evaluate_all("es=>es.every(e=>e.getBoundingClientRect().right<=innerWidth+1)")
                        page.locator('.bfi-project-card').last.evaluate("e=>e.scrollIntoView({block:'center'})")
                    else:
                        boxes=page.evaluate('''()=>{const p=document.querySelector('.bfi-project-intro-photo').getBoundingClientRect(),c=document.querySelector('.bfi-project-intro-copy').getBoundingClientRect();return {photo:p.toJSON(),copy:c.toJSON(),bg:getComputedStyle(document.querySelector('.bfi-project-intro-copy')).backgroundColor}}''')
                        rec['photoCopy']=boxes
                        assert (boxes['photo']['right']<=boxes['copy']['left']+1 if w>700 else boxes['photo']['bottom']<=boxes['copy']['top']+1),boxes
                        assert boxes['bg']!='rgba(0, 0, 0, 0)',boxes
                        for target in ['materials','what-to-check','estimate','prices','suppliers']:
                            assert page.locator('#'+target).is_visible()
                            page.locator('nav[aria-label="Buying guide sections"] a[href="#'+target+'"]').click()
                            assert page.evaluate('location.hash')=='#'+target
                        for section in ['materials','estimate','suppliers']:
                            page.locator('#'+section).evaluate("e=>e.scrollIntoView({block:'start'})")
                            page.screenshot(path=str(out/f'{slug}-{w}x{h}-{section}.png'),animations='disabled',timeout=15000)
                    page.screenshot(path=str(out/f'{slug}-{w}x{h}-lower.png'),animations='disabled',timeout=15000)
                rec['pageErrors']=errors[:]
                if errors:failures.append({'route':path,'viewport':[w,h],'pageErrors':errors[:]})
            except Exception as e:
                failures.append({'route':path,'viewport':[w,h],'error':str(e)})
            results.append(rec)
            print('checked',path,w,h,flush=True)
        ctx.close()
    ctx=browser.new_context(viewport={'width':390,'height':844},java_script_enabled=False)
    page=ctx.new_page()
    for path in new:
        try:
            resp=page.goto(base+path,wait_until='domcontentloaded')
            assert resp.status==200
            assert page.locator('h1').count()==1
            assert page.locator('#related-resources').is_visible()
            assert page.locator('.bfi-project-card' if path=='/projects/' else '.bfi-project-supplier').count()>0
        except Exception as e:failures.append({'noJS':path,'error':str(e)})
    ctx.close();browser.close()
(out/'results.json').write_text(json.dumps({'viewports':results,'static_no_js_pages':new,'failures':failures},indent=2))
print(json.dumps({'viewport_checks':len(results),'no_js_checks':len(new),'failures':failures},indent=2))
assert not failures,failures
