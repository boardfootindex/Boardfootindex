// Product-centric view model; product and offer identities are semantic, never row indexes.
export const slug = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[’']/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
export const money = price => price!==null && price!=='' && Number.isFinite(Number(price)) && Number(price)>0 ? '$'+Number(price).toFixed(2) : 'Quote / Pending';
export function panelFamily(name){
  const s=String(name).toLowerCase();
  for(const [re,title] of [
    [/\bosb\b|sheathing panel/,'OSB Sheathing'],[/sandeply|sanded plywood/,'Sanded Plywood'],
    [/baltic/,'Baltic / Baltic Birch'],[/birch/,'Birch'],[/white oak/,'White Oak'],[/red oak/,'Red Oak'],
    [/maple/,'Maple'],[/walnut/,'Walnut'],[/cherry/,'Cherry'],[/hickory/,'Hickory'],[/mahogany/,'Mahogany'],
    [/marine/,'Marine Grade Plywood'],[/bendable/,'Bendable Plywood'],[/\bmdf\b|\bhdf\b/,'MDF & HDF Panels']
  ]) if(re.test(s))return title;
  return String(name);
}
export function boardFamily(name){
  const m=String(name).match(/\b(\d+)\s*(?:in\.?\s*)?[x×]\s*(\d+)\b/i);
  return m ? m[1]+' × '+m[2]+' Lumber' : String(name);
}
export function lengthKey(value){
  const s=String(value);
  const feet=s.match(/(\d+(?:\.\d+)?)\s*(?:ft\.?|feet|')/i);
  if(feet)return Number(feet[1]);
  const inches=s.match(/(?:x|×)\s*(\d+(?:\.\d+)?)\s*in\.?\s*(?:#|$)/i);
  return inches ? Number(inches[1])/12 : 0;
}
export function thicknessKey(value){
  const s=String(value).trim();
  const m=s.match(/^(\d+)\s*\/\s*(\d+)/);
  return m?Number(m[1])/Number(m[2]):Number(s.match(/^\d+(?:\.\d+)?/)?.[0]||0);
}
export function makeOffer(o){
  const key=slug(o.product), id=slug([o.supplierId,o.product,o.variant,o.spec].join('|'));
  if(!key||!id||!o.prices?.length)throw Error('Invalid product offer');
  return {...o,key,id,sort:(Number(o.measure||0)*1000).toString().padStart(7,'0')+'|'+slug(o.spec)+'|'+slug(o.supplier+' '+o.location)};
}
export function orderedGroups(offers){
  const groups=new Map(), ids=new Set();
  for(const o of offers){
    if(ids.has(o.id))throw Error('Duplicate semantic offer: '+o.id);
    ids.add(o.id);
    if(!groups.has(o.key))groups.set(o.key,{key:o.key,title:o.product,offers:[]});
    groups.get(o.key).offers.push(o);
  }
  const priority=['sanded-plywood','osb-sheathing','birch','baltic-baltic-birch','maple','white-oak','red-oak','2-4-lumber','2-6-lumber','2-8-lumber','2-10-lumber','2-12-lumber','1-4-lumber','1-6-lumber','1-8-lumber','1-10-lumber','1-12-lumber'];
  const rank=k=>priority.includes(k)?priority.indexOf(k):99;
  return [...groups.values()].sort((a,b)=>rank(a.key)-rank(b.key)||a.title.localeCompare(b.title)).map(g=>({...g,offers:g.offers.sort((a,b)=>a.sort.localeCompare(b.sort)||a.id.localeCompare(b.id))}));
}
export function retailOffer(row,category,{snapshot=false}={}){
  const name=String(row.item_name||''),product=category==='sheet'?panelFamily(name):boardFamily(name);
  const company=String(row.store_name||''),city=String(row.city||''),state=String(row.state||'GA');
  const date=Date.parse(row.updated_at);
  return makeOffer({product,variant:name,spec:'',measure:category==='sheet'?thicknessKey(name):lengthKey(name),supplierId:String(row.store_code),supplierKey:/lowe/i.test(company)?'lowes':/home depot/i.test(company)?'home-depot':slug(company),supplier:company,location:city+', '+state,address:String(row.address||''),phone:String(row.phone||''),retail:true,prices:[{label:row.unit||'Confirm unit',value:snapshot?row.displayPrice:money(row.price)}],source:snapshot?'Retail benchmark • confirm current price':Number.isFinite(date)?'Updated '+new Date(date).toISOString().slice(0,10):'Retail index • date not supplied'});
}
