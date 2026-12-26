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
