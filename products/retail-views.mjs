/* Retail product-specific views use the same read-only retail_store_prices source
 * as the existing Georgia estimator. Keep the static, crawlable fallback when
 * the remote read fails or is incomplete. Do not interpolate database text into HTML. */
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
export async function hydrateRetail(container,client){
  if(!container||!client)return false;
  const category=container.dataset.productView;
  try{
    const {data,error}=await client.from('retail_store_prices').select('*').eq('state','GA').order('id',{ascending:true});
    if(error||!Array.isArray(data))return false;
    const stores=groupRetailRows(data,category);
    if(!completeSnapshot(stores,category))return false;
    const frag=document.createDocumentFragment();
    for(const store of stores){
      const card=make('article','mill-card bfi-sup-3a');
      const header=make('div','mill-card-header'),title=make('div','mill-title-row');
      title.append(make('h3','mill-name',store.name),make('span','badge badge-retail',store.city+', '+store.state));
      const info=make('div');info.append(title);const meta=make('div','mill-meta');if(store.address)meta.append(make('span','',store.address));
      const phone=String(store.phone||'').replace(/\D/g,'');
      if(phone.length===10||phone.length===11&&phone.startsWith('1')){
        const a=make('a','bfi-contact-pill',store.phone);a.href='tel:+'+(phone.length===10?'1':'')+phone;
        a.addEventListener('click',()=>{if(typeof trackMillClick==='function')trackMillClick('bigbox_phone_click',store.name,store.city+', GA');});meta.append(a);
      }
      info.append(meta);header.append(info);card.append(header);
      const wrap=make('div','wood-table-wrap'),table=make('table','wood-table'),head=make('thead'),tr=make('tr');
      for(const h of [category==='sheet'?'Plywood / Sheet Panel':'Construction Lumber','Unit','Store Price'])tr.append(make('th','',h));
      head.append(tr);table.append(head);const body=make('tbody');
      for(const item of store.items){
        const row=make('tr'),td=make('td');td.append(make('strong','',item.item_name));
        const money=make('td','price-cell'),v=Number(item.price);
        money.append(make('span','price-benchmark',item.price!==null&&item.price!==''&&Number.isFinite(v)&&v>0?'$'+v.toFixed(2):'Quote / Pending'));
        row.append(td,make('td','',item.unit||'Confirm unit'),money);body.append(row);
      }
      table.append(body);wrap.append(table);card.append(wrap);
      const dates=store.items.map(i=>Date.parse(i.updated_at)).filter(Number.isFinite);
      const note=dates.length?'Latest price update: '+new Date(Math.max(...dates)).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})+'. ':'';
      card.append(make('div','mill-card-footer',note+'Confirm current availability and pricing before pickup.'));frag.append(card);
    }
    container.replaceChildren(frag);
    const status=document.getElementById('retail-status');
    if(status)status.textContent='Store-specific prices from the regional retail price index. Check each store for current availability.';
    return true;
  }catch(err){console.warn('Using pre-rendered product prices:',err);return false;}
}
if(typeof document!=='undefined'&&typeof supabaseClient!=='undefined'){
  hydrateRetail(document.getElementById('retail-cards'),supabaseClient);
}
