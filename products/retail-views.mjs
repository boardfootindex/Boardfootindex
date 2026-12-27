/* Retail product-specific views use the same read-only retail_store_prices source
 * as the existing Georgia estimator. Keep the static, crawlable fallback when
 * the remote read fails or is incomplete. Do not interpolate database text into HTML. */
import {retailOffer,orderedGroups,offerPresentation} from "./comparison-model.mjs";

export function productClass(row) {
  const name=String(row.item_name||'').toLowerCase(),unit=String(row.unit||'').toLowerCase();
  if (/sheet|panel/.test(unit)||/plywood|\bosb\b|sheathing|subfloor|\bmdf\b|particleboard|\bpanel\b/.test(name)) return 'sheet';
  if (/stud|board|piece/.test(unit)||/framing|dimensional|pressure.treated|\bstud\b/.test(name)) return 'dimensional';
  return null;
}
export function groupRetailRows(rows,category) {
  const stores=new Map();
  for(const r of rows) {
    if(productClass(r)!==category||!r.store_code||!r.store_name||!r.city||!r.item_name)continue;
    if(!stores.has(r.store_code))stores.set(r.store_code,{code:r.store_code,name:r.store_name,city:r.city,state:r.state,address:r.address,phone:r.phone,items:[]});
    stores.get(r.store_code).items.push(r);
  }
  return [...stores.values()];
}
export function completeSnapshot(stores,category){
  const ids=[['lowe','madison'],['lowe','mcdonough'],['home depot','covington'],['home depot','mcdonough']];
  // Do not allow a partial fetch to erase one of the four original store views.
  return ids.every(([brand,city])=>stores.some(s=>{
    const name=s.name.toLowerCase().replace(/\s+/g,' '),town=s.city.toLowerCase();
    if(!name.includes(brand)||town!==city)return false;
    const names=s.items.map(i=>String(i.item_name).toLowerCase());
    return category==='sheet'?names.some(n=>/plywood|sandeply/.test(n))&&names.some(n=>/osb|sheathing/.test(n)):
      names.some(n=>/stud|framing/.test(n))&&names.some(n=>/pressure.treated|\bpt\b/.test(n));
  }));
}

