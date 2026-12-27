// Extract product offers from the existing canonical public supplier records.
// No prices are copied into a second maintained file. Positional estimator refs are untouched.
import {panelFamily,boardFamily,makeOffer,retailOffer,thicknessKey,orderedGroups} from '../products/comparison-model.mjs';
const decode=s=>String(s).replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&quot;/g,'"').replace(/&#39;|&apos;/g,"'").replace(/&nbsp;/g,' ').replace(/\s+/g,' ').trim();
const rawRows=s=>[...s.matchAll(/<tbody\b[^>]*>([\s\S]*?)<\/tbody>/g)].flatMap(m=>[...m[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/g)].map(r=>[...r[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/g)].map(c=>c[1])));
const rows=s=>rawRows(s).map(r=>r.map(decode));
const get=(s,re)=>s.match(re)?.[1]||'';
const name=s=>decode(get(s,/<h3[^>]*>([\s\S]*?)<\/h3>/));
const footer=s=>decode(get(s,/<div class="mill-card-footer"[^>]*>([\s\S]*?)<\/div>/));
const url=s=>get(s,/<a[^>]*href="(https:\/\/[^"]+)"[^>]*>/);
const phone=s=>get(s,/href="tel:([^"]+)"/);
const info={
 'mill-the-wood-yard-concord':{supplier:'The Wood Yard',location:'Concord, GA',supplierKey:'wood-yard'},
 'mill-peach-state-lumber-kennesaw':{supplier:'Peach State Lumber Products Inc.',location:'Kennesaw, GA',supplierKey:'peach-state'}
};
function sourceVariants(label,spec,price){
  // The list is in supplier order, not a cross-supplier equivalency claim.
  const prices=price.split(/\s+\/\s+/);
  if(prices.length===1)return [{spec,price}];
  let options=spec.split(/\s+·\s+|\s+\/\s+(?![^()]*\))/);
  // Explicit nested 3/4" alternatives as printed in the price sheet, preserving qualifiers.
  if((label==='Walnut'||label==='Cherry')&&/^3\/4" \(4×10 FC \/ 4×8 FC \/ 4×8 VC\)/.test(spec)){
    options=spec.replace(/^3\/4" \((4×10 FC) \/ (4×8 FC) \/ (4×8 VC)\)/,'3/4" ($1) · 3/4" ($2) · 3/4" ($3)').split(' · ');
  }
  if(label==='Maple (Shop & Prefinished)'&&spec==='3/4" D-3 VC · 3/4" PF 1-Side / 2-Sides (4×8)'){
    options=['3/4" D-3 VC','3/4" PF 1-Side','3/4" PF 2-Sides (4×8)'];
  }
  if(options.length!==prices.length){
    // Never guess price-to-variant alignment if a canonical row changes.
    return [{spec,price,grouped:true}];
  }
  return options.map((s,i)=>({spec:s,price:prices[i]}));
}
function localSheet(records){
  const offers=[];
  for(const [id,supplier] of Object.entries(info)){
    const markup=records[id].plywood,sourceNote=footer(markup).replace(/^Source Note:\s*/,''),source=id==='mill-peach-state-lumber-kennesaw'?sourceNote.split(' · ')[0]:sourceNote;
    for(const [label,spec,price] of rows(markup)){
      for(const item of sourceVariants(label,spec,price)){
        offers.push(makeOffer({product:panelFamily(label),variant:label,spec:item.spec,measure:thicknessKey(item.spec),supplierId:id,...supplier,profile:'/georgia/#'+id,sourceUrl:url(markup),source,sourceNote,listedSpec:spec!==item.spec?spec:'',prices:[{label:item.grouped?'Supplier-listed prices / sheet':'Per sheet',value:item.price}]}));
      }
    }
  }
  return offers;
}
function localDim(records){
  const id='mill-southern-oaks-lumber',markup=records[id].directory,offers=[];
  for(const kind of ['1x','2x']){
    const table=markup.match(new RegExp('<table[^>]*data-table="'+kind+'"[^>]*>[\\s\\S]*?</table>'))?.[0];
    if(!table)throw Error('Missing Southern Oaks table '+kind);
    const labels=[...table.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/g)].map(s=>decode(s[1])).slice(2);
    for(const cells of rawRows(table)){
      const size=decode(cells[0]);const lines=c=>[...c.matchAll(/<div class="spec-line[^"]*"[^>]*>([\s\S]*?)<\/div>/g)].map(x=>decode(x[1]));
      const lengths=lines(cells[1]),values=cells.slice(2).map(lines);
      if(values.length!==labels.length||values.some(v=>v.length!==lengths.length))throw Error('Southern Oaks price/length mismatch '+size);
      for(let i=0;i<lengths.length;i++){
        offers.push(makeOffer({product:boardFamily(size),variant:lengths[i]+' • Pine',spec:'Supplier-listed '+size+'; '+(kind==='1x'?'green / KD rough-sawn or KD S2S':'green / KD rough-sawn; listed thicknesses'),measure:parseFloat(lengths[i]),supplierId:id,supplierKey:'southern-oaks',supplier:'Southern Oaks Lumber',location:'Monticello, GA',profile:'/georgia/#sol-pricing-'+kind,source:'Supplier-provided • January 2026',prices:labels.map((label,j)=>({label,value:values[j][i]}))}));
      }
    }
  }
  const jasper=records['mill-jasper-county-lumber'].directory;
  const row=rows(jasper).find(r=>r[0]==='Dimensional Lumber & Building Materials');
  if(!row)throw Error('Missing Jasper County quote-only record');
  offers.push(makeOffer({product:'Dimensional Lumber — Quotes',variant:row[0],spec:row[1]+' · '+row[2],supplierId:'mill-jasper-county-lumber',supplierKey:'jasper',supplier:'Jasper County Lumber Company',location:'Monticello, GA',profile:'/georgia/#mill-jasper-county-lumber',phone:phone(jasper),source:'Contact details verified December 2026',prices:[{label:'Quote',value:row[3]}]}));
  return offers;
}
function staticRetail(records,category){
  const offers=[];
  for(const id of ['lowes','home_depot']){
    const r=records[id],addresses=decode(get(r.plywood,/<div class="mill-meta">([\s\S]*?)<\/div>/)).split(' · ');
    const stores=r.dimensionalStores.map(s=>{
      const [company,detail]=name(s).split(' — '),city=detail.split(' (#')[0],code=detail.match(/#(\d+)/)?.[1];
      if(!code)throw Error('Missing store code');
      return {store_name:company,city,state:'GA',store_code:(id==='lowes'?'LOWES-':'HD-')+code,phone:phone(s),address:addresses.find(a=>a.includes(city))||'',markup:s};
    });
    if(category==='sheet'){
      for(const [item,storeSet,price] of rows(r.plywood)){
        const matches=stores.filter(s=>storeSet.includes(s.city));
        if(!matches.length)throw Error('Missing retail store '+storeSet);
        for(const store of matches)offers.push(retailOffer({...store,item_name:item,unit:'Per sheet',displayPrice:price},category,{snapshot:true}));
      }
    }else for(const store of stores)for(const [item,unit,price] of rows(store.markup))offers.push(retailOffer({...store,item_name:item,unit,displayPrice:price},category,{snapshot:true}));
  }
  return offers;
}
export function buildComparison(records,category){
  return orderedGroups([...(category==='sheet'?localSheet(records):localDim(records)),...staticRetail(records,category)]);
}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const link=(href,label,attr='')=>'<a href="'+esc(href)+'" '+attr+'>'+esc(label)+'</a>';
export function renderOffer(o){
  const supplier=o.profile?link(o.profile,o.supplier):esc(o.supplier);
  const phoneLink=o.phone?link('tel:'+o.phone.replace(/[^+\d]/g,''),'Call store','data-call="true"'):'';
  const priceLink=o.sourceUrl?link(o.sourceUrl,'Price sheet ↗','target="_blank" rel="noopener noreferrer" data-price-sheet="true"'):'';
  return '<tr data-offer-id="'+esc(o.id)+'" data-supplier="'+esc(o.supplierKey)+'" data-supplier-id="'+esc(o.supplierId)+'" data-sort="'+esc(o.sort)+'"'+(o.retail?' data-retail="true"':'')+'><td class="pc-spec"><strong>'+esc(o.variant)+'</strong>'+(o.spec?'<small>'+esc(o.spec)+'</small>':'')+(o.listedSpec?'<details class="pc-source-spec"><summary>Supplier-listed options</summary><small>'+esc(o.listedSpec)+'</small></details>':'')+'</td><td class="pc-supplier"><strong>'+supplier+'</strong><small>'+esc(o.location)+'</small>'+(o.address?'<small>'+esc(o.address)+'</small>':'')+'<small>'+esc(o.source)+'</small>'+(phoneLink||priceLink?'<div class="pc-contact">'+phoneLink+priceLink+'</div>':'')+'</td><td class="pc-price">'+o.prices.map(p=>'<div class="pc-price-line"><span>'+esc(p.label)+'</span><strong class="'+(/^\$/.test(p.value)?'pc-value':'pc-pending')+'">'+esc(p.value)+'</strong></div>').join('')+'</td></tr>';
}
export function renderComparison(groups,category){
  const cards=groups.map((g,i)=>'<details class="pc-card" id="product-'+esc(g.key)+'" data-product-key="'+esc(g.key)+'"'+(i<2?' open':'')+'><summary><h3>'+esc(g.title)+'</h3><span class="pc-count">'+g.offers.length+' offers</span></summary><div class="pc-table-wrap"><table class="pc-table"><thead><tr><th scope="col">Specification</th><th scope="col">Supplier</th><th scope="col">'+(category==='sheet'?'Price / sheet':'Price / piece')+'</th></tr></thead><tbody>'+g.offers.map(renderOffer).join('\n')+'</tbody></table></div></details>').join('\n');
  const notes=[...new Set(groups.flatMap(g=>g.offers).filter(o=>o.sourceNote&&o.sourceNote!==o.source).map(o=>o.supplier+': '+o.sourceNote))];
  return cards+notes.map(n=>'<p class="pc-source-note">'+esc(n)+'</p>').join('');
}
