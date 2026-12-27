import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import {productClass,groupRetailRows,completeSnapshot,hydrateRetail} from '../products/retail-views.mjs';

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
   if(kind!=='beams') assert.equal(table(dim,kind),source,kind);
 }
 assert.ok(html.includes('id="nav-s2s" href="#sol-pricing-1x" onclick="openPricingSection(\'sol-details-1x\', true); return false;"'));
 for(const id of ['pricing-1x','pricing-2x','details-1x','details-2x','s2s-callout','heading-1x','heading-2x']){
   assert.ok(!html.includes("'#sol-"+id+"': '/products/dimensional-lumber/'"),id);
 }
});