const make=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=String(text);return n;};
function liveRow(o,category){
 const v=offerPresentation(o,category),tr=make('tr');
 Object.assign(tr.dataset,{offerId:o.id,supplier:o.supplierKey,supplierId:o.supplierId,supplierName:o.supplier,location:o.location,sort:o.sort,retail:'true',sizeKey:v.sizeKey,sizeLabel:v.sizeLabel,sizeSort:v.sizeSort,variantText:v.detail,searchText:[v.rawSpec,o.supplier,o.location,o.address,o.source,...o.prices.map(p=>p.label+' '+p.value)].filter(Boolean).join(' ')});
 const supplier=make('td','pc-supplier'),name=make('strong','',v.supplierName),line=make('small','pc-supplier-line',v.shortLocation);name.title=o.supplier;
 const rawPhone=o.phone.replace(/\D/g,'');const tel=rawPhone.length===10?'1'+rawPhone:rawPhone;
 if(tel.length===11&&tel.startsWith('1')){const a=make('a','','Call');a.href='tel:+'+tel;a.dataset.call='true';a.setAttribute('aria-label','Call '+o.supplier+' in '+o.location);const dot=make('span','','·');dot.setAttribute('aria-hidden','true');line.append(' ',dot,' ',a);}
 supplier.append(name,line);
 const price=make('td','pc-price');
 for(const p of o.prices){const line=make('div','pc-price-line');line.append(make('span','',p.label),make('strong',/^\$/.test(p.value)?'pc-value':'pc-pending',p.value));price.append(line);}
 const source=make('details','pc-source-detail'),content=make('div','pc-source-content');
 for(const val of [o.supplier,o.location,o.address,o.source,v.rawSpec].filter(Boolean))content.append(make('p','',val));
 source.append(make('summary','','Source & details'),content);price.append(source);
 tr.append(supplier,price);return tr;
}
function newProductCard(g,category){
 const card=make('details','pc-card');card.id='product-'+g.key;card.dataset.productKey=g.key;
 const summary=make('summary');summary.append(make('h3','',g.title),make('span','pc-count','0 offers'));card.append(summary);
 const wrap=make('div','pc-table-wrap'),table=make('table','pc-table'),head=make('thead'),row=make('tr');
 for(const title of ['Supplier',category==='sheet'?'Price / sheet':'Price / piece']){const th=make('th','',title);th.scope='col';row.append(th);}
 head.append(row);table.append(head);wrap.append(table);card.append(wrap);return card;
}
function rebuildSizes(table,rows){
 const sizes=new Map();
 for(const row of rows.sort((a,b)=>a.dataset.sort.localeCompare(b.dataset.sort)||a.dataset.offerId.localeCompare(b.dataset.offerId))){
  const d=row.dataset;
  if(!sizes.has(d.sizeKey))sizes.set(d.sizeKey,{key:d.sizeKey,label:d.sizeLabel,order:Number(d.sizeSort),variants:new Map()});
  const variants=sizes.get(d.sizeKey).variants;
  if(!variants.has(d.variantText))variants.set(d.variantText,[]);
  variants.get(d.variantText).push(row);
 }
 const section=(cls,text)=>{const row=make('tr',cls),th=make('th','');th.colSpan=2;th.append(make('span','',text));row.append(th);return {row,th};};
 const bodies=[];
 for(const g of [...sizes.values()].sort((a,b)=>a.order-b.order)){
  const body=make('tbody','pc-size-group');body.dataset.sizeKey=g.key;body.dataset.sizeSort=g.order;
  const {row,th}=section('pc-size-heading',g.label);th.scope='rowgroup';
  if(g.variants.size===1){const common=[...g.variants.keys()][0];if(common)th.append(make('small','',common));}
  body.append(row);
  for(const [detail,offers] of g.variants){
   if(g.variants.size>1){const {row}=section('pc-variant-heading',detail||'No further specification listed');row.dataset.variantText=detail;body.append(row);}
   body.append(...offers);
  }
  bodies.push(body);
 }
 for(const body of [...table.tBodies])body.remove();
 table.append(...bodies);
}
export async function hydrateRetail(container,client){
 if(!container||!client)return false;
 const category=container.dataset.productView;
 try{
  const {data,error}=await client.from('retail_store_prices').select('*').eq('state','GA').order('id',{ascending:true});
  if(error||!Array.isArray(data))return false;
  const stores=groupRetailRows(data,category);
  if(!completeSnapshot(stores,category))return false;
  const groups=orderedGroups(stores.flatMap(s=>s.items.map(row=>retailOffer(row,category))));
  // Build the complete new retail DOM before touching the crawlable local or retail rows.
  // Existing supplier-derived rows are never replaced.
  const byKey=new Map([...container.querySelectorAll('.pc-card')].map(g=>[g.dataset.productKey,g]));
  const pending=groups.map(g=>{
   const card=byKey.get(g.key)||newProductCard(g,category);
   return {g,card,table:card.querySelector('table'),nodes:g.offers.map(o=>liveRow(o,category))};
  });
  if(pending.some(x=>!x.table))return false;
  const liveKeys=new Set(groups.map(g=>g.key));
  // Preserve the whole fallback if an existing category disappears unexpectedly.
  if([...container.querySelectorAll('tr[data-retail]')].some(r=>!liveKeys.has(r.closest('.pc-card')?.dataset.productKey)))return false;
  for(const {g,card,table,nodes} of pending){
   if(!byKey.has(g.key))container.append(card);
   rebuildSizes(table,[...table.querySelectorAll('tr[data-offer-id]:not([data-retail])'),...nodes]);
  }
  const status=document.getElementById('retail-status');
  if(status)status.textContent='Store-specific prices from the regional retail price index. Check each store for current availability.';
  container.dispatchEvent(new Event('bfi:comparison-updated'));
  return true;
 }catch(err){console.warn('Using pre-rendered product prices:',err);return false;}
}
const legacy={'plywood-wood-yard':'wood-yard','plywood-peach-state':'peach-state','plywood-lowes':'lowes','plywood-home-depot':'home-depot','dimensional-southern-oaks':'southern-oaks','dimensional-jasper':'jasper','dimensional-store-1':'LOWES-1958','dimensional-store-2':'HD-0165','dimensional-store-3':'LOWES-1153','dimensional-store-4':'HD-0157'};
const normalize=s=>String(s||'').toLowerCase().replace(/kiln[ -]dried/g,'kd').replace(/pressure[ -]treated/g,'pt').replace(/×/g,'x').replace(/(\d)\s*x\s*(\d)/g,'$1x$2').replace(/\s+/g,' ').trim();
export function matchesOffer(query,supplier,productText,rowText,rowSupplier,rowSupplierId){
 if(supplier&&supplier!==rowSupplier&&supplier!==rowSupplierId)return false;
 const q=normalize(query);if(!q)return true;
 const hay=normalize(productText+' '+rowText);
 return q.split(' ').every(word=>hay.includes(word));
}
function setupComparison(container){
 if(!container)return;
 const controls=document.getElementById('pc-controls'),search=document.getElementById('pc-search'),supplier=document.getElementById('pc-supplier'),clear=document.getElementById('pc-clear'),count=document.getElementById('pc-result-count'),empty=document.getElementById('pc-empty');
 if(!controls||!search||!supplier||!clear)return;
 controls.hidden=false;
 const resetOpen=()=>[...container.querySelectorAll('.pc-card')].forEach((g,i)=>g.open=i<2);
 const apply=()=>{
  let groups=0,offers=0;const active=Boolean(search.value.trim()||supplier.value);
  for(const card of container.querySelectorAll('.pc-card')){
   const product=card.querySelector('h3').textContent;let visible=0;
   for(const body of card.querySelectorAll('.pc-size-group')){
    let sizeVisible=0;const variantVisibility=new Set();
    for(const row of body.querySelectorAll('tr[data-offer-id]')){
     row.hidden=!matchesOffer(search.value,supplier.value,product,row.dataset.searchText+' '+row.dataset.sizeLabel+' '+row.dataset.variantText,row.dataset.supplier,row.dataset.supplierId);
     if(!row.hidden){visible++;sizeVisible++;variantVisibility.add(row.dataset.variantText);}
    }
    body.hidden=!sizeVisible;
    for(const row of body.querySelectorAll('.pc-variant-heading'))row.hidden=!variantVisibility.has(row.dataset.variantText);
   }
   card.hidden=!visible;if(visible){groups++;offers+=visible;if(active)card.open=true;}
   card.querySelector('.pc-count').textContent=visible+' '+(visible===1?'offer':'offers');
  }
  if(count)count.textContent=groups+' product '+(groups===1?'group':'groups')+' · '+offers+' listed '+(offers===1?'offer':'offers');
  if(empty)empty.hidden=offers!==0;
 };
 const oldLink=()=>{const selected=legacy[location.hash.slice(1)];if(selected&&[...supplier.options].some(o=>o.value===selected)){supplier.value=selected;search.value='';apply();}};
 search.addEventListener('input',apply);supplier.addEventListener('change',apply);
 clear.addEventListener('click',()=>{search.value='';supplier.value='';resetOpen();apply();});
 container.addEventListener('bfi:comparison-updated',apply);
 window.addEventListener('hashchange',oldLink);
 container.addEventListener('click',event=>{
  const a=event.target.closest('a[data-call],a[data-price-sheet]');if(!a||typeof trackMillClick!=='function')return;
  const row=a.closest('tr'),label=row?.dataset.supplierName||'Supplier',key=row?.dataset.supplier;
  trackMillClick(a.hasAttribute('data-call')?(row?.dataset.retail?'bigbox_phone_click':'mill_phone_click'):(key==='peach-state'?'mill_plywood_sheet_click':'mill_website_click'),label,row?.dataset.location||'Georgia');
 });
 apply();oldLink();
}
if(typeof document!=='undefined'){
 const container=document.getElementById('retail-cards');
 setupComparison(container);
 if(typeof supabaseClient!=='undefined')hydrateRetail(container,supabaseClient);
}
