// Pure calculator functions; all dimensional inputs use inches and feet.
export function number(raw, name, {zero=false, integer=false}={}) {
  let s=String(raw).trim(), n;
  if (/^\d+(?:\.\d+)?$|^\.\d+$/.test(s)) n=Number(s);
  else {
    const m=s.match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/);
    if(m && Number(m[3])>0) n=Number(m[1]||0)+Number(m[2])/Number(m[3]);
  }
  if (!Number.isFinite(n)||n<0||(!zero&&n===0)||(integer&&!Number.isInteger(n))||n>1e9) throw Error('Enter a valid '+name+'.');
  return n;
}
export const optional=(x,name)=>String(x).trim()===''?null:number(x,name,{zero:true});
export const ceilPurchase=x=>Math.ceil(x - Math.min(1e-7, Math.abs(x)*Number.EPSILON*8));
export function dimensions(v) {
  const t=number(v.thickness,'thickness'), w=number(v.width,'width'), l=number(v.feet,'length in feet',{zero:true})+number(v.inches,'additional inches',{zero:true})/12;
  if(l<=0) throw Error('Enter a length greater than zero.');
  const q=number(v.quantity,'whole board quantity',{integer:true});
  return {t,w,l,q,bf:t*w*l/12,lf:l};
}
export function rateCost(b,price,unit) {
  if(price===null) return null;
  const factor={piece:1,bf:b.bf,lf:b.lf}[unit];
  if(factor===undefined) throw Error('Choose a pricing unit.');
  return factor*price;
}
export function board(v) {
  const b=dimensions(v), cost=rateCost(b,optional(v.price,'price'),v.unit||'bf');
  return {...b,totalBf:b.bf*b.q,totalLf:b.lf*b.q,perPiece:cost,totalCost:cost===null?null:cost*b.q};
}
export function compare(v) {
  const b=dimensions(v), a=rateCost(b,number(v.priceA,'quote A',{zero:true}),v.unitA), c=rateCost(b,number(v.priceB,'quote B',{zero:true}),v.unitB);
  return {a,c,totalA:a*b.q,totalB:c*b.q,perBfA:a/b.bf,perBfB:c/b.bf,savings:Math.abs(a-c)*b.q,cheaper:Math.abs(a-c)<1e-9?'Same price':a<c?'Quote A':'Quote B'};
}
export function linear(v) {
  const l=number(v.feet,'length in feet',{zero:true})+number(v.inches,'additional inches',{zero:true})/12;
  if(l<=0) throw Error('Enter a length greater than zero.');
  const q=number(v.quantity,'whole piece quantity',{integer:true}), w=String(v.width).trim()===''?null:number(v.width,'width'), p=optional(v.price,'price per linear foot');
  const lf=l*q; return {lf,sqft:w===null?null:lf*w/12,cost:p===null?null:lf*p};
}
export function shiplap(v) {
  const w=number(v.wallWidth,'wall width'), h=number(v.wallHeight,'wall height'), opening=number(v.openings,'opening area',{zero:true}), face=number(v.face,'installed coverage width'), l=number(v.boardLength,'board length'), waste=number(v.waste,'extra material percentage',{zero:true}), price=optional(v.price,'price per board');
  if(opening>=w*h) throw Error('Opening area must be smaller than wall area.');
  if(waste>100) throw Error('Extra material must be between 0 and 100%.');
  const net=w*h-opening, vertical=v.orientation==='vertical', rows=ceilPurchase((vertical?w:h)*12/face), rowLength=vertical?h:w;
  const fullLf=rows*rowLength, areaLf=net*12/face;
  const base=v.mode==='rows'?fullLf:areaLf;
  const boards=ceilPurchase(base*(1+waste/100)/l);
  return {net,rows,rowLength,linear:base,withWaste:base*(1+waste/100),boards,cost:price===null?null:price*boards};
}
