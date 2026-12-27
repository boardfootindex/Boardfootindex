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

// Group by nominal thickness or board length. A common size is not a claim
// that grades, cores, treatment, or exact dimensions are equivalent.
const fractions=new Map([[.125,'1/8'],[.25,'1/4'],[.375,'3/8'],[.4375,'7/16'],[.5,'1/2'],[.625,'5/8'],[.75,'3/4'],[1,'1']]);
const clean=s=>String(s||'').trim().replace(/^\s*[·;:,-]+\s*|\s*[·;:,-]+\s*$/g,'').trim();
const reEscape=s=>s.replace(/[.*+?^$${}()|[\]\\]/g,'\\$&');
export function offerPresentation(o,category){
  const measure=Number(o.measure||0);
  const sizePrefix=/^\s*\d+(?:\s*\/\s*\d+|\.\d+)?\s*(?:in\.?\s*|["″]\s*)?/i;
  const multi=category==='sheet'&&!o.retail&&(/["″]\s*·\s*\d/.test(o.spec)&&/["″]\s*·\s*\d/.test(o.spec.slice(o.spec.indexOf('·')+1))||/\d+\/\d+["″]\s*·\s*\d+\/\d+["″]/.test(o.spec));
  const sizeKey=multi?'multiple':measure>0?'size-'+String(measure):'unspecified';
  const sizeLabel=multi?'Multiple listed thicknesses':measure>0?(category==='sheet'?(fractions.get(measure)||String(measure))+' in. thick':measure+' ft. length'):'Size not specified';
  let detail='';
  if(o.retail){
    if(category==='sheet'){
      detail=clean(o.variant.replace(sizePrefix,'').replace(/^\s*[x×]\s*/i,''));
      // Retain sheet dimensions and maker-specific material/grade distinctions.
      detail=clean(detail.replace(new RegExp('\\b'+reEscape(o.product)+'\\b','i'),'').replace(/\s+/g,' '));
    }else{
      detail=clean(o.variant.replace(/^\s*\d+\s*(?:in\.?\s*)?[x×]\s*\d+\s*(?:in\.?\s*)?[x×]\s*\d+(?:\.\d+)?\s*(?:ft\.?|in\.?|')\s*/i,''));
    }
  }else if(category==='sheet'){
    let label=clean(o.variant.replace(new RegExp('^'+reEscape(o.product)+'(?:\\s+|$)','i'),''));
    // Shorter supplier family names that are already in the section header.
    if(o.key==='baltic-baltic-birch')label=clean(o.variant.replace(/^Baltic(?: Birch)?\b/i,''));
    if(o.key==='bendable-plywood'&&o.variant==='Bendable')label='';
    if(o.key==='marine-grade-plywood'&&o.variant==='Marine Grade')label='';
    let spec=multi?o.spec:clean(o.spec.replace(sizePrefix,''));
    detail=[label,spec].filter(Boolean).join(' · ');
  }else if(measure>0){
    detail=[clean(o.variant.replace(/^\s*\d+(?:\.\d+)?\s*'\s*[·•]?\s*/,'')),clean(o.spec.replace(/^Supplier-listed\s+\d+x\d+;\s*/i,''))].filter(Boolean).join(' · ');
  }else detail=[o.variant,o.spec].filter(Boolean).join(' · ');
  const names={'lowes':'Lowe’s','home-depot':'The Home Depot','wood-yard':'The Wood Yard','peach-state':'Peach State Lumber','jasper':'Jasper County Lumber','southern-oaks':'Southern Oaks Lumber'};
  const supplierName=names[o.supplierKey]||o.supplier;
  return {sizeKey,sizeLabel,sizeSort:multi?999999:measure>0?measure*1000:999998,detail,supplierName,shortLocation:o.location.replace(/,\s*GA$/i,''),rawSpec:[o.variant,o.spec,o.listedSpec].filter(Boolean).join(' · ')};
}
export function sizeGroups(offers,category){
  const groups=new Map();
  for(const o of offers){
    const v=offerPresentation(o,category);
    if(!groups.has(v.sizeKey))groups.set(v.sizeKey,{key:v.sizeKey,label:v.sizeLabel,order:v.sizeSort,offers:[]});
    groups.get(v.sizeKey).offers.push({o,v});
  }
  return [...groups.values()].sort((a,b)=>a.order-b.order).map(g=>({...g,common:g.offers.every(x=>x.v.detail===g.offers[0].v.detail)?g.offers[0].v.detail:''}));
}
