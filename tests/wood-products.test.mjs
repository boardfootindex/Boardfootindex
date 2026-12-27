import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {buildComparison} from '../scripts/comparison-source.mjs';
import {retailOffer,orderedGroups} from '../products/comparison-model.mjs';
import {productClass,groupRetailRows,completeSnapshot,hydrateRetail,matchesOffer} from '../products/retail-views.mjs';

test('static generated views are synchronized',()=>{
 execFileSync('node',['scripts/render-wood-products.mjs','--check']);
});
test('sheet and dimensional classifications are mutually exclusive',()=>{
 const cases=[['3/4 in. Sanded Plywood','Per Sheet','sheet'],['7/16 in. OSB Sheathing','Per Sheet','sheet'],['MDF panel','Per Sheet','sheet'],['2x4 KD Stud','Per Stud','dimensional'],['2x6 Pressure-Treated SYP','Per Board','dimensional'],['Woodworking clamp','Each',null]];
 for(const [item_name,unit,expected] of cases)assert.equal(productClass({item_name,unit}),expected);
});
const stores=[['Lowe’s Home Improvement','Madison'],['Home Depot','Covington'],['Lowe’s Home Improvement','McDonough'],['Home Depot','McDonough']];
const data=stores.flatMap(([store_name,city],i)=>[
 {store_name,city,state:'GA',store_code:'S'+i,item_name:'3/4 Sanded Plywood',unit:'Per Sheet',price:70.55},
 {store_name,city,state:'GA',store_code:'S'+i,item_name:'7/16 OSB Sheathing',unit:'Per Sheet',price:12.58},
 {store_name,city,state:'GA',store_code:'S'+i,item_name:'2x4 KD Framing Stud',unit:'Per Stud',price:4.65},
 {store_name,city,state:'GA',store_code:'S'+i,item_name:'2x6 Pressure-Treated SYP',unit:'Per Board',price:9.68},
]);
test('retail views only display category-specific entries',()=>{
 for(const category of ['sheet','dimensional']){
   const grouped=groupRetailRows(data,category);
   assert.equal(grouped.length,4);
   assert.equal(grouped.reduce((n,s)=>n+s.items.length,0),8);
   assert.ok(grouped.every(s=>s.items.every(r=>productClass(r)===category)));
   assert.ok(completeSnapshot(grouped,category));
 }
});
test('partial retail response does not erase crawlable snapshot',async()=>{
 const partial=data.slice(0,4);
 assert.equal(completeSnapshot(groupRetailRows(partial,'dimensional'),'dimensional'),false);
 let changed=false;
 const container={dataset:{productView:'dimensional'},replaceChildren(){changed=true}};
 const client={from:()=>({select:()=>({eq:()=>({order:async()=>({data:partial,error:null})})})})};
 assert.equal(await hydrateRetail(container,client),false);
 assert.equal(changed,false);
});
test('failed retail response preserves the static snapshot',async()=>{
 let changed=false;
 const container={dataset:{productView:'sheet'},replaceChildren(){changed=true}};
 const client={from:()=>({select:()=>({eq:()=>({order:async()=>({data:null,error:{message:'Unavailable'}})})})})};
 assert.equal(await hydrateRetail(container,client),false);
 assert.equal(changed,false);
});
test('23 unique sitemap URLs and all three product pages',()=>{
 const urls=[...fs.readFileSync('sitemap.xml','utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
 assert.equal(new Set(urls).size,23);assert.equal(urls.length,23);
 for(const route of ['products/','products/plywood/','products/dimensional-lumber/']){
   assert.ok(urls.includes('https://boardfootindex.com/'+route));
   assert.ok(fs.readFileSync(route+'index.html','utf8').includes('href="https://boardfootindex.com/'+route+'"'));
 }
});

test('product-page leads retain the actual originating pathname and pages are printable',()=>{
 for(const page of ['products/index.html','products/plywood/index.html','products/dimensional-lumber/index.html']){
   const html=fs.readFileSync(page,'utf8');
   assert.equal((html.match(/source_page:\s*window\.location\.pathname/g)||[]).length,2,page);
   assert.ok(!/source_page:\s*["']\/calculators\//.test(html),page);
   assert.ok(!html.includes('body > *:not(.print-cutlist-sheet)'),page);
 }
});

test('Georgia legacy fallback anchors are unique and point directly to product pages',()=>{
 const html=fs.readFileSync('georgia/index.html','utf8');
 for(const [id,route] of [['plywood-sheets','/products/plywood/'],['construction-lumber','/products/dimensional-lumber/']]){
   assert.equal((html.match(new RegExp('id="'+id+'"','g'))||[]).length,1,id);
   assert.ok(html.includes('id="'+id+'" href="'+route+'"'),id);
   assert.ok(html.includes("'#"+id+"': '"+route+"'"),id);
   assert.ok(fs.readFileSync(route.slice(1)+'index.html','utf8').includes('id="'+id+'"'),id);
 }
});

test('Southern Oaks directory contains all three canonical pricing sections and local links',()=>{
 const html=fs.readFileSync('georgia/index.html','utf8');
 const dim=fs.readFileSync('products/dimensional-lumber/index.html','utf8');
 const record=JSON.parse(fs.readFileSync('data/georgia-product-records.json','utf8')).suppliers['mill-southern-oaks-lumber'].directory;
 const table=(markup,kind)=>markup.match(new RegExp('<table[^>]*data-table="'+kind+'"[^>]*>[\\s\\S]*?</table>'))?.[0];
 for(const kind of ['1x','2x','beams']){
   const source=table(record,kind);
   assert.ok(source,kind);
   assert.equal(table(html,kind),source,kind);
   assert.equal((html.match(new RegExp('id="sol-pricing-'+kind+'"','g'))||[]).length,1,kind);
   assert.ok(html.includes('href="#sol-pricing-'+kind+'" onclick="openPricingSection(\'sol-details-'+kind+'\', false); return false;"'),kind);
   if(kind!=='beams') assert.ok(dim.includes('data-product-key=') && dim.includes('href="/georgia/#sol-pricing-'+kind+'"'),kind);
 }
 assert.ok(html.includes('id="nav-s2s" href="#sol-pricing-1x" onclick="openPricingSection(\'sol-details-1x\', true); return false;"'));
 for(const id of ['pricing-1x','pricing-2x','details-1x','details-2x','s2s-callout','heading-1x','heading-2x']){
   assert.ok(!html.includes("'#sol-"+id+"': '/products/dimensional-lumber/'"),id);
 }
});

const records=JSON.parse(fs.readFileSync('data/georgia-product-records.json','utf8')).suppliers;
const prices=text=>[...text.matchAll(/\$([\d,.]+)/g)].map(m=>Number(m[1].replaceAll(',',''))).sort((a,b)=>a-b);
const offerPrices=offers=>prices(offers.flatMap(o=>o.prices.map(p=>p.value)).join(' '));
test('every local plywood price is preserved, with original stock and source qualifiers',()=>{
 const groups=buildComparison(records,'sheet');
 const staticOffers=groups.flatMap(g=>g.offers);
 for(const id of ['mill-the-wood-yard-concord','mill-peach-state-lumber-kennesaw']){
   const kept=staticOffers.filter(o=>o.supplierId===id);
   assert.deepEqual(offerPrices(kept),prices(records[id].plywood),id);
   assert.ok(kept.every(o=>o.source&&o.profile&&o.sourceUrl));
 }
 assert.equal(staticOffers.filter(o=>o.retail).length,8); // five original rows, expanded only across the explicitly specified store sets.
 assert.ok(staticOffers.some(o=>o.prices[0].value==='Call for Price'));
 assert.ok(groups.find(g=>g.key==='birch').offers.some(o=>o.supplierKey==='wood-yard'));
 assert.ok(groups.find(g=>g.key==='birch').offers.some(o=>o.supplierKey==='peach-state'));
});
test('all 1x and 2x supplier price slots, NA and quote cells exactly reconcile',()=>{
 const groups=buildComparison(records,'dimensional');
 const offers=groups.flatMap(g=>g.offers);
 const local=offers.filter(o=>o.supplierKey==='southern-oaks');
 assert.equal(local.length,40);
 for(const kind of ['1x','2x']){
  const table=records['mill-southern-oaks-lumber'].directory.match(new RegExp('<table[^>]*data-table="'+kind+'"[^>]*>[\\s\\S]*?</table>'))[0];
  const subset=local.filter(o=>o.profile.endsWith(kind));
  assert.deepEqual(offerPrices(subset),prices(table),kind);
  assert.equal(subset.flatMap(o=>o.prices).filter(p=>p.value==='NA').length,(table.match(/>NA</g)||[]).length);
  assert.equal(subset.flatMap(o=>o.prices).filter(p=>p.value==='Call for Pricing').length,(table.match(/>Call for Pricing</g)||[]).length);
  assert.equal(subset.flatMap(o=>o.prices).length,kind==='1x'?45:100);
 }
 assert.equal(offers.filter(o=>o.retail).length,8);
 const group=groups.find(g=>g.key==='2-4-lumber');
 assert.ok(group.offers.some(o=>o.supplierKey==='southern-oaks'));
 assert.ok(group.offers.some(o=>o.supplierKey==='lowes'));
 assert.ok(group.offers.some(o=>o.supplierKey==='home-depot'));
 assert.ok(group.offers.filter(o=>o.retail).every(o=>o.variant.includes('Stud')));
 assert.ok(offers.some(o=>o.supplierKey==='jasper'&&o.prices[0].value.includes('No Public Price Sheet')));
});
test('retail model produces stable product families and retains specifications, not false equivalence',()=>{
 const retail=orderedGroups(data.filter(r=>productClass(r)==='dimensional').map(r=>retailOffer(r,'dimensional')));
 assert.equal(retail.length,2);
 assert.equal(retail.flatMap(g=>g.offers).length,8);
 for(const g of retail)assert.equal(g.offers.length,4);
 assert.ok(matchesOffer('2x4','lowes','2 × 4 Lumber','KD Framing Stud','lowes'));
 assert.ok(!matchesOffer('2x4','lowes','2 × 4 Lumber','KD Framing Stud','home-depot'));
 assert.ok(matchesOffer('3/4 birch','','Birch','3/4" White Birch VC','peach-state'));
});
test('source views are grouped by product and legacy supplier anchors remain',()=>{
 const ply=fs.readFileSync('products/plywood/index.html','utf8'),dim=fs.readFileSync('products/dimensional-lumber/index.html','utf8');
 for(const [html,anchors] of [[ply,['plywood-wood-yard','plywood-peach-state','plywood-sheets']],[dim,['dimensional-local','dimensional-southern-oaks','dimensional-jasper','construction-lumber']]]){
  for(const id of anchors)assert.ok(html.includes('id="'+id+'"'),id);
  assert.ok(html.includes('class="pc-card"')&&html.includes('data-offer-id='));
  assert.ok(html.includes('id="pc-search"')&&html.includes('id="pc-supplier"'));
 }
});

test('nominal size sections share exact specifications without altering source labels or prices',async()=>{
 const {sizeGroups,offerPresentation}=await import('../products/comparison-model.mjs');
 const {renderComparison}=await import('../scripts/comparison-source.mjs');
 const sheet=buildComparison(records,'sheet'), dim=buildComparison(records,'dimensional');
 const osb=sizeGroups(sheet.find(g=>g.key==='osb-sheathing').offers,'sheet');
 assert.equal(osb.length,1);assert.equal(osb[0].offers.length,4);assert.equal(osb[0].label,'7/16 in. thick');
 assert.ok(osb[0].common.includes('4 ft. x 8 ft.'));
 const board=sizeGroups(dim.find(g=>g.key==='2-4-lumber').offers,'dimensional');
 assert.equal(board[0].label,'8 ft. length');assert.equal(board[0].offers.length,5);
 assert.equal(new Set(board[0].offers.map(x=>x.v.detail)).size,3);
 assert.ok(board[0].offers.some(x=>x.v.detail.includes('KD-HT')));
 assert.ok(board[0].offers.some(x=>x.v.detail.includes('rough-sawn')));
 const multi=sizeGroups(sheet.find(g=>g.key==='birch').offers,'sheet').find(s=>s.key==='multiple');
 assert.equal(multi.offers.length,1);assert.ok(multi.offers[0].v.rawSpec.includes('3/4" · 1/2" · 1/4"'));
 for(const [groups,category] of [[sheet,'sheet'],[dim,'dimensional']]){
  const markup=renderComparison(groups,category),offers=groups.flatMap(g=>g.offers);
  assert.equal((markup.match(/data-offer-id=/g)||[]).length,offers.length);
  assert.equal((markup.match(/class="pc-source-detail"/g)||[]).length,offers.length);
  assert.equal((markup.match(/class="pc-supplier-line"/g)||[]).length,offers.length);
  for(const o of offers){const v=offerPresentation(o,category);assert.ok(v.rawSpec);assert.ok(v.supplierName.length<=22);}
 }
});
