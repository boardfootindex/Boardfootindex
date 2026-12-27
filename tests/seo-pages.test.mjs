import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const origin = 'https://boardfootindex.com';
const routes = JSON.parse(fs.readFileSync(path.join(root, 'data/seo-pages.json'),'utf8'));
const doc = route => fs.readFileSync(path.join(root,route.slice(1),'index.html'),'utf8');
const decode = s => s.replaceAll('&amp;','&').replaceAll('&#39;',"'").replaceAll('&quot;','"').replaceAll('&lt;','<').replaceAll('&gt;','>');
const schema = html => [...html.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap(m=>{const p=JSON.parse(m[1]);return p['@graph']||[p]});

test('SEO manifest exactly covers all 23 canonical sitemap URLs', () => {
  const urls = [...fs.readFileSync(path.join(root,'sitemap.xml'),'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
  assert.equal(urls.length,23);
  assert.deepEqual(new Set(urls),new Set(Object.keys(routes).map(r=>origin+r)));
});

test('unique, synchronized HTML title, snippet, social metadata and self canonical', () => {
  const values = Object.values(routes);
  assert.equal(new Set(values.map(v=>v.title)).size,23);
  assert.equal(new Set(values.map(v=>v.description)).size,23);
  for(const [route,seo] of Object.entries(routes)){
    const html=doc(route);
    const title=[...html.matchAll(/<title>([^<]*)<\/title>/g)];
    assert.equal(title.length,1,route);
    assert.equal(decode(title[0][1]),seo.title,route);
    for(const [meta,value] of [['name="description"',seo.description],['property="og:title"',seo.title],['property="og:description"',seo.description]]){
      const matches=[...html.matchAll(new RegExp('<meta\\s+'+meta+'\\s+content="([^"]*)"','g'))];
      assert.equal(matches.length,1,route);
      assert.equal(decode(matches[0][1]),value,route);
    }
    assert.equal(html.match(/<link\b[^>]*rel="canonical"[^>]*href="([^"]+)"/)?.[1],origin+route,route);
    assert.doesNotMatch(html,/<meta[^>]+name="robots"[^>]+noindex/i,route);
  }
});

test('page structured data and real breadcrumbs are consistent with metadata and canonical URLs',()=>{
  for(const [route,seo] of Object.entries(routes)){
    const nodes=schema(doc(route));
    const pages=nodes.filter(n=>['WebPage','CollectionPage'].includes(n['@type']));
    assert.equal(pages.length,1,route);
    assert.equal(pages[0].url,origin+route);
    assert.equal(pages[0].description,seo.description);
    assert.equal(pages[0].name,seo.title.replace(/ \| BoardfootIndex$/,''));
    if(route==='/'){
      assert.equal(nodes.find(n=>n['@type']==='WebSite')?.name,'BoardfootIndex');
    } else {
      const crumbs=nodes.filter(n=>n['@type']==='BreadcrumbList');
      assert.equal(crumbs.length,1,route);
      assert.equal(crumbs[0].itemListElement.at(-1).item,origin+route,route);
      for(const [i,item] of crumbs[0].itemListElement.entries()){
        assert.equal(item.position,i+1,route);
        assert.ok(routes[new URL(item.item).pathname],item.item);
      }
      assert.equal(pages[0].breadcrumb?.['@id'],crumbs[0]['@id'],route);
    }
  }
});

test('static editorial paths are present once, point to real pages and exact fragments, and have descriptive labels',()=>{
  for(const [route,seo] of Object.entries(routes)){
    const html=doc(route);
    const parts=[...html.matchAll(/<!-- BFI:SEO-LINKS:START -->([\s\S]+?)<!-- BFI:SEO-LINKS:END -->/g)];
    assert.equal(parts.length,1,route);
    const block=parts[0][1];
    assert.ok(block.includes('id="related-resources"'),route);
    const links=[...block.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)].map(m=>({href:decode(m[1]),label:decode(m[2])}));
    assert.deepEqual(links,seo.related.links,route);
    assert.equal(links.length,new Set(links.map(l=>l.href)).size,route);
    for(const link of links){
      const url=new URL(link.href,origin);
      assert.equal(url.origin,origin);
      assert.ok(routes[url.pathname],link.href);
      assert.notEqual(url.pathname,route,link.href);
      assert.ok(link.label.length>=10,link.href);
      if(url.hash) assert.ok(doc(url.pathname).includes('id="'+url.hash.slice(1)+'"'),link.href);
    }
  }
});

test('SEO and product source generators are synchronized',()=>{
  execFileSync(process.execPath,['scripts/render-seo-pages.mjs','--check'],{cwd:root});
  execFileSync(process.execPath,['scripts/render-wood-products.mjs','--check'],{cwd:root});
});
