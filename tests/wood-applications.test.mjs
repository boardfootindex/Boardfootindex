import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const guides=JSON.parse(fs.readFileSync('data/wood-applications.json','utf8'));
const seo=JSON.parse(fs.readFileSync('data/seo-pages.json','utf8'));
const routes=['/projects/',...Object.keys(guides).map(s=>'/projects/'+s+'/')];
const doc=r=>fs.readFileSync(r.slice(1)+'index.html','utf8');
const origin='https://boardfootindex.com';
test('all 23 prior routes and the six application pages, with deterministic rendering',()=>{
 assert.equal(Object.keys(seo).length,29);
 const prior=['/','/georgia/','/georgia/black-walnut/','/georgia/white-oak/','/georgia/southern-yellow-pine/','/georgia/red-oak/','/georgia/yellow-poplar/','/georgia/hard-maple/','/georgia/cherry/','/georgia/hickory/','/georgia/cypress/','/resources/','/species/','/products/','/products/plywood/','/products/dimensional-lumber/','/calculators/','/calculators/board-foot/','/calculators/linear-feet/','/calculators/lumber-cost/','/calculators/price-comparison/','/calculators/project-estimator/','/calculators/shiplap/'];
 for(const r of [...prior,...routes])assert.ok(seo[r],r);
 assert.deepEqual(Object.keys(seo).filter(r=>r.startsWith('/projects/')),routes);
 execFileSync(process.execPath,['scripts/render-wood-applications.mjs','--check']);
});
test('hub links five distinct guides and existing pages link hub',()=>{
 const hub=doc('/projects/');
 for(const r of routes.slice(1))assert.ok(hub.includes('class="bfi-project-card" href="'+r+'"'),r);
 assert.equal((hub.match(/class="bfi-project-card"/g)||[]).length,5);
 assert.ok(seo['/resources/'].related.links[0].href==='/projects/');
 assert.ok(Object.entries(seo).filter(([r,v])=>!r.startsWith('/projects/')&&v.related.links.some(l=>l.href.startsWith('/projects/'))).length===11);
});
test('guides have crawlable material, buying checks, estimates, pricing and supplier sections',()=>{
 for(const r of routes.slice(1)){
  const html=doc(r),g=guides[r.split('/')[2]];
  assert.equal((html.match(/<h1>/g)||[]).length,1,r);
  for(const id of ['materials','what-to-check','estimate','prices','suppliers'])assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,r);
  assert.equal((html.match(/class="bfi-material"/g)||[]).length,g.materials.length,r);
  assert.equal((html.match(/class="bfi-project-supplier"/g)||[]).length,g.suppliers.length,r);
  assert.ok(html.includes('not an actual supplier listing'),r);
  assert.ok(html.includes('verify the exact item, grade, stock and current pricing'),r);
  assert.ok(!/\$\d/.test(html),'No copied current dollar amounts '+r);
  for(const s of g.suppliers){assert.ok(html.includes('href="'+s.href+'"'),s.href);assert.ok(s.href.startsWith('/georgia/#mill-'),s.href)}
  for(const t of g.tools){assert.ok(t.href.startsWith('/calculators/'));assert.ok(html.includes('href="'+t.href+'"'),t.href)}
 }
});
test('all internal new-page hyperlinks resolve to canonical existing pages and exact unique fragments',()=>{
 for(const r of routes){
  const html=doc(r);
  for(const m of html.matchAll(/<a\b[^>]*href="([^"]+)"/g)){
   const href=m[1].replaceAll('&amp;','&');
   const u=new URL(href,origin+r);
   if(u.origin!==origin)continue;
   if(!u.pathname.endsWith('/'))continue;
   assert.ok(seo[u.pathname],r+' '+href);
   if(u.hash)assert.equal((doc(u.pathname).match(new RegExp('id="'+u.hash.slice(1)+'"','g'))||[]).length,1,r+' '+href);
  }
 }
});
test('illustration stylesheet uses a local real image, scoped layouts and separate photo/copy elements',()=>{
 const css=fs.readFileSync('projects/style.css','utf8');
 assert.ok(css.includes("url('/projects/project-photos.webp')"));
 assert.ok(fs.readFileSync('projects/project-photos.webp').subarray(8,12).toString()==='WEBP');
 for(const r of routes.slice(1)){const h=doc(r);assert.ok(h.includes('bfi-project-intro-photo'));assert.ok(h.includes('bfi-project-intro-copy'))}
});
