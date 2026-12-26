#!/usr/bin/env node
/**
 * Generate crawlable static views from the single public supplier record source.
 * Run: node scripts/render-wood-products.mjs [--check]
 * Do not edit generated blocks or assets/ga-estimator-catalog.js manually.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=(p)=>fs.readFileSync(path.join(root,p),'utf8');
const data=JSON.parse(read('data/georgia-product-records.json'));
const records=data.suppliers;
const check=process.argv.includes('--check');
const pathsChanged=[];
function save(p,s){
 const abs=path.join(root,p);
 const prior=fs.existsSync(abs)?fs.readFileSync(abs,'utf8'):'';
 if(prior===s)return;
 pathsChanged.push(p);
 if(!check)fs.writeFileSync(abs,s);
}
function update(p,blocks){
 let text=read(p);
 for(const [key,markup] of Object.entries(blocks)){
  const start='<!-- BFI:BEGIN '+key+' -->',end='<!-- BFI:END '+key+' -->';
  const a=text.indexOf(start), b=text.indexOf(end,a+start.length);
  if(a<0||b<0||text.indexOf(start,a+1)>=0) throw Error('Missing or duplicate marker: '+key);
  text=text.slice(0,a+start.length)+'\n'+markup.trim().replace(/[ \t]+$/gm,'')+'\n'+text.slice(b);
 }
 save(p,text);
}
const ids={southern:'mill-southern-oaks-lumber',wood:'mill-the-wood-yard-concord',peach:'mill-peach-state-lumber-kennesaw',jasper:'mill-jasper-county-lumber'};
const section=(s,id)=>{
 const pattern=new RegExp('<section\\b[^>]*\\bid="'+id+'"[^>]*>[\\s\\S]*?</section>');
 if(!pattern.test(s)) throw Error('Missing section: '+id);
 return s.replace(pattern,'');
};
const insertFooter=(s,link)=>s.replace(/(<div class="mill-card-footer">[\s\S]*?)(<\/div>)/,(_,a,b)=>a+'\n<span>'+link+'</span>\n'+b);
const link=(href,label)=>'<a href="'+href+'">'+label+'</a>';
const setId=(s,id)=>s.replace(/<article\b([^>]*)>/,(_,attrs)=>'<article'+attrs.replace(/\s+id="[^"]*"/,'')+' id="'+id+'">');
const southern=records[ids.southern].directory;
let dir=section(section(southern,'sol-pricing-1x'),'sol-pricing-2x');
dir=dir.replace(/href="#sol-pricing-(1x|2x)" onclick="openPricingSection\('[^']+', (?:false|true)\); return false;"/g,(m,which)=>'href="/products/dimensional-lumber/#sol-pricing-'+which+'"')
 .replace(/id="nav-s2s" href="\/products\/dimensional-lumber\/#sol-pricing-1x"/,'id="nav-s2s" href="/products/dimensional-lumber/#sol-s2s-callout"');
const profileLink=(id)=>link('/georgia/#'+id,'Full supplier profile →');
const plywoodDir=(id,slug)=>records[id].directory.replace(/href="#plywood-sheets">[^<]*<\/a>/g,'href="/products/plywood/#'+slug+'">View plywood &amp; sheet goods pricing →</a>');
const jasper=records[ids.jasper].directory;
const jasperDir=insertFooter(jasper,link('/products/dimensional-lumber/#dimensional-jasper','View dimensional lumber supplier card →'));
update('georgia/index.html',{
 [ids.southern]:dir,
 [ids.wood]:plywoodDir(ids.wood,'plywood-wood-yard'),
 [ids.peach]:plywoodDir(ids.peach,'plywood-peach-state'),
 [ids.jasper]:jasperDir,
});
let dim=section(section(southern,'sol-products-services'),'sol-pricing-beams');
dim=setId(dim,'dimensional-southern-oaks').replace(/href="#sol-products-services">↑ Back to Products/g,'href="/georgia/#sol-products-services">↑ Back to supplier products')
 .replace(/(<details id="sol-details-2x") open>/,'$1>');
dim=dim.replace(/(\s*<\/div>\s*<\/article>)\s*$/,'<div class="product-crosslink">'+link('/georgia/#'+ids.southern,'See full Southern Oaks Lumber profile and beam pricing →')+'</div>$1');
let jdim=setId(jasper,'dimensional-jasper').replace(/<tr>\s*<td><strong>Hardwood \/ Specialty Species<\/strong>[\s\S]*?<\/tr>/,'');
jdim=insertFooter(jdim,profileLink(ids.jasper));
const retail=records.lowes.dimensionalStores.flatMap((s,i)=>[s,records.home_depot.dimensionalStores[i]]).map((s,i)=>setId(s,'dimensional-store-'+(i+1))).join('\n');
update('products/dimensional-lumber/index.html',{'dimensional-local':dim+'\n'+jdim,'dimensional-retail':retail});
const ply=insertFooter(setId(records[ids.wood].plywood,'plywood-wood-yard'),profileLink(ids.wood))+'\n'+insertFooter(setId(records[ids.peach].plywood,'plywood-peach-state'),profileLink(ids.peach));
const plyRetail=setId(records.lowes.plywood,'plywood-lowes')+'\n'+setId(records.home_depot.plywood,'plywood-home-depot');
update('products/plywood/index.html',{'plywood-suppliers':ply,'plywood-retail':plyRetail});
// Resolve estimator values from the corresponding canonical price cells.  The pre-
 // existing benchmark entries retain their existing values.  Never infer held/NA rates.
function price(ref){
 const markup=records[ref.supplier]?.[ref.view];
 if(typeof markup!=='string')throw Error('Invalid reference '+JSON.stringify(ref));
 const rows=[...markup.matchAll(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/g)].flatMap(m=>[...m[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)]);
 const cells=[...(rows[ref.row]?.[1]||'').matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)];
 const cell=cells[ref.column]?.[1]||'';
 const values=[...cell.matchAll(/\$([\d,.]+)/g)];
 const val=Number(values[ref.index]?.[1]?.replace(/,/g,''));
 if(!Number.isFinite(val)||val<=0)throw Error('Missing/invalid canonical price: '+JSON.stringify(ref));
 return val;
}
const catalog=Object.fromEntries(Object.entries(data.estimatorCatalog).map(([k,entries])=>[k,entries.map(entry=>{
 const {priceRef,...rest}=entry;
 if(!priceRef)return rest;
 const rate=price(priceRef),fmt='$'+rate.toFixed(2);
 return {...rest,label:rest.label.replace('{{rate}}',fmt),rateDisplay:fmt+' / '+(rest.unitType==='sheet'?'sheet':'BF'),rate};
})]));
save('assets/ga-estimator-catalog.js','/* Generated by scripts/render-wood-products.mjs; update data/georgia-product-records.json instead. */\nwindow.BFI_GA_MILL_WOODS = '+JSON.stringify(catalog,null,2)+';\n');
if(check&&pathsChanged.length){console.error('Generated files not current:',pathsChanged);process.exitCode=1;}
else console.log(check?'Generated views are current.':'Rendered '+pathsChanged.length+' generated files.');
