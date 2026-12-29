#!/usr/bin/env node
/**
 * Generate crawlable static views from the single public supplier record source.
 * Run: node scripts/render-wood-products.mjs [--check]
 * Do not edit generated blocks or assets/ga-estimator-catalog.js manually.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {buildComparison,renderComparison} from './comparison-source.mjs';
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
const hamsley=records['mill-hamsley-hardwood-hawkinsville'];
function renderHamsley(h){
 if(h.publish_allowed!==true) throw Error('Hamsley pricing needs publication approval');
 const sizes=['4/4','5/4','6/4','8/4'];
 const price=v=>Array.isArray(v)?v.map(price).join('–'):'$'+v.toFixed(2);
 const cell=v=>'<td class="price-cell num">'+(v==null?'—':'<span class="price-live">'+price(v)+'</span>')+'</td>';
 const table=(label,headers,body)=>'<div class="wood-table-wrap"><table class="wood-table" aria-label="'+label+'"><thead><tr>'+headers.map((t,i)=>'<th scope="col"'+(i&&t.includes('$')?' class="num"':'')+'>'+t+'</th>').join('')+'</tr></thead><tbody>\n'+body.join('\n')+'\n</tbody></table></div>';
 const boards=Object.entries(h.boards).map(([name,rates])=>'<tr><td><strong>'+name+'</strong></td>'+rates.map(cell).join('')+'</tr>');
 const other=h.special.map(([name,cut,v])=>'<tr><td><strong>'+name+'</strong></td><td>'+cut+'</td>'+cell(v)+'</tr>');
 const prices=[
 '<p><strong>Kiln-dried lumber · S2S</strong> (surfaced on two sides). March 2026 prices per board foot. A dash means no listed price.</p>',
 table('Hamsley Hardwood lumber',['Species',...sizes.map(t=>t+' ($/BF)')],boards),
 '<p><strong>Specialty cuts, slabs &amp; mantels</strong></p>',
 table('Hamsley Hardwood specialty pricing',['Species','Cut / Milling','$/BF'],other),
 '<p>Stock 9 inches or wider may add $1.00–$1.50/BF. Call for custom sawing, planing, jointing and slab flattening.</p>'
 ].join('\n');
 const rows={};
 for(const slug of h.species){
  const name=slug==='black-walnut'?'Walnut':slug.replaceAll('-',' ').replace(/\b[a-z]/g,c=>c.toUpperCase());
  const offers=h.boards[name].flatMap((v,i)=>v==null?[]:[[sizes[i],price(v)]]);
  rows[slug]='<tr><td><a href="/georgia/#mill-hamsley-hardwood-hawkinsville">'+h.profile.name+'</a></td><td>'+h.profile.address.addressLocality+', GA</td><td>'+offers.map(x=>x[0]).join(' / ')+'</td><td>Kiln-dried · S2S (March 2026)</td><td class="price-cell"><span class="price-live">'+offers.map(x=>x[1]).join(' / ')+'</span></td></tr>';
 }
 return {directory:h.directory.replace('<!-- prices -->',prices),rows};
}
const renderedHamsley=renderHamsley(hamsley);
update('georgia/index.html',{hamsley:renderedHamsley.directory});
for(const slug of hamsley.species) update('georgia/'+slug+'/index.html',{hamsley:renderedHamsley.rows[slug]});
const ids={southern:'mill-southern-oaks-lumber',wood:'mill-the-wood-yard-concord',peach:'mill-peach-state-lumber-kennesaw',jasper:'mill-jasper-county-lumber'};
const insertFooter=(s,link)=>s.replace(/(<div class="mill-card-footer">[\s\S]*?)(<\/div>)/,(_,a,b)=>a+'\n<span>'+link+'</span>\n'+b);
const link=(href,label)=>'<a href="'+href+'">'+label+'</a>';
const southern=records[ids.southern].directory;
// The directory must remain a complete supplier profile. Both public views
// render the same canonical pricing markup; do not maintain independent prices.
const dir=southern;
const plywoodDir=(id,slug)=>records[id].directory.replace(/href="#plywood-sheets">[^<]*<\/a>/g,'href="/products/plywood/#'+slug+'">View plywood &amp; sheet goods pricing →</a>');
const jasper=records[ids.jasper].directory;
const jasperDir=insertFooter(jasper,link('/products/dimensional-lumber/#dimensional-jasper','View dimensional lumber supplier card →'));
update('georgia/index.html',{
 [ids.southern]:dir,
 [ids.wood]:plywoodDir(ids.wood,'plywood-wood-yard'),
 [ids.peach]:plywoodDir(ids.peach,'plywood-peach-state'),
 [ids.jasper]:jasperDir,
});
// Product-first static cards and the runtime retail view share the same semantic model.
update('products/plywood/index.html',{'product-comparison':renderComparison(buildComparison(records,'sheet'),'sheet')});
update('products/dimensional-lumber/index.html',{'product-comparison':renderComparison(buildComparison(records,'dimensional'),'dimensional')});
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
